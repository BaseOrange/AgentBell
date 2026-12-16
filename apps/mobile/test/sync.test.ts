import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildSnapshot,
  encodeEnvelope,
  errorEnvelope,
  type HostInfo,
  type PairOkPayload,
  type SnapshotBeginPayload,
  type SnapshotChunkPayload,
  type SnapshotEndPayload,
  type SessionView,
  type TurnRecord,
} from '@agentbell/protocol';
import { SyncClient, type AccountState } from '../src/sync/client.ts';
import { InviteError, inviteEndpoint, parsePairInvite, type PairInvite } from '../src/sync/invite.ts';
import type { LanEndpoint } from '../src/sync/invite.ts';
import type { Transport, TransportClose } from '../src/sync/transport.ts';

const HOST_ID = 'host_0123456789abcdef';
const DEVICE_ID = 'dev_0123456789abcdef';
const NOW = Date.parse('2026-12-16T03:00:00.000Z');

const HOST: HostInfo = {
  host_id: HOST_ID,
  name: 'MacBook-Pro',
  agent: 'dsh',
  app_version: '0.2.0',
};

const INVITE: PairInvite = {
  hostId: HOST_ID,
  hostName: 'MacBook-Pro',
  pairingId: 'pair_0123456789abcdef',
  secret: 'S'.repeat(43),
  lanHost: '192.168.1.10',
  lanPort: 47820,
  fingerprint: 'ab'.repeat(32),
  ble: true,
};

class FakeTransport implements Transport {
  readonly sent: string[] = [];
  closed = false;
  private openHandler: (() => void) | null = null;
  private messageHandler: ((text: string) => void) | null = null;
  private closeHandler: ((close: TransportClose) => void) | null = null;

  readonly endpoint: LanEndpoint;

  constructor(endpoint: LanEndpoint) {
    this.endpoint = endpoint;
  }

  onOpen(handler: () => void): void {
    this.openHandler = handler;
  }

  onMessage(handler: (text: string) => void): void {
    this.messageHandler = handler;
  }

  onClose(handler: (close: TransportClose) => void): void {
    this.closeHandler = handler;
  }

  start(): void {
    this.openHandler?.();
  }

  send(text: string): void {
    this.sent.push(text);
  }

  close(): void {
    this.closed = true;
  }

  deliver(type: string, payload: unknown): void {
    this.messageHandler?.(encodeEnvelope(type, payload));
  }

  deliverRaw(text: string): void {
    this.messageHandler?.(text);
  }

  disconnect(reason: string): void {
    this.closeHandler?.({ reason });
  }

  sentTypes(): string[] {
    return this.sent.map((text) => (JSON.parse(text) as { type: string }).type);
  }

  lastPayload<T>(): T {
    const raw = this.sent[this.sent.length - 1];
    assert.ok(raw);
    return (JSON.parse(raw) as { payload: T }).payload;
  }
}

interface Rig {
  client: SyncClient;
  transports: FakeTransport[];
  accounts: AccountState[];
  notified: TurnRecord[];
}

function rig(initial: AccountState | null = null): Rig {
  const transports: FakeTransport[] = [];
  const accounts: AccountState[] = [];
  const notified: TurnRecord[] = [];
  const client = new SyncClient(
    {
      device: { name: 'AgentBell Test', platform: 'ios', app_version: '0.2.0' },
      now: () => NOW,
      handshakeTimeoutMs: 60_000,
      createTransport: (endpoint) => {
        const transport = new FakeTransport(endpoint);
        transports.push(transport);
        return transport;
      },
      onAccount: (account) => accounts.push(account),
      onTurnEnded: (record) => {
        notified.push(record);
      },
    },
    initial,
  );
  return { client, transports, accounts, notified };
}

// Snapshot integrity checks use WebCrypto; one macrotask is not enough to
// guarantee the digest promise has settled on every machine.
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 25));

function pairOk(): PairOkPayload {
  return {
    device_id: DEVICE_ID,
    token: 'T'.repeat(43),
    host: HOST,
    epoch: 1,
    head_seq: 0,
    policy: { notify_on_aborted: false, share_summary: true },
    ble_enabled: true,
  };
}

function helloOk(epoch = 1, headSeq = 2) {
  return {
    host: HOST,
    device_id: DEVICE_ID,
    epoch,
    head_seq: headSeq,
    server_time: new Date(NOW).toISOString(),
    policy: { notify_on_aborted: false, share_summary: true },
    dedupe_ttl_days: 7,
    ble_enabled: true,
  };
}

function sessionUpsert(seq: number, sessionId = 'ses_login', state: SessionView['state'] = 'running') {
  return {
    seq,
    epoch: 1,
    session: {
      session_id: sessionId,
      title: '修复登录接口超时问题',
      agent: 'dsh',
      origin: 'user',
      state,
      turn: 3,
      started_at: state === 'running' ? new Date(NOW - 60_000).toISOString() : null,
      last_activity_at: new Date(NOW).toISOString(),
      activity: state === 'running' ? { text: '正在读取 middleware/auth.ts', step: 5, tool_calls: 12 } : null,
      parent_session_id: null,
    } satisfies SessionView,
  };
}

function turnRecord(result: 'completed' | 'failed' = 'completed'): TurnRecord {
  return {
    event_id: 'a'.repeat(32),
    host_id: HOST_ID,
    session_id: 'ses_login',
    session_title: '修复登录接口超时问题',
    agent: 'dsh',
    turn: 3,
    result,
    occurred_at: new Date(NOW - 1000).toISOString(),
    duration_ms: 65_000,
    summary: '定位到重试策略问题，已补测试。',
  };
}

/** Drive hello -> resync -> snapshot after the caller has started pair(). */
async function fullyPair(client: SyncClient, transport: FakeTransport): Promise<void> {
  transport.deliver('pair.ok', pairOk());
  transport.deliver('hello.ok', helloOk(1, 2));
  transport.deliver('resync', { epoch: 1, head_seq: 2, reason: 'NO_CURSOR' });
  const built = await buildSnapshot({
    snapshotId: 'snap_0123456789abcdef',
    epoch: 1,
    headSeq: 2,
    generatedAt: new Date(NOW).toISOString(),
    sessions: [sessionUpsert(1).session],
    turns: [turnRecord()],
    chunkBytes: 45 * 1024,
    maxMessageBytes: 64 * 1024,
  });
  transport.deliver('snapshot.begin', built.begin);
  for (const chunk of built.chunkPayloads) transport.deliver('snapshot.chunk', chunk);
  transport.deliver('snapshot.end', built.end);
  await tick();
}

test('parses a QR deep link and the JSON printed by the CLI', () => {
  const link =
    `agentbell://pair?v=1&host_id=${HOST_ID}&name=${encodeURIComponent('书房 Mac')}` +
    `&pairing_id=pair_0123456789abcdef&secret=${'S'.repeat(43)}` +
    `&lan=192.168.1.10:47820&fp=${'AB'.repeat(32)}&ble=1`;
  const invite = parsePairInvite(link);
  assert.equal(invite.hostName, '书房 Mac');
  assert.equal(invite.lanHost, '192.168.1.10');
  assert.equal(invite.lanPort, 47820);
  assert.equal(invite.fingerprint, 'ab'.repeat(32));
  assert.equal(invite.ble, true);
  assert.equal(
    parsePairInvite(JSON.stringify({ qr_payload: link, host: 'ignored' })).pairingId,
    'pair_0123456789abcdef',
  );
  assert.deepEqual(inviteEndpoint(invite), {
    url: 'wss://192.168.1.10:47820/agentbell/v1',
    fingerprint: 'ab'.repeat(32),
  });
});

test('accepts bracketed IPv6 LAN addresses and rejects tampered invites', () => {
  const base =
    `agentbell://pair?v=1&host_id=${HOST_ID}&name=Mac` +
    `&pairing_id=pair_0123456789abcdef&secret=${'S'.repeat(43)}&lan=[fd00::10]:47820&fp=${'ab'.repeat(32)}`;
  const invite = parsePairInvite(base);
  assert.equal(invite.lanHost, 'fd00::10');
  assert.equal(inviteEndpoint(invite).url, 'wss://[fd00::10]:47820/agentbell/v1');
  assert.throws(() => parsePairInvite(base.replace('v=1', 'v=2')), InviteError);
  assert.throws(() => parsePairInvite(base.replace(/fp=[0-9a-f]+/, 'fp=zz')), InviteError);
  assert.throws(() => parsePairInvite(base.replace('lan=[fd00::10]:47820', 'lan=fd00::10:47820')), InviteError);
  assert.throws(() => parsePairInvite('https://example.com/pair'), InviteError);
  assert.throws(() => parsePairInvite('   '), InviteError);
});

test('pair -> hello -> resync -> snapshot restores the projection without notifying history', async () => {
  const { client, transports, accounts, notified } = rig();
  client.pair(INVITE);
  assert.equal(transports.length, 1);
  const transport = transports[0]!;
  assert.equal(transport.endpoint.url, 'wss://192.168.1.10:47820/agentbell/v1');
  assert.equal(transport.endpoint.fingerprint, INVITE.fingerprint);
  assert.deepEqual(transport.sentTypes(), ['pair.request']);
  const pairRequest = transport.lastPayload<{
    pairing_id: string;
    method: string;
    secret: string;
    device: { platform: string };
  }>();
  assert.equal(pairRequest.pairing_id, INVITE.pairingId);
  assert.equal(pairRequest.method, 'qr');
  assert.equal(pairRequest.secret, INVITE.secret);
  assert.equal(pairRequest.device.platform, 'ios');

  transport.deliver('pair.ok', pairOk());
  assert.equal(client.account?.device_id, DEVICE_ID);
  assert.equal(client.account?.host?.paired_at, new Date(NOW).toISOString());
  assert.deepEqual(transport.sentTypes(), ['pair.request', 'hello']);
  const hello = transport.lastPayload<{ device_id: string; token: string; cursor?: unknown }>();
  assert.equal(hello.device_id, DEVICE_ID);
  assert.equal(hello.token, 'T'.repeat(43));
  assert.equal(hello.cursor, undefined);

  transport.deliver('hello.ok', helloOk(1, 2));
  assert.equal(client.connectionState.phase, 'syncing');
  transport.deliver('resync', { epoch: 1, head_seq: 2, reason: 'NO_CURSOR' });
  assert.deepEqual(transport.lastPayload(), { epoch: 1, chunk_bytes: 45 * 1024 });

  const built = await buildSnapshot({
    snapshotId: 'snap_0123456789abcdef',
    epoch: 1,
    headSeq: 2,
    generatedAt: new Date(NOW).toISOString(),
    sessions: [sessionUpsert(1).session],
    turns: [turnRecord()],
    chunkBytes: 45 * 1024,
    maxMessageBytes: 64 * 1024,
  });
  transport.deliver('snapshot.begin', built.begin as SnapshotBeginPayload);
  for (const chunk of built.chunkPayloads) transport.deliver('snapshot.chunk', chunk as SnapshotChunkPayload);
  transport.deliver('snapshot.end', built.end as SnapshotEndPayload);
  await tick();

  assert.equal(client.connectionState.phase, 'online');
  assert.equal(client.connectionState.error, null);
  assert.equal(client.connectionState.lastSyncAt, new Date(NOW).toISOString());
  assert.equal(client.account?.host?.sessions.length, 1);
  assert.equal(client.account?.host?.turns.length, 1);
  assert.deepEqual(client.account?.host?.cursor, { epoch: 1, seq: 2 });
  assert.equal(client.account?.host?.notified.length, 0);
  assert.equal(notified.length, 0, 'snapshot turns are history and never trigger notifications');
  assert.ok(accounts.length > 0);
  assert.ok(transports.length === 1);
  client.dispose();
});

test('incremental events advance the cursor, notify once, and ack in order', async () => {
  const { client, transports, notified } = rig();
  client.pair(INVITE);
  const transport = transports[0]!;
  await fullyPair(client, transport);
  const before = transport.sent.length;

  transport.deliver('session.upsert', sessionUpsert(3, 'ses_login', 'idle'));
  transport.deliver('turn.ended', { seq: 4, epoch: 1, record: { ...turnRecord('failed'), event_id: 'b'.repeat(32) } });
  transport.deliver('turn.ended', { seq: 4, epoch: 1, record: { ...turnRecord('failed'), event_id: 'b'.repeat(32) } });
  await tick();
  client.flushAck();

  assert.equal(notified.length, 1);
  assert.equal(notified[0]?.result, 'failed');
  assert.equal(client.account?.host?.cursor?.seq, 4);
  assert.equal(client.account?.host?.turns[0]?.event_id, 'b'.repeat(32));
  assert.equal(client.account?.host?.sessions[0]?.state, 'idle');
  const after = transport.sent.slice(before).map((text) => JSON.parse(text) as { type: string; payload: unknown });
  assert.deepEqual(after[after.length - 1], { v: 1, type: 'ack', payload: { epoch: 1, seq: 4 } });
  assert.equal(after.filter((message) => message.type === 'ack').length, 1);
  client.dispose();
});

test('a sequence gap drops the link and starts reconnect from the saved cursor', async () => {
  const { client, transports } = rig();
  client.pair(INVITE);
  const transport = transports[0]!;
  await fullyPair(client, transport);
  assert.equal(client.connectionState.phase, 'online');

  transport.deliver('session.upsert', sessionUpsert(5));
  assert.equal(transport.closed, true);
  assert.equal(client.connectionState.phase, 'reconnecting');
  assert.equal(client.connectionState.error, '连接已断开');
  assert.deepEqual(client.account?.host?.cursor, { epoch: 1, seq: 2 });
  client.dispose();
  assert.equal(client.connectionState.phase, 'reconnecting');
});

test('error envelopes and malformed frames surface as terminal connection errors', async () => {
  const { client, transports } = rig();
  client.pair(INVITE);
  const transport = transports[0]!;
  transport.deliverRaw(errorEnvelope('PAIR_WINDOW_CLOSED', 'pairing window closed'));
  assert.equal(client.connectionState.phase, 'error');
  assert.match(client.connectionState.error ?? '', /配对窗口已关闭/);
  assert.equal(transport.closed, true);
  assert.equal(client.account, null);

  client.dispose();
  const second = rig();
  second.client.pair(INVITE);
  second.transports[0]!.deliverRaw('{"v":1,"type":"hello.ok","payload":{}}');
  assert.equal(second.client.connectionState.phase, 'error');
  assert.ok(second.transports[0]!.closed);
  second.client.dispose();
});

test('foreground pause closes LAN, and resume reconnects with the saved cursor', async () => {
  const { client, transports } = rig();
  client.pair(INVITE);
  const first = transports[0]!;
  await fullyPair(client, first);
  assert.equal(client.connectionState.phase, 'online');

  client.setForeground(false);
  assert.equal(first.closed, true);
  assert.equal(client.connectionState.phase, 'idle');
  assert.deepEqual(client.account?.host?.cursor, { epoch: 1, seq: 2 });

  client.setForeground(true);
  assert.equal(transports.length, 2);
  const second = transports[1]!;
  assert.deepEqual(second.sentTypes(), ['hello']);
  const hello = second.lastPayload<{ cursor: unknown }>();
  assert.deepEqual(hello.cursor, { epoch: 1, seq: 2 });
  client.dispose();
});

test('background standby keeps an established LAN link but never opens or retries one', async () => {
  const { client, transports } = rig();
  client.pair(INVITE);
  const first = transports[0]!;
  await fullyPair(client, first);

  client.setForeground(false, true);
  assert.equal(first.closed, false);
  assert.equal(client.connectionState.phase, 'online');

  first.disconnect('network lost while hidden');
  await tick();
  assert.equal(transports.length, 1);
  assert.equal(client.connectionState.phase, 'idle');

  client.setForeground(true);
  assert.equal(transports.length, 2);
  const second = transports[1]!;
  assert.deepEqual(second.sentTypes(), ['hello']);
  assert.deepEqual(second.lastPayload<{ cursor: unknown }>().cursor, { epoch: 1, seq: 2 });
  client.dispose();
});

test('notified ids stay bounded and deduplicated', () => {
  const { client, transports } = rig();
  client.pair(INVITE);
  const transport = transports[0]!;
  transport.deliver('pair.ok', pairOk());
  transport.deliver('hello.ok', helloOk(1, 2));
  client.markNotified('x'.repeat(32));
  client.markNotified('x'.repeat(32));
  assert.deepEqual(client.account?.host?.notified, ['x'.repeat(32)]);
  for (let i = 0; i < 205; i++) {
    client.markNotified(i.toString(16).padStart(32, 'f'));
  }
  assert.equal(client.account?.host?.notified.length, 200);
  assert.equal(client.account?.host?.notified.includes('x'.repeat(32)), false);
  client.dispose();
});

test('reports a clear error when the environment cannot create a LAN transport', () => {
  const client = new SyncClient(
    {
      device: { name: 'AgentBell Test', platform: 'ios', app_version: '0.2.0' },
      createTransport: () => {
        throw new Error('当前环境不支持 LAN 传输，请使用 Tauri 应用');
      },
    },
    null,
  );
  client.pair(INVITE);
  assert.equal(client.connectionState.phase, 'error');
  assert.match(client.connectionState.error ?? '', /不支持 LAN 传输/);
  client.dispose();
});
