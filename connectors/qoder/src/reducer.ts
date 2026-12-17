import { LIMITS, computeEventId, sha256HexOfText } from '@agentbell/protocol';
import type { SessionResult, SessionState, SessionView, TurnRecord } from '@agentbell/protocol';

/**
 * Qoder hook events are sparse compared with DSH's session event stream: we
 * reconstruct a small three-state machine from documented lifecycle hooks and
 * persist that machine beside the shared linkd state.
 */
export const QODER_AGENT = 'qoder';
export const DEFAULT_SESSION_TITLE = 'Qoder 会话';
const STATE_VERSION = 1;
const MAX_STATE_SESSIONS = 80;
const ASK_TOOL_PATTERN = /^(?:AskUserQuestion|ask_user_question|AskFollowupQuestion|ask_followup_question)$/;
const ATTENTION_NOTIFICATIONS = new Set([
  'permission_prompt',
  'elicitation_dialog',
  'permission_request',
]);

export interface QoderHookInput {
  session_id?: unknown;
  hook_event_name?: unknown;
  transcript_path?: unknown;
  cwd?: unknown;
  prompt?: unknown;
  tool_name?: unknown;
  notification_type?: unknown;
  error?: unknown;
  [key: string]: unknown;
}

export interface QoderSessionState {
  raw_id: string;
  session_id: string;
  title: string;
  title_from_prompt: boolean;
  turn: number;
  state: SessionState;
  started_at: string | null;
  last_activity_at: string;
}

export interface QoderState {
  version: 1;
  sessions: Record<string, QoderSessionState>;
}

export type QoderProjectionOp =
  | { kind: 'session.upsert'; session: SessionView }
  | { kind: 'turn.ended'; record: TurnRecord };

export interface QoderTransitionContext {
  hostId: string;
  nowMs?: number;
}

export interface QoderTransition {
  state: QoderState;
  ops: QoderProjectionOp[];
}

export function emptyQoderState(): QoderState {
  return { version: STATE_VERSION, sessions: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function truncateCodePoints(value: string, limit: number): string {
  return Array.from(value).slice(0, limit).join('');
}

function stripControl(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ');
}

/** Same privacy-oriented title cleanup as the DSH adapter (no raw code blocks). */
export function sanitizeQoderTitle(value: string): string {
  let text = stripControl(value);
  text = text.replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g, ' ');
  text = text.replace(/`[^`]*`/g, ' ');
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  text = text.replace(/<[^>]*>/g, ' ');
  text = text.replace(/https?:\/\/\S+/g, ' ');
  text = text.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '');
  text = text.replace(/[*_~]+/g, '');
  text = text.replace(/\s+/g, ' ').trim();
  return truncateCodePoints(text, LIMITS.title);
}

/** Stable protocol id for a Qoder session. The prefix also prevents collisions with DSH ids. */
export async function qoderSessionId(rawSessionId: string): Promise<string> {
  return `ses_${(await sha256HexOfText(`qoder:${rawSessionId}`)).slice(0, 32)}`;
}

export function viewOf(entry: QoderSessionState): SessionView {
  return {
    session_id: entry.session_id,
    title: entry.title,
    agent: QODER_AGENT,
    origin: 'user',
    state: entry.state,
    turn: entry.turn,
    started_at: entry.started_at,
    last_activity_at: entry.last_activity_at,
    activity: null,
    parent_session_id: null,
  };
}

function eventKey(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isTerminal(state: SessionState): boolean {
  return state === 'idle' || state === 'error';
}

function cloneState(state: QoderState): Record<string, QoderSessionState> {
  return { ...state.sessions };
}

function pruneSessions(sessions: Record<string, QoderSessionState>): void {
  const entries = Object.values(sessions);
  if (entries.length <= MAX_STATE_SESSIONS) return;
  const removable = entries
    .filter((entry) => isTerminal(entry.state))
    .sort((a, b) => Date.parse(a.last_activity_at) - Date.parse(b.last_activity_at));
  for (const entry of removable) {
    if (Object.keys(sessions).length <= MAX_STATE_SESSIONS) break;
    delete sessions[entry.raw_id];
  }
}

async function endTurn(
  state: QoderState,
  entry: QoderSessionState,
  result: SessionResult,
  nextState: SessionState,
  hostId: string,
  nowMs: number,
): Promise<QoderTransition> {
  const occurredAt = new Date(nowMs).toISOString();
  const startedAtMs = entry.started_at === null ? Number.NaN : Date.parse(entry.started_at);
  const durationMs = Number.isFinite(startedAtMs) ? Math.max(0, nowMs - startedAtMs) : null;
  const ended: QoderSessionState = {
    ...entry,
    state: nextState,
    started_at: null,
    last_activity_at: occurredAt,
  };
  const sessions = cloneState(state);
  sessions[entry.raw_id] = ended;
  const next: QoderState = { version: STATE_VERSION, sessions };
  const record: TurnRecord = {
    event_id: await computeEventId(hostId, entry.session_id, entry.turn),
    host_id: hostId,
    session_id: entry.session_id,
    session_title: entry.title,
    agent: QODER_AGENT,
    turn: entry.turn,
    result,
    occurred_at: occurredAt,
    duration_ms: durationMs,
    summary: null,
  };
  return {
    state: next,
    ops: [
      { kind: 'session.upsert', session: viewOf(ended) },
      { kind: 'turn.ended', record },
    ],
  };
}

function updateEntry(
  state: QoderState,
  entry: QoderSessionState,
  patch: Partial<QoderSessionState>,
  emitOps: boolean,
): QoderTransition {
  const updated: QoderSessionState = { ...entry, ...patch };
  const sessions = cloneState(state);
  sessions[updated.raw_id] = updated;
  const next: QoderState = { version: STATE_VERSION, sessions };
  return {
    state: next,
    ops: emitOps ? [{ kind: 'session.upsert', session: viewOf(updated) }] : [],
  };
}

/**
 * Pure transition for one Qoder hook delivery. The caller persists the returned
 * state only after linkd accepted every op.
 */
export async function applyQoderHook(
  state: QoderState,
  input: QoderHookInput,
  context: QoderTransitionContext,
  eventNameOverride?: string,
): Promise<QoderTransition> {
  const rawId = typeof input.session_id === 'string' ? input.session_id.trim() : '';
  const event = eventKey(eventNameOverride ?? input.hook_event_name);
  if (!rawId || !event) return { state, ops: [] };

  const nowMs = context.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const previous = state.sessions[rawId];

  switch (event) {
    case 'userpromptsubmit': {
      if (previous && !isTerminal(previous.state)) {
        // A missed Stop hook must not turn the previous turn into a completion
        // signal; just move on to the next turn number.
      }
      const promptTitle = sanitizeQoderTitle(typeof input.prompt === 'string' ? input.prompt : '');
      const keepTitle = Boolean(previous?.title_from_prompt);
      const title = keepTitle && previous ? previous.title : promptTitle || previous?.title || DEFAULT_SESSION_TITLE;
      const titleFromPrompt = keepTitle || promptTitle.length > 0;
      const sessionId = previous?.session_id ?? (await qoderSessionId(rawId));
      const entry: QoderSessionState = {
        raw_id: rawId,
        session_id: sessionId,
        title,
        title_from_prompt: titleFromPrompt,
        turn: (previous?.turn ?? 0) + 1,
        state: 'running',
        started_at: nowIso,
        last_activity_at: nowIso,
      };
      const sessions = cloneState(state);
      sessions[rawId] = entry;
      pruneSessions(sessions);
      return {
        state: { version: STATE_VERSION, sessions },
        ops: [{ kind: 'session.upsert', session: viewOf(entry) }],
      };
    }

    case 'permissionrequest':
      if (!previous || previous.state !== 'running') return { state, ops: [] };
      return updateEntry(state, previous, { state: 'waiting_input', last_activity_at: nowIso }, true);

    case 'pretooluse': {
      const toolName = typeof input.tool_name === 'string' ? input.tool_name.trim() : '';
      if (!ASK_TOOL_PATTERN.test(toolName)) return { state, ops: [] };
      if (!previous || previous.state !== 'running') return { state, ops: [] };
      return updateEntry(state, previous, { state: 'waiting_input', last_activity_at: nowIso }, true);
    }

    case 'notification': {
      const notificationType = typeof input.notification_type === 'string' ? input.notification_type : '';
      if (!ATTENTION_NOTIFICATIONS.has(notificationType)) return { state, ops: [] };
      if (!previous || previous.state !== 'running') return { state, ops: [] };
      return updateEntry(state, previous, { state: 'waiting_input', last_activity_at: nowIso }, true);
    }

    case 'posttooluse':
    case 'posttoolusefailure':
    case 'permissiondenied':
      if (!previous || previous.state !== 'waiting_input') return { state, ops: [] };
      return updateEntry(state, previous, { state: 'running', last_activity_at: nowIso }, true);

    case 'stop':
      if (!previous || isTerminal(previous.state)) return { state, ops: [] };
      return endTurn(state, previous, 'completed', 'idle', context.hostId, nowMs);

    case 'stopfailure':
      if (!previous || isTerminal(previous.state)) return { state, ops: [] };
      return endTurn(state, previous, 'failed', 'error', context.hostId, nowMs);

    case 'sessionend':
      if (!previous || isTerminal(previous.state)) return { state, ops: [] };
      return endTurn(state, previous, 'cancelled', 'idle', context.hostId, nowMs);

    default:
      return { state, ops: [] };
  }
}

const VALID_STATES: ReadonlySet<string> = new Set(['running', 'waiting_input', 'idle', 'error']);

/** Tolerant loader for the persisted state file; malformed entries are dropped. */
export function normalizeQoderState(value: unknown): QoderState {
  const empty = emptyQoderState();
  if (!isRecord(value) || !isRecord(value.sessions)) return empty;
  const sessions: Record<string, QoderSessionState> = {};
  for (const [rawId, candidate] of Object.entries(value.sessions)) {
    if (!isRecord(candidate)) continue;
    if (
      typeof candidate.session_id !== 'string' ||
      typeof candidate.title !== 'string' ||
      typeof candidate.state !== 'string' ||
      !VALID_STATES.has(candidate.state) ||
      typeof candidate.turn !== 'number' ||
      !Number.isInteger(candidate.turn) ||
      candidate.turn < 0 ||
      typeof candidate.last_activity_at !== 'string' ||
      !Number.isFinite(Date.parse(candidate.last_activity_at))
    ) {
      continue;
    }
    const startedAt = typeof candidate.started_at === 'string' ? candidate.started_at : null;
    sessions[rawId] = {
      raw_id: rawId,
      session_id: candidate.session_id,
      title: truncateCodePoints(candidate.title || DEFAULT_SESSION_TITLE, LIMITS.title),
      title_from_prompt: candidate.title_from_prompt === true,
      turn: candidate.turn,
      state: candidate.state as SessionState,
      started_at: startedAt && Number.isFinite(Date.parse(startedAt)) ? startedAt : null,
      last_activity_at: candidate.last_activity_at,
    };
  }
  return { version: STATE_VERSION, sessions };
}
