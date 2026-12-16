import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  LIMITS,
  SnapshotAssembler,
  bytesToBase64,
  type HostPolicy,
  type SessionView,
  type TurnRecord,
} from '@agentbell/protocol';
import { LinkdStore, type ProjectionOp } from '../src/store.ts';
import { DshSessionReducer } from '../../../connectors/dsh/src/reducer.ts';

const HOST = 'host_0123456789abcdef';
const BASE = Date.parse('2026-12-16T10:00:00.000Z');
const at = (seconds: number): string => new Date(BASE + seconds * 1000).toISOString();

function view(id: string, patch: Partial<SessionView> = {}): SessionView {
  return {
    session_id: id,
    title: '修复登录接口',
    agent: 'dsh',
    origin: 'user',
    state: 'idle',
    turn: 1,
    started_at: at(0),
    last_activity_at: at(5),
    activity: null,
    parent_session_id: null,
    ...patch,
  };
}

function record(eventId: string, patch: Partial<TurnRecord> = {}): TurnRecord {
  return {
    event_id: eventId,
    host_id: HOST,
    session_id: 'ses_a',
    session_title: '修复登录接口',
    agent: 'dsh',
    turn: 1,
    result: 'completed',
    occurred_at: at(5),
    duration_ms: 5000,
    summary: null,
    ...patch,
  };
}

function makeStore(): { store: LinkdStore; clock: { value: number } } {
  const clock = { value: BASE };
  const store = new LinkdStore(':memory:', { hostId: HOST, hostName: 'MacBook-Test', now: () => clock.value });
  return { store, clock };
}

test('store 01: host identity, epoch and head_seq initialize and persist across reopen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agentbell-linkd-'));
  const path = join(dir, 'host.sqlite');
  try {
    let store = new LinkdStore(path, { hostId: HOST, hostName: 'My Mac', epoch: 7, now: () => BASE });
    assert.equal(store.hostId, HOST);
    assert.equal(store.epoch(), 7);
    assert.equal(store.headSeq(), 0);
    assert.equal(store.hostName(), 'My Mac');
    assert.deepEqual(store.policy(), { notify_on_aborted: false, share_summary: false });
    store.applyOps([{ kind: 'session.upsert', session: view('ses_a') }]);
    store.close();

    store = new LinkdStore(path, { hostId: HOST, hostName: 'Other', epoch: 99, now: () => BASE });
    assert.equal(store.hostId, HOST);
    assert.equal(store.epoch(), 7);
    assert.equal(store.headSeq(), 1);
    assert.equal(store.hostName(), 'My Mac');
    assert.equal(store.snapshotPayload().sessions.length, 1);
    store.close();

    assert.throws(() => new LinkdStore(path, { hostId: 'host_ffffffffffffffff' }), /host_id mismatch/);
    const auto = new LinkdStore(':memory:');
    assert.match(auto.hostId, /^host_[0-9a-f]{16}$/);
    assert.equal(auto.epoch(), 1);
    auto.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('store 02: session/turn ops allocate consecutive seq and snapshot in host_seq order', () => {
  const { store } = makeStore();
  const result = store.applyOps([
    { kind: 'session.upsert', session: view('ses_a', { state: 'running', activity: { text: '运行测试中', step: 3, tool_calls: 8 }, turn: 42 }) },
    { kind: 'session.upsert', session: view('ses_a', { state: 'idle', turn: 42 }) },
    { kind: 'turn.ended', record: record('a'.repeat(32), { turn: 42 }) },
  ]);
  assert.deepEqual(result.applied.map((e) => e.seq), [1, 2, 3]);
  assert.deepEqual(result.applied.map((e) => e.type), ['session.upsert', 'session.upsert', 'turn.ended']);
  assert.equal(result.headSeq, 3);
  const snap = store.snapshotPayload();
  assert.equal(snap.sessions.length, 1);
  assert.equal(snap.sessions[0]!.state, 'idle');
  assert.deepEqual(snap.turns.map((t) => t.event_id), ['a'.repeat(32)]);
  const ended = store.eventsAfter(2)[0]!.payload as { seq: number; epoch: number; record: TurnRecord };
  assert.equal(ended.seq, 3);
  assert.equal(ended.epoch, 1);
  assert.equal(ended.record.turn, 42);
  const removed = store.applyOps([{ kind: 'session.removed', session_id: 'ses_a', reason: 'deleted' }]);
  assert.equal(removed.applied[0]!.seq, 4);
  assert.equal(store.snapshotPayload().sessions.length, 0);
  assert.equal(store.snapshotPayload().turns.length, 1, 'history survives session removal');
  store.close();
});

test('store 03: identical projections and duplicate end records consume no seq', () => {
  const { store } = makeStore();
  store.applyOps([{ kind: 'session.upsert', session: view('ses_a') }]);
  const same = store.applyOps([{ kind: 'session.upsert', session: view('ses_a') }]);
  assert.equal(same.applied.length, 0);
  assert.equal(same.skipped, 1);
  assert.equal(store.headSeq(), 1);
  store.applyOps([{ kind: 'turn.ended', record: record('b'.repeat(32)) }]);
  const dupRecord = store.applyOps([{ kind: 'turn.ended', record: record('b'.repeat(32)) }]);
  assert.equal(dupRecord.skipped, 1);
  assert.equal(store.headSeq(), 2);
  const changed = store.applyOps([{ kind: 'session.upsert', session: view('ses_a', { title: '新标题' }) }]);
  assert.equal(changed.applied[0]!.seq, 3);
  store.close();
});

test('store 04: cursor planning replays only newer events and resyncs on gap/epoch errors', () => {
  const { store } = makeStore();
  for (let i = 1; i <= 3; i++) store.applyOps([{ kind: 'session.upsert', session: view('ses_a', { turn: i }) }]);
  const fromOne = store.planSync({ epoch: 1, seq: 1 });
  assert.equal(fromOne.mode, 'incremental');
  assert.deepEqual(fromOne.events.map((e) => e.seq), [2, 3]);
  assert.equal(store.planSync({ epoch: 1, seq: 3 }).events.length, 0);
  assert.equal(store.planSync({ epoch: 1, seq: 3 }).mode, 'incremental');
  assert.equal(store.planSync().mode, 'resync');
  assert.equal(store.planSync({ epoch: 2, seq: 1 }).resyncReason, 'CURSOR_EPOCH_MISMATCH');
  assert.equal(store.planSync({ epoch: 1, seq: 4 }).resyncReason, 'CURSOR_TOO_OLD');
  assert.equal(store.planSync({ epoch: 1, seq: -1 }).resyncReason, 'CURSOR_TOO_OLD');
  store.close();
});

test('store 05: LAN and BLE snapshots assemble, match the digest and stay within message limits', async () => {
  const { store } = makeStore();
  const ops: ProjectionOp[] = [];
  for (let i = 0; i < 120; i++) {
    ops.push({
      kind: 'session.upsert',
      session: view(`ses_${i.toString(36)}`, {
        title: `会话 ${i} `.padEnd(60, 'x'),
        state: i < 2 ? 'running' : 'idle',
        turn: i,
        last_activity_at: at(i),
      }),
    });
  }
  for (let i = 0; i < 220; i++) {
    ops.push({
      kind: 'turn.ended',
      record: record((i + 1).toString(16).padStart(32, '0'), {
        turn: i,
        summary: null,
        occurred_at: at(i),
      }),
    });
  }
  store.applyOps(ops);

  for (const link of ['lan', 'ble'] as const) {
    const built = await store.buildSnapshotFor(link, `snap_${link}`, at(500));
    assert.equal(built.snapshot.sessions.length, LIMITS.snapshotSessions);
    assert.equal(built.snapshot.turns.length, LIMITS.snapshotTurns);
    assert.equal(built.snapshot.sessions.some((s) => s.session_id === 'ses_0'), true, 'active session kept');
    const maxRaw = link === 'lan' ? LIMITS.snapshotLanChunkBytes : LIMITS.snapshotBleChunkBytes;
    const maxMessage = link === 'lan' ? LIMITS.lanMessageBytes : LIMITS.bleMessageBytes;
    for (const chunk of built.chunks) assert.ok(chunk.length <= maxRaw);
    for (const payload of built.chunkPayloads) {
      const envelope = JSON.stringify({ v: 1, type: 'snapshot.chunk', payload });
      assert.ok(Buffer.byteLength(envelope) <= maxMessage, `${link} chunk fits message ceiling`);
      assert.ok(payload.data.length <= Math.ceil(maxRaw / 3) * 4);
      assert.equal(payload.data, bytesToBase64(new Uint8Array(Buffer.from(payload.data, 'base64'))));
    }
    if (link === 'ble') assert.ok(built.chunkPayloads.length > 1, 'demo snapshot is large enough to split over BLE');

    const assembler = new SnapshotAssembler();
    assembler.begin(built.begin);
    for (const chunk of built.chunkPayloads) assembler.chunk(chunk);
    const assembled = await assembler.end(built.end);
    assert.deepEqual(assembled, store.snapshotPayload());
    assert.equal(built.begin.head_seq, store.headSeq());
  }
  store.close();
});

test('store 06: policy changes are atomic and turning summaries off redacts snapshot and unsent log', () => {
  const { store, clock } = makeStore();
  store.setPolicy({ share_summary: true }); // seq 1
  store.applyOps([{ kind: 'session.upsert', session: view('ses_a') }]); // seq 2
  store.applyOps([{ kind: 'turn.ended', record: record('c'.repeat(32), { summary: '已修复登录超时' }) }]); // seq 3
  assert.equal(store.snapshotPayload().turns[0]!.summary, '已修复登录超时');

  clock.value += 1000;
  const off = store.setPolicy({ share_summary: false });
  assert.equal(off.changed, true);
  assert.equal(off.event?.seq, 4);
  assert.deepEqual(off.policy, { notify_on_aborted: false, share_summary: false });
  assert.equal(store.snapshotPayload().turns[0]!.summary, null);
  assert.equal(JSON.stringify(store.eventsAfter(0)).includes('已修复登录超时'), false);
  const events = store.eventsAfter(0);
  assert.deepEqual(events.map((e) => e.type), ['policy.updated', 'session.upsert', 'turn.ended', 'policy.updated']);
  const last = events.at(-1)!.payload as { seq: number; policy: HostPolicy };
  assert.equal(last.seq, 4);
  assert.equal(last.policy.share_summary, false);

  const noop = store.setPolicy({ share_summary: false });
  assert.equal(noop.changed, false);
  assert.equal(store.headSeq(), 4);
  const onAbort = store.setPolicy({ notify_on_aborted: true });
  assert.equal(onAbort.event?.seq, 5);
  assert.equal(store.policy().share_summary, false);
  store.close();
});

test('store 07: device ACK cursors are validated, monotonic, and never delete the event log', () => {
  const { store } = makeStore();
  const deviceId = 'dev_0123456789abcdef';
  store.upsertDevice({
    device_id: deviceId,
    name: 'Pixel 9',
    platform: 'android',
    app_version: '0.1.0',
    token_hash: 'hash',
    token_salt: 'salt',
    ble_root: 'root',
  });
  for (let i = 1; i <= 3; i++) store.applyOps([{ kind: 'session.upsert', session: view('ses_a', { turn: i }) }]);
  const devices = store.listDevices();
  assert.equal(devices.length, 1);
  assert.equal(JSON.stringify(devices).includes('hash'), false);
  assert.equal(JSON.stringify(devices).includes('root'), false);
  assert.equal(store.ackDevice(deviceId, { epoch: 1, seq: 2 }), true);
  assert.equal(store.ackDevice(deviceId, { epoch: 1, seq: 4 }), false);
  assert.equal(store.ackDevice(deviceId, { epoch: 2, seq: 2 }), false);
  assert.equal(store.ackDevice('dev_ffffffffffffffff', { epoch: 1, seq: 1 }), false);
  assert.equal(store.ackDevice(deviceId, { epoch: 1, seq: 1 }), true);
  assert.equal(store.listDevices()[0]!.last_cursor_seq, 2, 'ACK cursor never moves backwards');
  assert.equal(store.eventCount(), 3, 'ACK does not truncate the log');
  assert.equal(store.revokeDevice(deviceId), true);
  assert.equal(store.ackDevice(deviceId, { epoch: 1, seq: 3 }), false, 'revoked device ACK is ignored');
  assert.equal(store.listDevices()[0]!.revoked_at !== null, true);
  store.close();
});

test('store 08: pruning enforces 2,000 entries and 7 days; old cursors then resync', () => {
  const { store, clock } = makeStore();
  const ops: ProjectionOp[] = [];
  for (let i = 1; i <= 2005; i++) ops.push({ kind: 'session.upsert', session: view('ses_a', { turn: i }) });
  store.applyOps(ops);
  assert.equal(store.headSeq(), 2005);
  const pruned = store.prune(clock.value);
  assert.equal(pruned.deleted, 5);
  assert.equal(pruned.headSeq, 2005);
  assert.equal(pruned.minRetainedCursor, 5);
  assert.equal(store.planSync({ epoch: 1, seq: 5 }).mode, 'incremental');
  assert.equal(store.planSync({ epoch: 1, seq: 5 }).events[0]!.seq, 6);
  assert.equal(store.planSync({ epoch: 1, seq: 4 }).mode, 'resync');
  assert.equal(store.snapshotPayload().sessions[0]!.turn, 2005, 'projection is unaffected by log pruning');

  const later = store.prune(clock.value + 8 * 24 * 60 * 60 * 1000);
  assert.equal(later.deleted, 2000);
  assert.equal(store.eventCount(), 0);
  assert.equal(later.minRetainedCursor, 2005);
  assert.equal(store.planSync({ epoch: 1, seq: 100 }).mode, 'resync');
  assert.equal(store.planSync({ epoch: 1, seq: 2005 }).mode, 'incremental');
  store.close();
});

test('store 09: DSH reducer output applies in order and end records become immutable events', async () => {
  const { store } = makeStore();
  const reducer = new DshSessionReducer({ hostId: HOST });
  await reducer.onSessionCreated({ id: 'raw-dsh-1' });
  reducer.drainOps();
  await reducer.onEvent('raw-dsh-1', { type: 'turn/start', seq: 1, time: at(0), data: { turn: 1 } });
  await reducer.onEvent('raw-dsh-1', {
    type: 'assistant/message',
    seq: 2,
    time: at(2),
    data: { turn: 1, message: { content: [{ type: 'text', text: '敏感内容不应外传' }] } },
  });
  await reducer.onEvent('raw-dsh-1', { type: 'turn/end', seq: 3, time: at(5), data: { turn: 1, reason: { kind: 'blocked' } } });
  const result = store.applyOps(reducer.drainOps());
  assert.deepEqual(result.applied.map((e) => e.seq), [1, 2, 3, 4]);
  assert.deepEqual(result.applied.map((e) => e.type), [
    'session.upsert',
    'session.upsert',
    'session.upsert',
    'turn.ended',
  ]);
  assert.equal(store.snapshotPayload().sessions[0]!.state, 'waiting_input');
  assert.equal(store.snapshotPayload().turns[0]!.result, 'failed');
  assert.equal(JSON.stringify(store.snapshotPayload()).includes('敏感内容'), false);
  assert.equal(store.planSync({ epoch: 1, seq: 0 }).events.length, 4);
  store.close();
});

test('store 10: a failed op rolls the whole batch back', () => {
  const { store } = makeStore();
  const bad = view('ses_a');
  (bad as { session_id: string }).session_id = 'not a valid session id!';
  assert.throws(() =>
    store.applyOps([
      { kind: 'session.upsert', session: view('ses_b') },
      { kind: 'session.upsert', session: bad },
    ]),
  );
  assert.equal(store.headSeq(), 0);
  assert.equal(store.eventCount(), 0);
  assert.equal(store.snapshotPayload().sessions.length, 0);
  store.close();
});

test('store 11: reopen preserves projection, log, policy and monotonic seq', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agentbell-linkd-'));
  const path = join(dir, 'host.sqlite');
  try {
    let store = new LinkdStore(path, { hostId: HOST, now: () => BASE });
    store.setPolicy({ share_summary: true });
    store.applyOps([
      { kind: 'session.upsert', session: view('ses_a', { state: 'running', turn: 3 }) },
      { kind: 'turn.ended', record: record('d'.repeat(32), { turn: 2, summary: '上次结束摘要' }) },
    ]);
    const before = store.snapshotPayload();
    assert.equal(store.headSeq(), 3);
    store.close();
    store = new LinkdStore(path, { hostId: HOST, now: () => BASE });
    assert.deepEqual(store.snapshotPayload(), before);
    assert.equal(store.headSeq(), 3);
    assert.equal(store.policy().share_summary, true);
    store.applyOps([{ kind: 'session.upsert', session: view('ses_a', { state: 'idle', turn: 3 }) }]);
    assert.equal(store.headSeq(), 4);
    assert.equal(store.eventsAfter(0).length, 4);
    store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
