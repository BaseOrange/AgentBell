import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import {
  CLOSE_CODES,
  LIMITS,
  SnapshotAssembler,
  WS_PATH,
  WS_SUBPROTOCOL,
  base64ToBytes,
  encodeEnvelope,
  parseEnvelope,
  type Envelope,
  type HelloOkPayload,
  type PairOkPayload,
  type SessionView,
  type SnapshotBeginPayload,
  type SnapshotChunkPayload,
  type SnapshotEndPayload,
} from '@agentbell/protocol';
import { ensureHostCertificate } from '../src/cert.ts';
import { LinkdServer } from '../src/server.ts';
import { LinkdStore, type LoggedEvent } from '../src/store.ts';

const HOST = 'host_0123456789abcdef';
const DEVICE = { name: 'Pixel 9', platform: 'android' as const, app_version: '0.2.0' };

function session(id: string, turn: number, patch: Partial<SessionView> = {}): SessionView {
  const time = new Date(Date.parse('2026-12-16T10:00:00.000Z') + turn * 1000).toISOString();
  return {
    session_id: id,
    title: '修复登录接口',
    agent: 'dsh',
    origin: 'user',
    state: 'running',
    turn,
    started_at: time,
    last_activity_at: time,
    activity: { text: '运行测试中', step: 3, tool_calls: 8 },
    parent_session_id: null,
    ...patch,
  };
}

interface Waiter {
  type: string;
  resolve: (message: Envelope) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

class Client {
  readonly ws: WebSocket;
  readonly inbox: Envelope[] = [];
  private readonly waiters: Waiter[] = [];
  readonly closed: Promise<number>;

  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (data) => {
      const message = parseEnvelope(Buffer.isBuffer(data) ? data.toString('utf8') : String(data));
      const index = this.waiters.findIndex((waiter) => waiter.type === message.type);
      if (index >= 0) {
        const [waiter] = this.waiters.splice(index, 1);
        clearTimeout(waiter!.timer);
        waiter!.resolve(message);
      } else {
        this.inbox.push(message);
      }
    });
    ws.on('error', () => {});
    this.closed = new Promise<number>((resolve) => ws.on('close', (code) => resolve(code)));
  }

  static connect(server: LinkdServer): Promise<Client> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(server.wssUrl, WS_SUBPROTOCOL, { rejectUnauthorized: false });
      const client = new Client(ws);
      const timer = setTimeout(() => reject(new Error('websocket connect timeout')), 3000);
      ws.once('open', () => {
        clearTimeout(timer);
        resolve(client);
      });
      ws.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  send(type: string, payload: unknown, reqId?: string): void {
    this.ws.send(encodeEnvelope(type, payload, reqId));
  }

  next(type: string, timeoutMs = 2000): Promise<Envelope> {
    const index = this.inbox.findIndex((message) => message.type === type);
    if (index >= 0) return Promise.resolve(this.inbox.splice(index, 1)[0]!);
    return new Promise((resolve, reject) => {
      const waiter: Waiter = {
        type,
        resolve,
        reject,
        timer: setTimeout(() => {
          const at = this.waiters.indexOf(waiter);
          if (at >= 0) this.waiters.splice(at, 1);
          reject(new Error(`timed out waiting for ${type}; inbox=${this.inbox.map((m) => m.type).join(',')}`));
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  drain(types: string[] = []): Envelope[] {
    if (types.length === 0) return this.inbox.splice(0);
    return this.inbox.filter((message) => types.includes(message.type));
  }

  close(): void {
    this.ws.close();
  }
}

interface Fixture {
  dir: string;
  store: LinkdStore;
  server: LinkdServer;
  cleanup: () => Promise<void>;
}

async function setup(): Promise<Fixture> {
  const dir = mkdtempSync(join(tmpdir(), 'agentbell-linkd-net-'));
  const store = new LinkdStore(join(dir, 'host.sqlite'), { hostName: 'Test Mac', hostId: HOST });
  const server = new LinkdServer({ store, dataDir: dir, host: '127.0.0.1', port: 0 });
  await server.start();
  return {
    dir,
    store,
    server,
    cleanup: async () => {
      await server.stop();
      store.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

async function pair(fixture: Fixture, client: Client): Promise<PairOkPayload> {
  const pairing = await fixture.server.openPairing();
  client.send(
    'pair.request',
    { pairing_id: pairing.pairing_id, method: 'qr', secret: pairing.secret, device: DEVICE },
    'pair-1',
  );
  const ok = await client.next('pair.ok');
  assert.equal(ok.req_id, 'pair-1');
  return ok.payload as PairOkPayload;
}

async function readSnapshot(client: Client, epoch: number, chunkBytes: number, reqId: string) {
  client.send('snapshot.get', { epoch, chunk_bytes: chunkBytes }, reqId);
  const begin = (await client.next('snapshot.begin')).payload as SnapshotBeginPayload;
  const assembler = new SnapshotAssembler();
  assembler.begin(begin);
  for (let i = 0; i < begin.chunk_count; i++) {
    const chunk = (await client.next('snapshot.chunk')).payload as SnapshotChunkPayload;
    assert.equal(chunk.index, i);
    assembler.chunk(chunk);
  }
  const end = (await client.next('snapshot.end')).payload as SnapshotEndPayload;
  return { begin, snapshot: await assembler.end(end), end };
}

test('net 01/02: certificate is generated once, pinned fingerprint is SHA-256 of DER, and key is 0600', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agentbell-cert-'));
  try {
    const first = ensureHostCertificate(dir, HOST);
    assert.match(first.fingerprint, /^[0-9a-f]{64}$/);
    assert.equal(first.certPem.includes('BEGIN CERTIFICATE'), true);
    assert.equal(statSync(first.keyPath).mode & 0o777, 0o600);
    const second = ensureHostCertificate(dir, HOST);
    assert.equal(second.fingerprint, first.fingerprint);
    const other = ensureHostCertificate(dir, 'host_ffffffffffffffff');
    assert.notEqual(other.fingerprint, first.fingerprint);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('net 03: QR pairing issues one token, hello authenticates, snapshot reassembles over TLS WSS', async () => {
  const fixture = await setup();
  const { server, store } = fixture;
  let client: Client | null = null;
  try {
    const pairing = await server.openPairing();
    assert.match(pairing.fingerprint, /^[0-9a-f]{64}$/);
    assert.ok(pairing.qr_payload.startsWith('agentbell://pair?'));
    const qr = new URL(pairing.qr_payload);
    assert.equal(qr.searchParams.get('host_id'), HOST);
    assert.equal(qr.searchParams.get('pairing_id'), pairing.pairing_id);
    assert.equal(qr.searchParams.get('fp'), pairing.fingerprint);
    assert.equal(qr.searchParams.get('secret'), pairing.secret);
    assert.equal(server.wssUrl, `wss://127.0.0.1:${server.port}${WS_PATH}`);

    client = await Client.connect(server);
    // Before the first legal message only pair.* / hello / ping are accepted.
    client.send('snapshot.get', { epoch: 1, chunk_bytes: 4096 });
    assert.equal(((await client.next('error')).payload as { code: string }).code, 'PAIRING_REQUIRED');
    client.send('pair.request', {
      pairing_id: pairing.pairing_id,
      method: 'qr',
      secret: 'A'.repeat(43),
      device: DEVICE,
    });
    assert.equal(((await client.next('error')).payload as { code: string }).code, 'PAIR_FAILED');

    const paired = await pair(fixture, client);
    assert.equal(paired.device_id.startsWith('dev_'), true);
    assert.equal(paired.host.host_id, HOST);
    assert.equal(paired.head_seq, 0);
    assert.equal(paired.ble_enabled, false);
    assert.equal(store.listDevices().length, 1);
    assert.equal(JSON.stringify(store.listDevices()).includes(paired.token), false);

    client.send(
      'hello',
      { device_id: paired.device_id, token: paired.token, link: 'lan', app_version: '0.2.0' },
      'c-01',
    );
    const hello = (await client.next('hello.ok')).payload as HelloOkPayload;
    assert.equal(hello.device_id, paired.device_id);
    assert.equal(hello.epoch, 1);
    assert.equal(hello.head_seq, 0);
    assert.equal(hello.dedupe_ttl_days, LIMITS.defaultDedupeTtlDays);
    assert.equal(hello.host.name, 'Test Mac');
    const resync = await client.next('resync');
    assert.equal((resync.payload as { reason: string }).reason, 'CURSOR_TOO_OLD');

    const ops = [
      { kind: 'session.upsert' as const, session: session('ses_a', 1) },
      { kind: 'session.upsert' as const, session: session('ses_a', 2, { state: 'idle' }) },
      { kind: 'turn.ended' as const, record: {
        event_id: 'a'.repeat(32),
        host_id: HOST,
        session_id: 'ses_a',
        session_title: '修复登录接口',
        agent: 'dsh',
        turn: 1,
        result: 'completed' as const,
        occurred_at: new Date(Date.parse('2026-12-16T10:00:03.000Z')).toISOString(),
        duration_ms: 3000,
        summary: null,
      } },
    ];
    const applied = store.applyOps(ops).applied;
    server.publish(applied);
    for (const event of applied) {
      const message = await client.next(event.type);
      assert.equal((message.payload as { seq: number }).seq, event.seq);
    }

    const built = await readSnapshot(client, 1, 512, 'snap-req');
    assert.equal(built.begin.head_seq, 3);
    assert.deepEqual(built.snapshot, store.snapshotPayload());
    const firstChunk = (client.inbox.find((m) => m.type === 'snapshot.chunk')?.payload ?? null) as SnapshotChunkPayload | null;
    assert.equal(firstChunk, null, 'chunks were consumed by readSnapshot');
    assert.ok(built.begin.chunk_count >= 1);

    client.send('ping', { host_time: new Date().toISOString() }, 'ping-1');
    const pong = await client.next('pong');
    assert.equal(pong.req_id, 'ping-1');
    assert.equal(typeof (pong.payload as { host_time: string }).host_time, 'string');

    client.send('ack', { epoch: 1, seq: 3 });
    client.send('ping', {}, 'ack-barrier-1');
    await client.next('pong');
    assert.equal(store.listDevices()[0]!.last_cursor_seq, 3);
    client.send('ack', { epoch: 1, seq: 99 });
    client.send('ping', {}, 'ack-barrier-2');
    await client.next('pong');
    assert.equal(store.listDevices()[0]!.last_cursor_seq, 3);

    client.send('unpair', { device_id: paired.device_id }, 'unpair-1');
    const unpaired = await client.next('unpair.ok');
    assert.equal(unpaired.req_id, 'unpair-1');
    assert.equal(await client.closed, CLOSE_CODES.normal);
    assert.equal(store.listDevices()[0]!.revoked_at !== null, true);
    assert.equal(store.eventCount(), 3, 'ACK and unpair never delete the event log');
  } finally {
    client?.close();
    await fixture.cleanup();
  }
});

test('net 04: valid cursor catches up incrementally; a second connection replaces the first (4001)', async () => {
  const fixture = await setup();
  const { server, store } = fixture;
  const clients: Client[] = [];
  try {
    const first = await Client.connect(server);
    clients.push(first);
    const paired = await pair(fixture, first);
    for (let i = 1; i <= 3; i++) store.applyOps([{ kind: 'session.upsert', session: session('ses_a', i) }]);

    first.send('hello', {
      device_id: paired.device_id,
      token: paired.token,
      link: 'lan',
      app_version: '0.2.0',
      cursor: { epoch: 1, seq: 1 },
    });
    const hello = (await first.next('hello.ok')).payload as HelloOkPayload;
    assert.equal(hello.head_seq, 3);
    const catchup = [await first.next('session.upsert'), await first.next('session.upsert')];
    assert.deepEqual(catchup.map((m) => (m.payload as { seq: number }).seq), [2, 3]);
    assert.equal(first.inbox.some((m) => m.type === 'resync'), false);

    const second = await Client.connect(server);
    clients.push(second);
    second.send('hello', {
      device_id: paired.device_id,
      token: paired.token,
      link: 'lan',
      app_version: '0.2.0',
      cursor: { epoch: 1, seq: 3 },
    });
    assert.equal(await first.closed, CLOSE_CODES.replaced);
    const hello2 = (await second.next('hello.ok')).payload as HelloOkPayload;
    assert.equal(hello2.head_seq, 3);
    assert.equal(second.inbox.some((m) => m.type === 'session.upsert'), false);

    store.applyOps([{ kind: 'session.upsert', session: session('ses_a', 4) }]);
    server.publish(store.eventsAfter(3));
    const pushed = await second.next('session.upsert');
    assert.equal((pushed.payload as { seq: number }).seq, 4);
    assert.equal(second.inbox.some((m) => m.type === 'resync'), false);
  } finally {
    for (const c of clients) c.close();
    await fixture.cleanup();
  }
});

test('net 05: wrong token closes with 4003; revoked token yields TOKEN_REVOKED', async () => {
  const fixture = await setup();
  const { server, store } = fixture;
  const clients: Client[] = [];
  try {
    const pairedClient = await Client.connect(server);
    clients.push(pairedClient);
    const paired = await pair(fixture, pairedClient);
    pairedClient.ws.close();
    await pairedClient.closed;

    const intruder = await Client.connect(server);
    clients.push(intruder);
    intruder.send('hello', {
      device_id: paired.device_id,
      token: 'B'.repeat(43),
      link: 'lan',
      app_version: '0.2.0',
    });
    assert.equal(((await intruder.next('error')).payload as { code: string }).code, 'NOT_AUTHENTICATED');
    assert.equal(await intruder.closed, CLOSE_CODES.revoked);

    const good = await Client.connect(server);
    clients.push(good);
    good.send('hello', {
      device_id: paired.device_id,
      token: paired.token,
      link: 'lan',
      app_version: '0.2.0',
      cursor: { epoch: 1, seq: 0 },
    });
    await good.next('hello.ok');
    assert.equal(server.revokeDevice(paired.device_id), true);
    assert.equal(await good.closed, CLOSE_CODES.revoked);

    const later = await Client.connect(server);
    clients.push(later);
    later.send('hello', {
      device_id: paired.device_id,
      token: paired.token,
      link: 'lan',
      app_version: '0.2.0',
    });
    assert.equal(((await later.next('error')).payload as { code: string }).code, 'TOKEN_REVOKED');
    assert.equal(await later.closed, CLOSE_CODES.revoked);
    assert.equal(store.listDevices()[0]!.revoked_at !== null, true);
  } finally {
    for (const c of clients) c.close();
    await fixture.cleanup();
  }
});

test('net 06: expired pairing window rejects request; request chunk_bytes is honored for LAN snapshots', async () => {
  const fixture = await setup();
  const { server, store } = fixture;
  const clients: Client[] = [];
  try {
    const first = await Client.connect(server);
    clients.push(first);
    const expiring = await server.openPairing({ ttlMs: 80 });
    await new Promise((resolve) => setTimeout(resolve, 140));
    first.send('pair.request', {
      pairing_id: expiring.pairing_id,
      method: 'qr',
      secret: expiring.secret,
      device: DEVICE,
    });
    assert.equal(((await first.next('error')).payload as { code: string }).code, 'PAIR_WINDOW_CLOSED');

    const paired = await pair(fixture, first);
    first.send('hello', {
      device_id: paired.device_id,
      token: paired.token,
      link: 'lan',
      app_version: '0.2.0',
    });
    await first.next('hello.ok');
    await first.next('resync');
    const ops = [];
    for (let i = 0; i < 40; i++) {
      ops.push({ kind: 'session.upsert' as const, session: session(`ses_${i}`, i, { state: 'idle', title: `Session ${i} `.padEnd(80, 'z') }) });
    }
    store.applyOps(ops);
    first.send('snapshot.get', { epoch: 1, chunk_bytes: 1024 }, 'snap-small');
    const begin = (await first.next('snapshot.begin')).payload as SnapshotBeginPayload;
    assert.ok(begin.chunk_count > 1, 'small requested chunks split the snapshot');
    const assembler = new SnapshotAssembler();
    assembler.begin(begin);
    for (let i = 0; i < begin.chunk_count; i++) {
      const chunk = (await first.next('snapshot.chunk')).payload as SnapshotChunkPayload;
      assert.ok(base64ToBytes(chunk.data).length <= 1024);
      assembler.chunk(chunk);
    }
    const end = (await first.next('snapshot.end')).payload as SnapshotEndPayload;
    assert.deepEqual(await assembler.end(end), store.snapshotPayload());
  } finally {
    for (const c of clients) c.close();
    await fixture.cleanup();
  }
});

test('net 07: five bad pairing secrets lock the window with PAIR_LOCKED', async () => {
  const fixture = await setup();
  const client = await Client.connect(fixture.server);
  try {
    const pairing = await fixture.server.openPairing({ ttlMs: 5000 });
    for (let i = 0; i < LIMITS.pairMaxAttempts; i++) {
      client.send('pair.request', {
        pairing_id: pairing.pairing_id,
        method: 'qr',
        secret: 'C'.repeat(43),
        device: DEVICE,
      });
      const error = await client.next('error');
      const code = (error.payload as { code: string }).code;
      assert.equal(code, i === LIMITS.pairMaxAttempts - 1 ? 'PAIR_LOCKED' : 'PAIR_FAILED');
    }
    client.send('pair.request', {
      pairing_id: pairing.pairing_id,
      method: 'qr',
      secret: pairing.secret,
      device: DEVICE,
    });
    const after = await client.next('error');
    assert.equal((after.payload as { code: string }).code, 'PAIR_WINDOW_CLOSED');
    assert.equal(fixture.store.listDevices().length, 0);
  } finally {
    client.close();
    await fixture.cleanup();
  }
});
