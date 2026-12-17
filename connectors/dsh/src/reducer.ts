import {
  LIMITS,
  computeEventId,
  isIsoUtc,
  sha256HexOfText,
} from '@agentbell/protocol';
import type { SessionResult, SessionState, SessionView, TurnRecord } from '@agentbell/protocol';
import { brandFromModel } from './brands.ts';

/** The subset of the DSH SessionHeader the projector relies on (docs/04 §4.4). */
export interface DshSessionHeader {
  id: string;
  parentSession?: string | null;
  origin?: 'user' | 'subagent' | 'side' | 'rewind';
  delegationDepth?: number;
  agentPreset?: string;
  title?: string;
  displayTitle?: string;
  createdAt?: string;
}

export interface DshSessionEvent {
  type: string;
  seq: number;
  time: string;
  data: unknown;
}

export interface DshReducerOptions {
  hostId: string;
  shareSummary?: boolean;
  includeDerivedSessions?: boolean;
  now?: () => number;
  maxDiagnostics?: number;
}

export interface ReducerSessionUpsert {
  kind: 'session.upsert';
  session: SessionView;
}

export interface ReducerTurnEnded {
  kind: 'turn.ended';
  record: TurnRecord;
}

export interface ReducerSessionRemoved {
  kind: 'session.removed';
  session_id: string;
  reason: string;
}

export type ReducerOp = ReducerSessionUpsert | ReducerTurnEnded | ReducerSessionRemoved;

export interface ReducerDiagnostic {
  code:
    | 'INVALID_HEADER'
    | 'INVALID_EVENT'
    | 'UNKNOWN_SESSION'
    | 'UNKNOWN_ACTIVE_TURN'
    | 'UNKNOWN_END_REASON'
    | 'INVALID_EVENT_FIELDS'
    | 'REDUCER_ERROR';
  event_type?: string;
  session_id?: string;
  message: string;
}

type EndKind = 'completed' | 'error' | 'blocked' | 'max-tokens' | 'interrupted' | 'aborted' | 'forked';

interface ActiveTurn {
  turn: number;
  startedAt: string;
  step: number;
  toolCalls: number;
  currentTool?: string;
  lastActivity: string;
  summaryCandidate?: string;
}

interface LastTurn {
  turn: number;
  result: SessionResult;
  sourceReason: EndKind;
  startedAt: string | null;
  occurredAt: string;
  durationMs: number | null;
  summary?: string;
}

interface SessionProjection {
  rawSessionId: string;
  sessionId: string;
  title: string;
  /** Brand key used by the phone to select an offline Agent logo. */
  agent: string;
  titleSource: 'header' | 'fallback' | 'first-user-message';
  origin: 'user' | 'derived';
  parentSessionId: string | null;
  activeTurns: Map<number, ActiveTurn>;
  pendingApprovals: Set<string>;
  lastTurn?: LastTurn;
  lastMeaningfulReason?: EndKind;
  lastMeaningfulStartedAt: string | null;
  createdAt: string;
  lastActivityAt: string;
  lastSourceSeq: number;
}

interface EndMapping {
  result: SessionResult | null;
  forked: boolean;
}

const END_KINDS: ReadonlySet<string> = new Set([
  'completed',
  'error',
  'blocked',
  'max-tokens',
  'interrupted',
  'aborted',
  'forked',
]);

const APPROVAL_OUTCOMES: ReadonlySet<string> = new Set([
  'allowed-once',
  'rejected',
  'cancelled',
  'unavailable',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function latestIso(current: string, candidate: string): string {
  return Date.parse(candidate) > Date.parse(current) ? candidate : current;
}

function truncateCodePoints(value: string, limit: number, ellipsis = false): string {
  const points = Array.from(value);
  if (points.length <= limit) return value;
  if (!ellipsis) return points.slice(0, limit).join('');
  return `${points.slice(0, Math.max(0, limit - 1)).join('')}…`;
}

function stripControl(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ');
}

/** Remove markdown/HTML/build markers and collapse whitespace for a short display title. */
export function sanitizeTitle(value: string): string {
  let text = stripControl(value);
  text = text.replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g, ' ');
  text = text.replace(/`[^`]*`/g, ' ');
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  text = text.replace(/<[^>]*>/g, ' ');
  text = text.replace(/https?:\/\/\S+/g, ' ');
  text = text.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '');
  text = text.replace(/[*_~]+/g, '');
  text = text.replace(/\s+/g, ' ').trim();
  return truncateCodePoints(text, LIMITS.title);
}

/**
 * Text extraction from an AssistantMessage/UserMessage content value. Only
 * text blocks are considered; thinking, tool calls, images and other blocks
 * are dropped. Both string content and block arrays are accepted.
 */
export function extractMessageText(message: unknown): string {
  if (typeof message === 'string') return message;
  if (!isRecord(message)) return '';
  const content = message.content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const block of content) {
    if (!isRecord(block)) continue;
    const type = block.type;
    const isTextBlock = type === 'text' || type === 'output_text';
    if (!isTextBlock) continue;
    const text = block.text;
    if (typeof text === 'string') parts.push(text);
  }
  return parts.join('\n');
}

/**
 * Summary candidate sanitizer (docs/04 §4.3): drop fenced/inline code, images,
 * HTML tags and URLs (links keep their label) and shorten to 160 code points.
 */
export function sanitizeSummary(value: string): string {
  let text = stripControl(value);
  text = text.replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g, ' ');
  text = text.replace(/`[^`\n]*`/g, ' ');
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  text = text.replace(/<(?:https?:\/\/|mailto:)[^>]*>/gi, ' ');
  text = text.replace(/https?:\/\/[^\s<>"']+/gi, ' ');
  text = text.replace(/<\/?[a-zA-Z][^>]*>/g, ' ');
  text = text.replace(/[*_~]+/g, '');
  text = text.replace(/\s+/g, ' ').trim();
  return truncateCodePoints(text, LIMITS.summary, true);
}

function sanitizeToolName(value: string): string {
  const name = stripControl(value).replace(/\s+/g, ' ').trim();
  return truncateCodePoints(name, LIMITS.toolName);
}

/** Stable protocol session id for an arbitrary DSH session id. */
export async function protocolSessionId(rawId: string): Promise<string> {
  if (/^ses_[A-Za-z0-9_-]{1,60}$/.test(rawId)) return rawId;
  return `ses_${(await sha256HexOfText(rawId)).slice(0, 32)}`;
}

function mapEndReason(kind: EndKind): EndMapping {
  switch (kind) {
    case 'completed':
      return { result: 'completed', forked: false };
    case 'error':
    case 'blocked':
    case 'max-tokens':
      return { result: 'failed', forked: false };
    case 'interrupted':
      return { result: 'cancelled', forked: false };
    case 'aborted':
      return { result: 'aborted', forked: false };
    case 'forked':
      return { result: null, forked: true };
  }
}

function stateFromReason(reason: EndKind | undefined): SessionState {
  if (reason === 'blocked') return 'waiting_input';
  if (reason === 'error' || reason === 'max-tokens') return 'error';
  return 'idle';
}

/**
 * Sequence numbers of approval audit events after a still-open turn start.
 * DSH logs approval/asked and approval/decided inside the turn; hydration uses
 * this to rebuild the pending set without replaying the whole session.
 */
export function approvalSeqsAfter(events: unknown, startSeq: number): number[] {
  if (!Array.isArray(events) || !Number.isInteger(startSeq) || startSeq < 0) return [];
  const seqs = new Set<number>();
  for (const event of events) {
    if (!isRecord(event)) continue;
    if (event.type !== 'approval/asked' && event.type !== 'approval/decided') continue;
    if (!Number.isInteger(event.seq) || (event.seq as number) <= startSeq) continue;
    seqs.add(event.seq as number);
  }
  return [...seqs].sort((a, b) => a - b);
}

/**
 * Pure in-memory DSH session-event projector. It performs no disk, IPC or
 * network work; callers drain `ReducerOp`s after each event and commit them in
 * order to linkd (session.upsert before turn.ended on a turn/end transaction).
 */
export class DshSessionReducer {
  private readonly hostId: string;
  private readonly shareSummary: boolean;
  private readonly includeDerivedSessions: boolean;
  private readonly now: () => number;
  private readonly maxDiagnostics: number;
  private readonly projections = new Map<string, SessionProjection>();
  private readonly ignoredRawIds = new Set<string>();
  private readonly endedTurns = new Set<string>();
  private readonly ops: ReducerOp[] = [];
  readonly diagnostics: ReducerDiagnostic[] = [];

  constructor(options: DshReducerOptions) {
    if (!/^host_[0-9a-f]{16}$/.test(options.hostId)) throw new Error('hostId must match host_[0-9a-f]{16}');
    this.hostId = options.hostId;
    this.shareSummary = options.shareSummary === true;
    this.includeDerivedSessions = options.includeDerivedSessions === true;
    this.now = options.now ?? (() => Date.now());
    this.maxDiagnostics = options.maxDiagnostics ?? 100;
  }

  private diag(d: ReducerDiagnostic): void {
    this.diagnostics.push(d);
    if (this.diagnostics.length > this.maxDiagnostics) this.diagnostics.shift();
  }

  private push(op: ReducerOp): void {
    this.ops.push(op);
  }

  /** Remove and return queued operations in commit order. */
  drainOps(): ReducerOp[] {
    return this.ops.splice(0, this.ops.length);
  }

  private included(header: DshSessionHeader): boolean {
    if (header.origin === 'subagent') return false;
    if (header.origin === 'side' || header.origin === 'rewind') return this.includeDerivedSessions;
    // Top-level sessions have no parent. Anything else (for example a child
    // without an explicit side/rewind origin) is treated as derived and folded.
    return header.parentSession === undefined || header.parentSession === null || header.parentSession === '';
  }

  private async track(header: DshSessionHeader, fallbackTime: string): Promise<SessionProjection | null> {
    if (typeof header.id !== 'string' || header.id.length === 0) return null;
    if (!this.included(header)) {
      this.ignoredRawIds.add(header.id);
      return null;
    }
    const sessionId = await protocolSessionId(header.id);
    const parent = header.parentSession;
    const origin = header.origin === 'side' || header.origin === 'rewind' ? 'derived' : 'user';
    const headerTitleSource = header.title ?? header.displayTitle;
    const headerTitle = typeof headerTitleSource === 'string' ? sanitizeTitle(headerTitleSource) : '';
    const createdAt =
      typeof header.createdAt === 'string' && isIsoUtc(header.createdAt) ? header.createdAt : fallbackTime;
    const projection: SessionProjection = {
      rawSessionId: header.id,
      sessionId,
      title: headerTitle || 'DSH 会话',
      agent: 'dsh',
      titleSource: headerTitle ? 'header' : 'fallback',
      origin,
      parentSessionId: typeof parent === 'string' && parent.length > 0 ? await protocolSessionId(parent) : null,
      activeTurns: new Map(),
      pendingApprovals: new Set(),
      lastMeaningfulStartedAt: null,
      createdAt,
      lastActivityAt: createdAt,
      lastSourceSeq: -1,
    };
    this.projections.set(header.id, projection);
    this.ignoredRawIds.delete(header.id);
    return projection;
  }

  /**
   * Register a SessionHeader from `session/created` or `ctx.sessions.list()`.
   * Returns true when the session is included in the phone projection.
   */
  async onSessionCreated(header: DshSessionHeader): Promise<boolean> {
    if (!isRecord(header) || typeof header.id !== 'string' || header.id.length === 0) {
      this.diag({ code: 'INVALID_HEADER', message: 'session header has no usable id' });
      return false;
    }
    if (!this.included(header)) {
      this.ignoredRawIds.add(header.id);
      return false;
    }
    const existing = this.projections.get(header.id);
    if (!existing) {
      await this.track(header, new Date(this.now()).toISOString());
      return true;
    }
    // A refreshed header may provide the stable display title that was not
    // available when the session was first seen. Never override a title that
    // came from a header earlier, and never let a late fallback replace one.
    const candidate = header.title ?? header.displayTitle;
    if (typeof candidate === 'string') {
      const title = sanitizeTitle(candidate);
      if (title && existing.titleSource === 'fallback') {
        existing.title = title;
        existing.titleSource = 'header';
        this.push({ kind: 'session.upsert', session: this.viewFor(existing) });
      }
    }
    return true;
  }

  private viewFor(p: SessionProjection): SessionView {
    const active = [...p.activeTurns.values()].sort((a, b) => b.turn - a.turn)[0];
    const activeCount = p.activeTurns.size;
    const state: SessionState =
      p.pendingApprovals.size > 0
        ? 'waiting_input'
        : activeCount > 0
          ? 'running'
          : stateFromReason(p.lastMeaningfulReason);
    const turn = active ? active.turn : p.lastTurn?.turn ?? 0;
    const startedAt = active ? active.startedAt : p.lastMeaningfulStartedAt;
    return {
      session_id: p.sessionId,
      title: p.title,
      agent: p.agent,
      origin: p.origin,
      state,
      turn,
      started_at: startedAt,
      last_activity_at: p.lastActivityAt,
      activity: active
        ? { text: active.lastActivity, step: active.step, tool_calls: active.toolCalls }
        : null,
      parent_session_id: p.parentSessionId,
    };
  }

  /** Synchronous projection view for diagnostics/tests; returns a sorted copy. */
  snapshot(): SessionView[] {
    return [...this.projections.values()]
      .map((p) => this.viewFor(p))
      .sort((a, b) => a.session_id.localeCompare(b.session_id));
  }

  onSessionRemoved(rawSessionId: string, reason = 'removed'): boolean {
    const projection = this.projections.get(rawSessionId);
    if (!projection) {
      this.ignoredRawIds.delete(rawSessionId);
      return false;
    }
    this.projections.delete(rawSessionId);
    this.push({ kind: 'session.removed', session_id: projection.sessionId, reason });
    return true;
  }

  private isActiveTurn(p: SessionProjection, turn: unknown): turn is number {
    return Number.isInteger(turn) && p.activeTurns.has(turn as number);
  }

  private touch(p: SessionProjection, time: string): void {
    p.lastActivityAt = latestIso(p.lastActivityAt, time);
  }

  /**
   * Reduce one committed DSH session event. Event order is per-session
   * `event.seq`; duplicates and out-of-order events are dropped.
   */
  async onEvent(rawSessionId: string, event: DshSessionEvent): Promise<void> {
    if (this.ignoredRawIds.has(rawSessionId)) return;
    const projection = this.projections.get(rawSessionId);
    if (!projection) {
      this.diag({ code: 'UNKNOWN_SESSION', session_id: rawSessionId, message: 'event for untracked session' });
      return;
    }
    if (!isRecord(event) || typeof event.type !== 'string' || !Number.isInteger(event.seq) || event.seq < 0) {
      this.diag({ code: 'INVALID_EVENT', session_id: projection.sessionId, message: 'event has no valid type/seq' });
      return;
    }
    // Per-session source_seq dedupe. Advancing on a malformed known event keeps
    // replay from looping on it; it can never create a second end record.
    if (event.seq <= projection.lastSourceSeq) return;
    projection.lastSourceSeq = event.seq;
    if (!isIsoUtc(event.time)) {
      this.diag({ code: 'INVALID_EVENT', event_type: event.type, session_id: projection.sessionId, message: 'invalid event time' });
      return;
    }
    const data = event.data;
    if (!isRecord(data)) {
      this.diag({ code: 'INVALID_EVENT_FIELDS', event_type: event.type, session_id: projection.sessionId, message: 'event data is not an object' });
      return;
    }

    try {
      switch (event.type) {
        case 'turn/start': {
          if (!Number.isInteger(data.turn) || (data.turn as number) < 0) return this.invalidFields(projection, event);
          const turn = data.turn as number;
          projection.activeTurns.set(turn, {
            turn,
            startedAt: event.time,
            step: 0,
            toolCalls: 0,
            lastActivity: '开始本轮',
          });
          this.touch(projection, event.time);
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          return;
        }
        case 'step/start': {
          if (!Number.isInteger(data.turn) || !Number.isInteger(data.step) || (data.step as number) < 0) {
            return this.invalidFields(projection, event);
          }
          if (!this.isActiveTurn(projection, data.turn)) return this.unknownActive(projection, event);
          const active = projection.activeTurns.get(data.turn as number)!;
          active.step = data.step as number;
          active.lastActivity = '等待模型返回';
          this.touch(projection, event.time);
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          return;
        }
        case 'step/end': {
          if (!Number.isInteger(data.turn)) return this.invalidFields(projection, event);
          if (!this.isActiveTurn(projection, data.turn)) return this.unknownActive(projection, event);
          this.touch(projection, event.time);
          return;
        }
        case 'user/message': {
          const text = sanitizeTitle(extractMessageText(data.message ?? { content: data.content }));
          this.touch(projection, event.time);
          if (text && projection.titleSource === 'fallback') {
            projection.title = truncateCodePoints(text, 48);
            projection.titleSource = 'first-user-message';
            this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          }
          return;
        }
        case 'assistant/message': {
          if (!Number.isInteger(data.turn)) return this.invalidFields(projection, event);
          if (!this.isActiveTurn(projection, data.turn)) return this.unknownActive(projection, event);
          const active = projection.activeTurns.get(data.turn as number)!;
          active.lastActivity = '模型已回复';
          if (this.shareSummary) {
            const text = sanitizeSummary(extractMessageText(data.message));
            active.summaryCandidate = text || undefined;
          }
          this.touch(projection, event.time);
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          return;
        }
        case 'tool/call': {
          if (!Number.isInteger(data.turn) || typeof data.name !== 'string') return this.invalidFields(projection, event);
          if (!this.isActiveTurn(projection, data.turn)) return this.unknownActive(projection, event);
          const active = projection.activeTurns.get(data.turn as number)!;
          const name = sanitizeToolName(data.name);
          if (!name) return this.invalidFields(projection, event);
          active.currentTool = name;
          active.toolCalls += 1;
          active.lastActivity = `正在调用工具 ${name}`;
          this.touch(projection, event.time);
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          return;
        }
        case 'tool/result': {
          if (!Number.isInteger(data.turn)) return this.invalidFields(projection, event);
          if (!this.isActiveTurn(projection, data.turn)) return this.unknownActive(projection, event);
          const active = projection.activeTurns.get(data.turn as number)!;
          active.currentTool = undefined;
          const hasError = data.error !== undefined && data.error !== null && data.error !== false;
          active.lastActivity = hasError ? '工具返回错误' : '工具已完成';
          this.touch(projection, event.time);
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          return;
        }
        case 'approval/asked': {
          if (typeof data.id !== 'string' || data.id.length === 0) return this.invalidFields(projection, event);
          projection.pendingApprovals.add(data.id);
          this.touch(projection, event.time);
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          return;
        }
        case 'approval/decided': {
          if (typeof data.id !== 'string' || data.id.length === 0) return this.invalidFields(projection, event);
          if (typeof data.outcome !== 'string' || !APPROVAL_OUTCOMES.has(data.outcome)) {
            return this.invalidFields(projection, event);
          }
          if (!projection.pendingApprovals.delete(data.id)) return;
          this.touch(projection, event.time);
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          return;
        }
        case 'turn/end': {
          if (!Number.isInteger(data.turn) || (data.turn as number) < 0) return this.invalidFields(projection, event);
          const reason = data.reason;
          if (!isRecord(reason) || typeof reason.kind !== 'string' || !END_KINDS.has(reason.kind)) {
            this.diag({
              code: 'UNKNOWN_END_REASON',
              event_type: event.type,
              session_id: projection.sessionId,
              message: 'turn/end has a missing or unknown reason',
            });
            // Keep the previous confirmed projection; do not close the turn on
            // a reason we do not understand.
            return;
          }
          const turn = data.turn as number;
          const kind = reason.kind as EndKind;
          const mapping = mapEndReason(kind);
          const active = projection.activeTurns.get(turn);
          const startedAt = active?.startedAt ?? null;
          const key = `${projection.sessionId}:${turn}`;

          projection.activeTurns.delete(turn);
          projection.pendingApprovals.clear();
          this.touch(projection, event.time);

          if (mapping.forked) {
            this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
            return;
          }
          if (this.endedTurns.has(key) || mapping.result === null) {
            // Per-(session, turn) idempotence: remove any stale active state but
            // never produce a second immutable end record.
            this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
            return;
          }

          const occurredMs = Date.parse(event.time);
          const startedMs = startedAt ? Date.parse(startedAt) : Number.NaN;
          const durationMs =
            startedAt && Number.isFinite(occurredMs) && Number.isFinite(startedMs) && occurredMs >= startedMs
              ? occurredMs - startedMs
              : null;
          const summary = this.shareSummary ? active?.summaryCandidate ?? null : null;
          const eventId = await computeEventId(this.hostId, projection.sessionId, turn);
          const record: TurnRecord = {
            event_id: eventId,
            host_id: this.hostId,
            session_id: projection.sessionId,
            session_title: projection.title,
            agent: projection.agent,
            turn,
            result: mapping.result,
            occurred_at: event.time,
            duration_ms: durationMs,
            summary,
          };
          const summaryValue = summary ?? undefined;
          projection.lastTurn = {
            turn,
            result: mapping.result,
            sourceReason: kind,
            startedAt,
            occurredAt: event.time,
            durationMs,
            summary: summaryValue,
          };
          projection.lastMeaningfulReason = kind;
          projection.lastMeaningfulStartedAt = startedAt;
          this.endedTurns.add(key);

          // Same local transaction semantics: upsert first, then turn.ended.
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          this.push({ kind: 'turn.ended', record });
          return;
        }
        case 'api-session/status':
          // Initial reconciliation only: never ends a turn or changes its result.
          return;
        case 'request/context': {
          // The phone chooses a brand logo from this stable key. Model beats
          // gateway provider (see brands.ts); unknown contexts keep the last
          // known agent or fall back to dsh, and never touch turn state.
          const brand = brandFromModel(data.provider, data.model);
          if (!brand || brand === projection.agent) return;
          projection.agent = brand;
          this.touch(projection, event.time);
          this.push({ kind: 'session.upsert', session: this.viewFor(projection) });
          return;
        }
        case 'api-session/removed':
          this.onSessionRemoved(rawSessionId, 'removed');
          return;
        default:
          // Unknown event types are ignored without diagnostics and never infer an end.
          return;
      }
    } catch (error) {
      this.diag({
        code: 'REDUCER_ERROR',
        event_type: event.type,
        session_id: projection.sessionId,
        message: error instanceof Error ? error.name : 'reducer failure',
      });
    }
  }

  private invalidFields(p: SessionProjection, event: DshSessionEvent): void {
    this.diag({
      code: 'INVALID_EVENT_FIELDS',
      event_type: event.type,
      session_id: p.sessionId,
      message: 'required event fields are missing or have the wrong type',
    });
  }

  private unknownActive(p: SessionProjection, event: DshSessionEvent): void {
    this.diag({
      code: 'UNKNOWN_ACTIVE_TURN',
      event_type: event.type,
      session_id: p.sessionId,
      message: 'event references a turn that is not active',
    });
  }
}
