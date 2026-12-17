import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, test } from 'node:test';
import type { PairingWindow } from '@agentbell/linkd';
import type { LinkdStatus } from '../../dsh/src/daemon.ts';
import { processQoderHook } from '../src/hook.ts';
import { createAgentBellToolHandler, runMcpServer } from '../src/mcp.ts';
import { renderQrPng } from '../src/qr.ts';
import {
  applyQoderHook,
  emptyQoderState,
  qoderSessionId,
  sanitizeQoderTitle,
  type QoderHookInput,
  type QoderState,
} from '../src/reducer.ts';
import { loadQoderState } from '../src/state.ts';

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ab-qoder-test-'));
  tempDirs.push(dir);
  return dir;
}

function fakeStatus(hostId = 'host_test0001'): LinkdStatus {
  return {
    pid: 1,
    started_at: '2026-01-01T00:00:00.000Z',
    data_dir: '/tmp/ab-test',
    socket_path: '/tmp/ab-test/linkd.sock',
    host: { host_id: hostId, name: 'Test Mac' },
    epoch: 1,
    head_seq: 0,
    event_count: 0,
    policy: { notify_on_aborted: false, share_summary: true },
    lan: {
      enabled: true,
      host: '192.168.1.2',
      port: 47820,
      wss_url: 'wss://192.168.1.2:47820/agentbell/v1',
      fingerprint: 'AA:BB',
    },
    ble_enabled: false,
    devices: { paired: 1, online: [] },
    pending_pairing: null,
    last_event_at: null,
    config_path: '/tmp/ab-test/config.json',
  };
}

function pairing(seq: number): PairingWindow {
  return {
    pairing_id: `pair_${seq}`,
    secret: 'do-not-leak',
    host_id: 'host_test0001',
    host_name: 'Test Mac',
    expires_at: new Date(Date.now() + 300_000).toISOString(),
    lan_host: '192.168.1.2',
    lan_port: 47820,
    fingerprint: 'AA:BB',
    qr_payload: `agentbell://pair?${seq}`,
  };
}

test('Qoder state machine: prompt → permission → resume → completed with one end record', async () => {
  let state: QoderState = emptyQoderState();
  const ctx = { hostId: 'host_test0001', nowMs: 1_000_000 };
  const feed = async (event: string, extra: Partial<QoderHookInput> = {}, nowMs?: number) => {
    const result = await applyQoderHook(
      state,
      { session_id: 'raw-1', hook_event_name: event, ...extra },
      { ...ctx, ...(nowMs !== undefined ? { nowMs } : {}) },
    );
    state = result.state;
    return result;
  };

  const prompt = await feed('UserPromptSubmit', { prompt: '帮我看看 `secret()` 和 https://example.com/x 的实现' }, 1_000_000);
  assert.equal(prompt.ops.length, 1);
  const view = prompt.ops[0]!.kind === 'session.upsert' ? prompt.ops[0]!.session : null;
  assert.ok(view);
  assert.equal(view.agent, 'qoder');
  assert.equal(view.state, 'running');
  assert.equal(view.turn, 1);
  assert.equal(view.title, '帮我看看 和 的实现');
  assert.equal(view.started_at, new Date(1_000_000).toISOString());

  assert.equal((await feed('PreToolUse', { tool_name: 'Bash' }, 1_100_000)).ops.length, 0);
  const waiting = await feed('PreToolUse', { tool_name: 'AskUserQuestion' }, 1_200_000);
  assert.equal(waiting.ops[0]!.kind === 'session.upsert' ? waiting.ops[0]!.session.state : null, 'waiting_input');
  const resumed = await feed('PostToolUse', { tool_name: 'AskUserQuestion' }, 1_300_000);
  assert.equal(resumed.ops[0]!.kind === 'session.upsert' ? resumed.ops[0]!.session.state : null, 'running');

  const stopped = await feed('Stop', {}, 1_900_000);
  assert.deepEqual(stopped.ops.map((op) => op.kind), ['session.upsert', 'turn.ended']);
  const end = stopped.ops.find((op) => op.kind === 'turn.ended');
  assert.ok(end && end.kind === 'turn.ended');
  assert.equal(end.record.agent, 'qoder');
  assert.equal(end.record.result, 'completed');
  assert.equal(end.record.turn, 1);
  assert.equal(end.record.duration_ms, 900_000);
  assert.equal(end.record.summary, null);
  assert.equal(JSON.stringify(end.record).includes('secret()'), false);
  assert.equal((await feed('Stop', {}, 2_000_000)).ops.length, 0);
});

test('Qoder state machine: attention notifications, failures and session end', async () => {
  const ctx = { hostId: 'host_test0001', nowMs: 5_000_000 };
  let state: QoderState = emptyQoderState();
  const feed = async (event: string, session = 'raw-2', extra: Partial<QoderHookInput> = {}) => {
    const result = await applyQoderHook(state, { session_id: session, hook_event_name: event, ...extra }, ctx);
    state = result.state;
    return result;
  };
  await feed('UserPromptSubmit', 'raw-a', { prompt: 'first session' });
  await feed('UserPromptSubmit', 'raw-b', { prompt: 'second session' });
  const notice = await feed('Notification', 'raw-a', { notification_type: 'permission_prompt' });
  assert.equal(notice.ops[0]!.kind === 'session.upsert' ? notice.ops[0]!.session.state : null, 'waiting_input');
  const denied = await feed('PermissionDenied', 'raw-a');
  assert.equal(denied.ops[0]!.kind === 'session.upsert' ? denied.ops[0]!.session.state : null, 'running');

  const failed = await feed('StopFailure', 'raw-b', { error: 'upstream exploded' });
  const failedRecord = failed.ops.find((op) => op.kind === 'turn.ended');
  assert.ok(failedRecord && failedRecord.kind === 'turn.ended');
  assert.equal(failedRecord.record.result, 'failed');
  assert.equal(JSON.stringify(failedRecord.record).includes('upstream exploded'), false);
  assert.equal(failedRecord.record.session_title, 'second session');

  const ended = await feed('SessionEnd', 'raw-a');
  const endRecord = ended.ops.find((op) => op.kind === 'turn.ended');
  assert.ok(endRecord && endRecord.kind === 'turn.ended');
  assert.equal(endRecord.record.result, 'cancelled');
  assert.equal(endRecord.record.turn, 1);
});

test('Qoder session ids are prefixed, stable and titles stay bounded', async () => {
  const a = await qoderSessionId('raw-1');
  const b = await qoderSessionId('raw-1');
  assert.match(a, /^ses_[0-9a-f]{32}$/);
  assert.equal(a, b);
  assert.notEqual(a, await qoderSessionId('raw-2'));
  assert.ok(Array.from(sanitizeQoderTitle('x'.repeat(200))).length <= 120);
  assert.equal(sanitizeQoderTitle('```js\nconst secret = 1\n```'), '');
});

test('hook runner serializes state, skips no-op events and always sends the real host id on end', async () => {
  const dataDir = tempDir();
  const ensured: number[] = [];
  const ingested: unknown[][] = [];
  const options = {
    dataDir,
    cliEntry: '/fake/agentbell-qoder.mjs',
    nowMs: 10_000_000,
    ensure: async () => {
      ensured.push(1);
      return { host: { host_id: 'host_test0001', name: 'Test Mac' } };
    },
    ingest: async (_dir: string, ops: unknown[]) => {
      ingested.push(ops);
    },
  };
  await processQoderHook(
    { session_id: 'raw-hook', hook_event_name: 'UserPromptSubmit', prompt: '实现手机配对' },
    options,
  );
  assert.equal(ensured.length, 1);
  assert.equal(ingested.length, 1);
  assert.equal(loadQoderState(dataDir).sessions['raw-hook']?.state, 'running');
  assert.equal(readFileSync(join(dataDir, 'qoder-plugin.log'), 'utf8').includes('实现手机配对'), false);

  const noop = await processQoderHook(
    { session_id: 'raw-hook', hook_event_name: 'PreToolUse', tool_name: 'Read' },
    options,
  );
  assert.equal(noop.status, 'noop');
  assert.equal(ensured.length, 1);
  assert.equal(ingested.length, 1);

  await processQoderHook({ session_id: 'raw-hook', hook_event_name: 'Stop' }, { ...options, nowMs: 10_002_000 });
  const ops = ingested[ingested.length - 1] as Array<{ kind: string; record?: { host_id: string; result: string } }>;
  const end = ops.find((op) => op.kind === 'turn.ended');
  assert.equal(end?.record?.host_id, 'host_test0001');
  assert.equal(end?.record?.result, 'completed');
  assert.equal(loadQoderState(dataDir).sessions['raw-hook']?.state, 'idle');
});

test('hook runner retries ingest once without advancing local state on the failed attempt', async () => {
  const dataDir = tempDir();
  let ensureCalls = 0;
  let ingestCalls = 0;
  let seenStateBeforeRetry: string | null = null;
  const result = await processQoderHook(
    { session_id: 'raw-retry', hook_event_name: 'UserPromptSubmit', prompt: 'retry me' },
    {
      dataDir,
      cliEntry: '/fake/cli.mjs',
      ensure: async () => {
        ensureCalls += 1;
        return { host: { host_id: 'host_test0001', name: 'Test Mac' } };
      },
      ingest: async () => {
        ingestCalls += 1;
        if (ingestCalls === 1) {
          seenStateBeforeRetry = loadQoderState(dataDir).sessions['raw-retry']?.state ?? null;
          throw new Error('daemon restarted');
        }
      },
    },
  );
  assert.equal(result.status, 'ingested');
  assert.equal(ensureCalls, 2);
  assert.equal(ingestCalls, 2);
  assert.equal(seenStateBeforeRetry, null);
  assert.equal(loadQoderState(dataDir).sessions['raw-retry']?.state, 'running');
});

test('MCP tool handler writes a Qoder-renderable QR file, reuses it and hides the secret', async () => {
  let now = 1_000_000;
  let creates = 0;
  const dataDir = tempDir();
  const handler = createAgentBellToolHandler({
    dataDir,
    now: () => now,
    createPairing: async () => {
      creates += 1;
      const window = pairing(creates);
      return { ...window, expires_at: new Date(now + 300_000).toISOString() };
    },
    renderQr: () => Buffer.from('fake-png'),
    getStatus: async () => fakeStatus(),
  });

  const first = await handler('agentbell_pair', {});
  assert.equal(first.isError, undefined);
  assert.equal(first.content.length, 1);
  const firstText = first.content[0];
  assert.ok(firstText && firstText.type === 'text');
  const imageMatch = firstText.text.match(/!\[AgentBell 手机配对二维码\]\(<([^>]+)>\)/);
  assert.ok(imageMatch, 'returns a markdown image line using angle brackets');
  const imageFile = imageMatch[1]!;
  assert.equal(imageFile, join(dataDir, 'qoder', 'pair-pair_1.png'));
  assert.equal(readFileSync(imageFile, 'utf8'), 'fake-png');
  assert.match(firstText.text, /原样单独输出/);
  assert.match(firstText.text, /不要放进代码块/);
  assert.match(firstText.text, /Test Mac/);
  assert.match(firstText.text, /DSH 与 Qoder/);
  assert.equal(firstText.text.includes('do-not-leak'), false);

  now += 100_000;
  await handler('agentbell_pair', {});
  assert.equal(creates, 1, 'valid invitation is reused');

  now += 200_000;
  const refreshed = await handler('agentbell_pair', {});
  assert.equal(creates, 2, 'invitation close to expiry is replaced');
  assert.match(
    refreshed.content[0]?.type === 'text' ? refreshed.content[0].text : '',
    /pair-pair_2\.png/,
  );

  await handler('agentbell_pair', { refresh: true });
  assert.equal(creates, 3);
  const badTtl = await handler('agentbell_pair', { ttl_seconds: 5 });
  assert.equal(badTtl.isError, true);
  const status = await handler('agentbell_status', {});
  assert.match(status.content[0]?.type === 'text' ? status.content[0].text : '', /已配对设备：1 台/);
});

test('MCP server protocol handles initialize, tools/list, tool calls and errors on a stdio stream', async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  let raw = '';
  output.on('data', (chunk: Buffer) => {
    raw += chunk.toString();
  });
  let calls = 0;
  const server = runMcpServer(input, output, async (name) => {
    calls += 1;
    return { content: [{ type: 'text', text: `called:${name}` }] };
  });
  input.end(
    [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }),
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'agentbell_pair', arguments: {} } }),
      JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'unknown', arguments: {} } }),
      JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'ping' }),
    ].join('\n') + '\n',
  );
  await server;
  const messages = raw.trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>);
  assert.equal(messages.length, 5);
  const byId = new Map(messages.map((message) => [message.id as number, message]));
  const init = byId.get(1)?.result as { protocolVersion: string; serverInfo: { name: string } };
  assert.equal(init.protocolVersion, '2025-06-18');
  assert.equal(init.serverInfo.name, 'agentbell-qoder');
  const tools = byId.get(2)?.result as { tools: Array<{ name: string }> };
  assert.deepEqual(tools.tools.map((tool) => tool.name), ['agentbell_pair', 'agentbell_status']);
  const call = byId.get(3)?.result as { content: Array<{ text: string }> };
  assert.equal(call.content[0]?.text, 'called:agentbell_pair');
  assert.equal((byId.get(4)?.error as { code: number }).code, -32602);
  assert.deepEqual(byId.get(5)?.result, {});
  assert.equal(calls, 1);
});

test('QR renderer emits a PNG with matching dimensions and works for invite payloads', () => {
  const png = renderQrPng('agentbell://pair?host=host_test0001&pairing=pair_1&secret=redacted', { scale: 6, margin: 4 });
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert.equal(width, height);
  assert.ok(width >= 200 && width <= 1400);
  assert.throws(() => renderQrPng(''));
});
