import { appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ipcCall } from './ipc.ts';
import { loadConfig, resolveDataDir, socketPath } from './config.ts';
import { ensureDaemon, stopDaemon } from './host.ts';
import { DshBridge, type DshBridgeOptions } from './bridge.ts';
import { registerPairingUi } from './pairing-ui.ts';
import { approvalSeqsAfter } from './reducer.ts';
import type {
  DshSessionEvent,
  DshSessionHeader,
  ReducerDiagnostic,
} from './reducer.ts';

export const name = 'agentbell-dsh';
/** The in-DSH pairing dialog needs DSH's local Web carrier. */
export const inject = ['webServer'] as const;

export interface DshWebServerLike {
  register(route: {
    kind: 'exact';
    path: string;
    handler: (request: import('node:http').IncomingMessage, response: import('node:http').ServerResponse) => void | Promise<void>;
  }): () => void;
}

export interface DshPluginConfig {
  /** Overrides AGENTBELL_HOME / ~/.agentbell; useful for profiles with isolated data. */
  dataDir?: string;
  autoStart?: boolean;
  /** Optional logger; never receive message text or tokens. */
  log?: (message: string) => void;
}

/** Minimal structural view of the DSH host context (docs/04 §2). */
export interface DshPluginContext {
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  effect?(callback: () => void | (() => void)): unknown;
  get?<T = unknown>(name: string): T | undefined;
  /** DSH local Web carrier; injected for the "手机连接" dialog routes. */
  webServer?: DshWebServerLike;
  sessions?: {
    list?(): unknown[];
  };
}

/** Structural subset of DSH's optional `sessionQuery` service. */
interface DshSessionQueryLike {
  listSessions?(signal?: AbortSignal): Promise<unknown[]>;
  listEvents?(sessionId: string): Promise<unknown[]>;
  readEvent?(request: {
    sessionId: string;
    seq: number;
    before?: number;
    after?: number;
  }): Promise<unknown>;
}

type BacklogItem =
  | { kind: 'created'; header: DshSessionHeader }
  | { kind: 'event'; rawSessionId: string; event: DshSessionEvent }
  | { kind: 'removed'; rawSessionId: string; reason: string };

function toIso(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  }
  return undefined;
}

function idString(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.id === 'string' && record.id.length > 0) return record.id;
    const header = record.header;
    if (header && typeof header === 'object') {
      const headerId = (header as Record<string, unknown>).id;
      if (typeof headerId === 'string' && headerId.length > 0) return headerId;
    }
  }
  return null;
}

/** Convert the live SessionHeader (createdAt: epoch ms) into the reducer input. */
export function normalizeSessionHeader(input: unknown): DshSessionHeader | null {
  if (!input || typeof input !== 'object') return null;
  const container = input as Record<string, unknown>;
  const source = (container.header && typeof container.header === 'object'
    ? container.header
    : container) as Record<string, unknown>;
  const id = idString(source);
  if (!id) return null;
  const header: DshSessionHeader = { id };
  const parent = source.parentSession;
  if (typeof parent === 'string') header.parentSession = parent;
  else if (parent && typeof parent === 'object' && typeof (parent as { id?: unknown }).id === 'string') {
    header.parentSession = (parent as { id: string }).id;
  } else header.parentSession = null;
  if (source.origin === 'user' || source.origin === 'subagent' || source.origin === 'side' || source.origin === 'rewind') {
    header.origin = source.origin;
  }
  if (typeof source.delegationDepth === 'number') header.delegationDepth = source.delegationDepth;
  if (typeof source.agentPreset === 'string') header.agentPreset = source.agentPreset;
  if (typeof source.title === 'string') header.title = source.title;
  if (typeof source.displayTitle === 'string') header.displayTitle = source.displayTitle;
  const createdAt = toIso(source.createdAt);
  if (createdAt) header.createdAt = createdAt;
  return header;
}

/** Convert the live SessionEvent (time: epoch ms) into the reducer input. */
export function normalizeSessionEvent(input: unknown): DshSessionEvent | null {
  if (!input || typeof input !== 'object') return null;
  const source = input as Record<string, unknown>;
  if (typeof source.type !== 'string' || typeof source.seq !== 'number') return null;
  const time = toIso(source.time);
  if (!time) return null;
  return {
    type: source.type,
    seq: source.seq,
    time,
    data: source.data,
  };
}

function register(
  ctx: DshPluginContext,
  dispatch: (item: BacklogItem) => void,
  log: (message: string) => void,
  disposers: Array<() => void>,
): void {
  const keep = (handle: unknown): void => {
    if (typeof handle === 'function') disposers.push(handle as () => void);
  };
  keep(ctx.on('session/created', (...args: unknown[]) => {
    const header = normalizeSessionHeader(args[0]);
    if (header) dispatch({ kind: 'created', header });
  }));
  keep(ctx.on('session/event', (...args: unknown[]) => {
    const rawSessionId = idString(args[0]) ?? idString(args[1]);
    const eventInput = idString(args[1]) ? args[2] : args[1];
    const event = normalizeSessionEvent(eventInput);
    if (!rawSessionId || !event) {
      log('ignored malformed session/event payload');
      return;
    }
    dispatch({ kind: 'event', rawSessionId, event });
  }));
  keep(ctx.on('api-session/removed', (...args: unknown[]) => {
    const rawSessionId = idString(args[0]);
    if (rawSessionId) dispatch({ kind: 'removed', rawSessionId, reason: 'removed' });
  }));
}

/**
 * Return the seq of the latest unclosed `turn/start` in lightweight query
 * records, or null when the latest turn boundary is a `turn/end`.
 */
export function lastUnclosedTurnStartSeq(events: unknown[]): number | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const candidate = events[i];
    if (!candidate || typeof candidate !== 'object') continue;
    const record = candidate as { type?: unknown; seq?: unknown };
    if (record.type !== 'turn/start' && record.type !== 'turn/end') continue;
    return record.type === 'turn/start' && typeof record.seq === 'number' && Number.isFinite(record.seq)
      ? record.seq
      : null;
  }
  return null;
}

/**
 * Return the seq of the newest event of one type from the lightweight query
 * records. Used to restore the brand identity of idle sessions on reconnect
 * without replaying turn history.
 */
export function latestEventSeqOfType(events: unknown[], type: string): number | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const candidate = events[i];
    if (!candidate || typeof candidate !== 'object') continue;
    const record = candidate as { type?: unknown; seq?: unknown };
    if (record.type !== type) continue;
    return typeof record.seq === 'number' && Number.isFinite(record.seq) && record.seq >= 0
      ? record.seq
      : null;
  }
  return null;
}

/**
 * DSH Host bundle entry. Registers listeners immediately, auto-starts linkd
 * through the CLI (unless autoStart=false), then drains the startup backlog in
 * arrival order. All failures stay inside this plugin and never throw into
 * DSH's emitter.
 */
export function apply(ctx: DshPluginContext, config: DshPluginConfig = {}): void {
  const dataDir = resolve(config.dataDir ?? process.env.AGENTBELL_HOME ?? resolveDataDir());
  const writeLog = config.log ?? ((message: string) => process.stderr.write(`[agentbell-dsh] ${message}\n`));
  const log = (message: string): void => {
    try {
      mkdirSync(dataDir, { recursive: true });
      appendFileSync(join(dataDir, 'plugin.log'), `${new Date().toISOString()} ${message}\n`);
    } catch {
      // Logging is diagnostic only.
    }
    writeLog(message);
  };
  const autoStart = config.autoStart !== false;
  const backlog: BacklogItem[] = [];
  let bridge: DshBridge | null = null;
  let ready = false;
  let disposed = false;
  let connecting = false;
  let connectTimer: NodeJS.Timeout | null = null;
  let disposers: Array<() => void> = [];
  let diagnosticLogCount = 0;

  const drain = (): void => {
    if (!bridge || !ready) return;
    while (backlog.length > 0) {
      const item = backlog.shift()!;
      if (item.kind === 'created') void bridge.onSessionCreated(item.header);
      else if (item.kind === 'event') void bridge.onEvent(item.rawSessionId, item.event);
      else void bridge.onSessionRemoved(item.rawSessionId, item.reason);
    }
  };

  const dispatch = (item: BacklogItem): void => {
    if (disposed) return;
    if (backlog.length >= 5000) backlog.shift();
    backlog.push(item);
    if (ready) drain();
  };

  const scheduleConnect = (delayMs: number): void => {
    if (disposed || connectTimer !== null || !autoStart) return;
    connectTimer = setTimeout(() => {
      connectTimer = null;
      void connect();
    }, delayMs);
    connectTimer.unref();
  };

  const submit = async (ops: Parameters<DshBridgeOptions['submit']>[0]): Promise<void> => {
    try {
      await ipcCall(socketPath(dataDir), { op: 'ingest', ops }, 5000);
    } catch (firstError) {
      log(`ingest failed (${firstError instanceof Error ? firstError.message : String(firstError)}); restarting linkd`);
      await ensureDaemon({ dataDir });
      await ipcCall(socketPath(dataDir), { op: 'ingest', ops }, 5000);
    }
  };

  const connect = async (): Promise<void> => {
    if (connecting || disposed) return;
    connecting = true;
    try {
      const status = autoStart
        ? await ensureDaemon({ dataDir })
        : await import('./host.ts').then((host) => host.daemonStatus(dataDir));
      if (!status) throw new Error('linkd is not running and autoStart is disabled');
      if (disposed) return;
      const diagnostics: ReducerDiagnostic[] = [];
      bridge = new DshBridge({
        hostId: status.host.host_id,
        shareSummary: status.policy.share_summary,
        includeDerivedSessions: loadConfig(dataDir).config.includeDerivedSessions,
        submit,
        onDiagnostic: (diagnostic) => {
          diagnostics.push(diagnostic);
          if (diagnostics.length > 50) diagnostics.shift();
          if (diagnosticLogCount < 20) {
            diagnosticLogCount += 1;
            log(`reducer diagnostic: ${diagnostic.code}${diagnostic.event_type ? ` (${diagnostic.event_type})` : ''}`);
          }
        },
      });
      let listed: unknown[] = [];
      try {
        listed = ctx.sessions?.list?.() ?? [];
      } catch {
        listed = [];
      }
      const headers: DshSessionHeader[] = [];
      for (const session of listed) {
        const header = normalizeSessionHeader(session);
        if (header) headers.push(header);
      }
      const query = typeof ctx.get === 'function' ? ctx.get<DshSessionQueryLike>('sessionQuery') : undefined;
      let queryListed = 0;
      if (headers.length === 0 && query && typeof query.listSessions === 'function') {
        try {
          const records = await query.listSessions();
          queryListed = Array.isArray(records) ? records.length : 0;
          for (const record of (Array.isArray(records) ? records : []).slice(0, 100)) {
            const source = record && typeof record === 'object' && 'header' in record
              ? (record as { header?: unknown }).header
              : record;
            const header = normalizeSessionHeader(source);
            if (header) headers.push(header);
          }
        } catch (error) {
          log(`sessionQuery.listSessions failed (${error instanceof Error ? error.message : String(error)})`);
        }
      }
      const initial: BacklogItem[] = headers.map((header) => ({ kind: 'created', header }));
      let hydrated = 0;
      let brandsHydrated = 0;
      let approvalsHydrated = 0;
      if (query && typeof query.listEvents === 'function' && typeof query.readEvent === 'function') {
        for (const header of headers.slice(0, 100)) {
          try {
            const events = await query.listEvents(header.id);
            if (!Array.isArray(events)) continue;
            const openStartSeq = lastUnclosedTurnStartSeq(events);
            const brandSeq = latestEventSeqOfType(events, 'request/context');
            const approvalSeqs = openStartSeq === null ? [] : approvalSeqsAfter(events, openStartSeq);
            const wanted = [...new Set(
              [openStartSeq, brandSeq, ...approvalSeqs].filter((seq): seq is number => seq !== null),
            )].sort((a, b) => a - b);
            for (const seq of wanted) {
              const window = await query.readEvent({
                sessionId: header.id,
                seq,
                before: 0,
                after: 0,
              });
              const target = window && typeof window === 'object'
                ? (window as { target?: unknown }).target
                : undefined;
              if (!target || typeof target !== 'object') continue;
              const event = normalizeSessionEvent(target);
              if (!event) continue;
              if (seq === openStartSeq) {
                if (event.type !== 'turn/start') continue;
                initial.push({ kind: 'event', rawSessionId: header.id, event });
                hydrated += 1;
              } else if (seq === brandSeq) {
                if (event.type !== 'request/context') continue;
                initial.push({ kind: 'event', rawSessionId: header.id, event });
                brandsHydrated += 1;
              } else if (event.type === 'approval/asked' || event.type === 'approval/decided') {
                initial.push({ kind: 'event', rawSessionId: header.id, event });
                approvalsHydrated += 1;
              }
            }
          } catch (error) {
            log(`hydrate failed session=${header.id}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      }
      backlog.unshift(...initial);
      log(
        `connected host=${status.host.host_id} listed=${listed.length} query=${queryListed}`
        + ` registered=${headers.length} active_hydrated=${hydrated} brands_hydrated=${brandsHydrated}`
        + ` approvals_hydrated=${approvalsHydrated}`,
      );
      ready = true;
      drain();
    } catch (error) {
      if (!disposed) {
        log(`linkd unavailable (${error instanceof Error ? error.message : String(error)}); will retry`);
        scheduleConnect(3000);
      }
    } finally {
      connecting = false;
    }
  };

  const start = (): (() => void) => {
    register(ctx, dispatch, log, disposers);
    try {
      disposers.push(registerPairingUi(ctx, { dataDir, autoStart, log }));
    } catch (error) {
      log(`pairing UI registration failed (${error instanceof Error ? error.message : String(error)})`);
    }
    void connect();
    return () => {
      disposed = true;
      ready = false;
      if (connectTimer !== null) clearTimeout(connectTimer);
      connectTimer = null;
      for (const off of disposers) {
        try {
          off();
        } catch {
          // Listener may already be detached by DSH.
        }
      }
      disposers = [];
      bridge?.close();
      bridge = null;
      backlog.length = 0;
      void stopDaemon(dataDir);
    };
  };

  if (typeof ctx.effect === 'function') {
    ctx.effect(start);
  } else {
    const cleanup = start();
    disposers.push(cleanup);
  }
}
