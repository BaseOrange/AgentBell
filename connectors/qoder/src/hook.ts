import { fileURLToPath } from 'node:url';
import { resolveDataDir, socketPath } from '../../dsh/src/config.ts';
import { ipcCall } from '../../dsh/src/ipc.ts';
import {
  applyQoderHook,
  type QoderHookInput,
  type QoderProjectionOp,
} from './reducer.ts';
import { ensureSharedHost, qoderCliEntry } from './pairing.ts';
import { loadQoderState, logQoder, saveQoderState, withQoderStateLock } from './state.ts';

const RELEVANT_EVENTS = new Set([
  'userpromptsubmit',
  'permissionrequest',
  'pretooluse',
  'posttooluse',
  'posttoolusefailure',
  'permissiondenied',
  'notification',
  'stop',
  'stopfailure',
  'sessionend',
]);

export interface QoderHookOptions {
  dataDir?: string;
  eventName?: string;
  nowMs?: number;
  cliEntry?: string;
  /** Test seams; production uses the shared linkd over its local socket. */
  ensure?: (options: { dataDir: string; cliEntry: string; timeoutMs: number }) => Promise<{ host: { host_id: string } }>;
  ingest?: (dataDir: string, ops: QoderProjectionOp[]) => Promise<void>;
}

export interface QoderHookResult {
  status: 'skipped' | 'noop' | 'ingested';
  ops: number;
}

function eventKey(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Handle one hook delivery: serialize state access, compute the state machine
 * transition, ingest the projection batch into the shared linkd, and only
 * then persist the new local state. On ingest failure the old state survives
 * and the hook exits without disturbing Qoder.
 */
export async function processQoderHook(
  input: QoderHookInput,
  options: QoderHookOptions = {},
): Promise<QoderHookResult> {
  const rawSessionId = typeof input.session_id === 'string' ? input.session_id.trim() : '';
  const event = eventKey(options.eventName ?? input.hook_event_name);
  if (!rawSessionId || !RELEVANT_EVENTS.has(event)) return { status: 'skipped', ops: 0 };

  const dataDir = options.dataDir ?? resolveDataDir();
  return withQoderStateLock(dataDir, async () => {
    const state = loadQoderState(dataDir);
    const cliEntry = options.cliEntry ?? qoderCliEntry();
    const ensure = options.ensure ?? ((request) => ensureSharedHost(request.dataDir, request));
    const nowMs = options.nowMs ?? Date.now();
    let transition = await applyQoderHook(state, input, { hostId: '', nowMs }, options.eventName);
    const needsHostId = transition.ops.some((op) => op.kind === 'turn.ended');
    if (needsHostId) {
      const status = await ensure({ dataDir, cliEntry, timeoutMs: 5_000 });
      transition = await applyQoderHook(state, input, { hostId: status.host.host_id, nowMs }, options.eventName);
    }
    if (transition.ops.length === 0) return { status: 'noop', ops: 0 };
    // Non-terminal transitions also need linkd before ingestion, but they do
    // not need a host id; avoid spawning the daemon for no-op hook events.
    if (!needsHostId) await ensure({ dataDir, cliEntry, timeoutMs: 5_000 });

    const ingest =
      options.ingest ??
      (async (dir: string, ops: QoderProjectionOp[]): Promise<void> => {
        await ipcCall(socketPath(dir), { op: 'ingest', ops }, 4_000);
      });
    try {
      await ingest(dataDir, transition.ops);
    } catch {
      // A daemon may have restarted between ensure and ingest; retry once.
      if (needsHostId) await ensure({ dataDir, cliEntry, timeoutMs: 5_000 });
      else await ensure({ dataDir, cliEntry, timeoutMs: 5_000 });
      await ingest(dataDir, transition.ops);
    }
    saveQoderState(dataDir, transition.state);
    const shortId = transition.ops[0]?.kind === 'session.upsert'
      ? transition.ops[0].session.session_id.slice(-8)
      : '........';
    logQoder(dataDir, `hook ${event} ops=${transition.ops.length} session=…${shortId}`);
    return { status: 'ingested', ops: transition.ops.length };
  });
}

export async function readStdinText(stream: NodeJS.ReadableStream = process.stdin, maxBytes = 2 * 1024 * 1024): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    total += buffer.length;
    if (total > maxBytes) throw new Error('hook stdin exceeded 2 MiB');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function parseHookInput(text: string): QoderHookInput | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as QoderHookInput;
  } catch {
    return null;
  }
}

/** CLI adapter: never writes to stdout and always lets Qoder continue. */
export async function runHookFromStdin(eventName?: string): Promise<void> {
  const dataDir = process.env.AGENTBELL_HOME?.trim() || resolveDataDir();
  try {
    const input = parseHookInput(await readStdinText());
    if (!input) {
      logQoder(dataDir, `hook ${eventName ?? 'unknown'} ignored invalid JSON input`);
      return;
    }
    const result = await processQoderHook(input, {
      dataDir,
      ...(eventName ? { eventName } : {}),
    });
    if (result.status === 'skipped') return;
  } catch (error) {
    logQoder(dataDir, `hook ${eventName ?? 'unknown'} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** For diagnostics and tests: identify this module in source vs bundled mode. */
export function qoderModulePath(): string {
  return fileURLToPath(import.meta.url);
}
