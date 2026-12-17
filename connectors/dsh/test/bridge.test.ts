import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectionOp } from '@agentbell/linkd';
import { DshBridge } from '../src/bridge.ts';
import {
  latestEventSeqOfType,
  lastUnclosedTurnStartSeq,
  normalizeSessionEvent,
  normalizeSessionHeader,
} from '../src/plugin.ts';

const HOST_ID = 'host_0123456789abcdef';
const TIME = '2026-02-20T08:00:00.000Z';

function event(type: string, seq: number, data: unknown): {
  type: string;
  seq: number;
  time: string;
  data: unknown;
} {
  return { type, seq, time: TIME, data };
}

async function makeBridge(options: { shareSummary?: boolean; submit?: (ops: ProjectionOp[]) => Promise<void> } = {}) {
  const submitted: ProjectionOp[] = [];
  const diagnostics: unknown[] = [];
  const bridge = new DshBridge({
    hostId: HOST_ID,
    shareSummary: options.shareSummary ?? false,
    retryBaseMs: 5,
    retryMaxMs: 20,
    submit:
      options.submit ??
      (async (ops) => {
        submitted.push(...ops);
      }),
    onDiagnostic: (diagnostic) => diagnostics.push(diagnostic),
  });
  return { bridge, submitted, diagnostics };
}

test('bridge emits ordered session upserts and turn record with summary off', async () => {
  const { bridge, submitted } = await makeBridge();
  await bridge.onSessionCreated({ id: 'raw-1', title: '修复登录接口', createdAt: TIME });
  await bridge.onEvent('raw-1', event('turn/start', 1, { turn: 1 }));
  await bridge.onEvent('raw-1', event('assistant/message', 2, {
    turn: 1,
    message: { role: 'assistant', content: [{ type: 'text', text: 'All done' }] },
  }));
  await bridge.onEvent('raw-1', event('turn/end', 3, { turn: 1, reason: { kind: 'completed' } }));
  await bridge.flush();

  assert.deepEqual(submitted.map((op) => op.kind), [
    'session.upsert',
    'session.upsert',
    'session.upsert',
    'turn.ended',
  ]);
  const ended = submitted.at(-1);
  assert.equal(ended?.kind, 'turn.ended');
  if (ended?.kind === 'turn.ended') {
    assert.equal(ended.record.result, 'completed');
    assert.equal(ended.record.summary, null);
    assert.equal(ended.record.duration_ms, 0);
    assert.match(ended.record.event_id, /^[0-9a-f]{32}$/);
  }
  bridge.close();
});

test('bridge includes summary only when shareSummary is enabled', async () => {
  const { bridge, submitted } = await makeBridge({ shareSummary: true });
  await bridge.onSessionCreated({ id: 'raw-2', createdAt: TIME });
  await bridge.onEvent('raw-2', event('turn/start', 1, { turn: 1 }));
  await bridge.onEvent('raw-2', event('assistant/message', 2, {
    turn: 1,
    message: { role: 'assistant', content: [{ type: 'text', text: '修复已完成，可以合并。' }] },
  }));
  await bridge.onEvent('raw-2', event('turn/end', 3, { turn: 1, reason: { kind: 'completed' } }));
  await bridge.flush();
  const ended = submitted.at(-1);
  assert.equal(ended?.kind, 'turn.ended');
  if (ended?.kind === 'turn.ended') assert.equal(ended.record.summary, '修复已完成，可以合并。');
  bridge.close();
});

test('bridge retries a failed batch without losing operations', async () => {
  let attempts = 0;
  const accepted: ProjectionOp[] = [];
  const { bridge } = await makeBridge({
    submit: async (ops) => {
      attempts += 1;
      if (attempts === 1) throw new Error('linkd restarting');
      accepted.push(...ops);
    },
  });
  await bridge.onSessionCreated({ id: 'raw-3', createdAt: TIME });
  await bridge.onEvent('raw-3', event('turn/start', 1, { turn: 1 }));
  await bridge.flush();
  assert.ok(attempts >= 2);
  assert.equal(accepted.length, 1);
  assert.equal(accepted[0].kind, 'session.upsert');
  bridge.close();
});

test('bridge isolates malformed events and unknown sessions', async () => {
  const { bridge, submitted, diagnostics } = await makeBridge();
  await bridge.onSessionCreated({ id: 'raw-4', createdAt: TIME });
  await bridge.onEvent('missing-session', event('turn/start', 1, { turn: 1 }));
  await bridge.onEvent('raw-4', { type: 'turn/start', seq: 2, time: TIME, data: 'bad' });
  await bridge.onEvent('raw-4', event('turn/end', 3, { turn: 1, reason: { kind: 'mystery' } }));
  await bridge.flush();
  assert.equal(submitted.filter((op) => op.kind === 'turn.ended').length, 0);
  assert.ok(diagnostics.length >= 3);
  bridge.close();
});

test('bridge maps session removal and dropped session events are safe', async () => {
  const { bridge, submitted } = await makeBridge();
  await bridge.onSessionCreated({ id: 'raw-5', createdAt: TIME });
  await bridge.onSessionRemoved('raw-5');
  await bridge.onEvent('raw-5', event('turn/start', 1, { turn: 1 }));
  await bridge.flush();
  const removed = submitted.find((op) => op.kind === 'session.removed');
  assert.ok(removed);
  assert.equal(submitted.filter((op) => op.kind === 'turn.ended').length, 0);
  bridge.close();
});

test('normalizes live DSH epoch-ms timestamps into reducer ISO strings', () => {
  const header = normalizeSessionHeader({
    header: {
      id: 'session-1',
      parentSession: null,
      origin: 'user',
      createdAt: Date.parse(TIME),
      title: '标题',
    },
  });
  assert.equal(header?.createdAt, TIME);
  assert.equal(header?.parentSession, null);
  assert.equal(header?.origin, 'user');
  const normalizedEvent = normalizeSessionEvent({
    type: 'turn/end',
    seq: 9,
    time: Date.parse(TIME),
    data: { turn: 1, reason: { kind: 'completed' } },
  });
  assert.equal(normalizedEvent?.time, TIME);
  assert.equal(normalizedEvent?.seq, 9);
  assert.equal(normalizeSessionEvent({ type: 'turn/end', seq: 1, time: 'not-a-date' }), null);
  assert.equal(normalizeSessionHeader({ id: '' }), null);
});

test('plugin hydration finds only the latest unclosed turn start', () => {
  assert.equal(lastUnclosedTurnStartSeq([]), null);
  assert.equal(lastUnclosedTurnStartSeq([
    { type: 'turn/start', seq: 1 },
    { type: 'turn/end', seq: 2 },
  ]), null);
  assert.equal(lastUnclosedTurnStartSeq([
    { type: 'turn/start', seq: 1 },
    { type: 'turn/end', seq: 2 },
    { type: 'turn/start', seq: 5 },
    { type: 'assistant/message', seq: 6 },
  ]), 5);
  assert.equal(lastUnclosedTurnStartSeq([
    { type: 'turn/end', seq: 3 },
  ]), null);
});

test('plugin hydration locates the newest model-context event', () => {
  const events = [
    { type: 'request/context', seq: 2 },
    { type: 'turn/end', seq: 9 },
    { type: 'request/context', seq: 7 },
  ];
  assert.equal(latestEventSeqOfType(events, 'request/context'), 7);
  assert.equal(latestEventSeqOfType(events, 'missing/type'), null);
  assert.equal(latestEventSeqOfType([{ type: 'request/context', seq: -1 }], 'request/context'), null);
  assert.equal(latestEventSeqOfType([{ type: 'request/context', seq: '3' }], 'request/context'), null);
  assert.equal(latestEventSeqOfType([], 'request/context'), null);
});
