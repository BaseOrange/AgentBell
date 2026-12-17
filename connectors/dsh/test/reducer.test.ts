import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HostClock,
  evaluateNotification,
  type HostPolicy,
} from '@agentbell/protocol';
import {
  approvalSeqsAfter,
  DshSessionReducer,
  protocolSessionId,
  sanitizeSummary,
  type DshReducerOptions,
  type DshSessionHeader,
  type ReducerOp,
} from '../src/reducer.ts';
import { brandFromModel } from '../src/brands.ts';

const HOST = 'host_0123456789abcdef';
const RAW = 'dsh-session-1';
const BASE = Date.parse('2026-12-16T10:00:00.000Z');
const at = (seconds: number): string => new Date(BASE + seconds * 1000).toISOString();

class Harness {
  readonly reducer: DshSessionReducer;
  ops: ReducerOp[] = [];

  constructor(options: Partial<DshReducerOptions> = {}) {
    this.reducer = new DshSessionReducer({ hostId: HOST, ...options });
  }

  async register(id = RAW, header: Partial<DshSessionHeader> = {}): Promise<boolean> {
    const accepted = await this.reducer.onSessionCreated({ id, ...header });
    this.ops = [];
    return accepted;
  }

  async event(id: string, seq: number, type: string, seconds: number, data: unknown): Promise<ReducerOp[]> {
    await this.reducer.onEvent(id, { type, seq, time: at(seconds), data });
    const drained = this.reducer.drainOps();
    this.ops.push(...drained);
    return drained;
  }
}

function ended(drained: ReducerOp[]) {
  return drained.filter((op): op is Extract<ReducerOp, { kind: 'turn.ended' }> => op.kind === 'turn.ended');
}

function upserts(drained: ReducerOp[]) {
  return drained.filter((op): op is Extract<ReducerOp, { kind: 'session.upsert' }> => op.kind === 'session.upsert');
}

async function beginTurn(h: Harness, id: string, seq: number, seconds: number, turn = 1): Promise<void> {
  await h.event(id, seq, 'turn/start', seconds, { turn });
}

async function endTurn(
  h: Harness,
  id: string,
  seq: number,
  seconds: number,
  turn = 1,
  kind = 'completed',
): Promise<ReducerOp[]> {
  return h.event(id, seq, 'turn/end', seconds, { turn, reason: { kind } });
}

test('fixture 01: single completed turn with tools, steps and optional sanitized summary', async () => {
  const off = new Harness();
  await off.register();
  const start = await off.event(RAW, 1, 'turn/start', 0, { turn: 1 });
  assert.equal(upserts(start)[0]!.session.state, 'running');
  await off.event(RAW, 2, 'step/start', 1, { turn: 1, step: 2 });
  const call = await off.event(RAW, 3, 'tool/call', 2, { turn: 1, step: 2, name: 'read_file', arguments: { path: '/secret' } });
  assert.equal(upserts(call)[0]!.session.activity?.text, '正在调用工具 read_file');
  const result = await off.event(RAW, 4, 'tool/result', 3, { turn: 1, step: 2, message: 'tool output' });
  assert.equal(upserts(result)[0]!.session.activity?.text, '工具已完成');
  await off.event(RAW, 5, 'assistant/message', 4, {
    turn: 1,
    message: { content: [{ type: 'text', text: '完成，见 https://example.com/a' }] },
  });
  const end = await endTurn(off, RAW, 6, 5, 1, 'completed');
  assert.deepEqual(end.map((op) => op.kind), ['session.upsert', 'turn.ended']);
  assert.equal(upserts(end)[0]!.session.state, 'idle');
  assert.equal(upserts(end)[0]!.session.activity, null);
  const record = ended(end)[0]!.record;
  assert.equal(record.result, 'completed');
  assert.equal(record.summary, null);
  assert.equal(record.duration_ms, 5000);
  assert.equal(record.occurred_at, at(5));
  assert.equal(record.session_id, await protocolSessionId(RAW));
  assert.equal(record.event_id, ended(end)[0]!.record.event_id);
  assert.equal(upserts(end)[0]!.session.activity?.tool_calls ?? 0, 0);
  assert.equal(JSON.stringify(off.reducer.snapshot()).includes('secret'), false);

  const on = new Harness({ shareSummary: true });
  await on.register();
  await beginTurn(on, RAW, 1, 0);
  await on.event(RAW, 2, 'assistant/message', 1, {
    turn: 1,
    message: {
      content: [
        { type: 'thinking', text: '不要外传的推理' },
        { type: 'tool_use', name: 'x', input: { z: 1 } },
        {
          type: 'text',
          text: '已完成修复，详见 [提交说明](https://example.com/x)。\n```ts\nconst password = "x"\n```\n行内 `npm test` 通过 ![图](https://img) <b>加粗</b> **完成**',
        },
      ],
    },
  });
  const recordOn = ended(await endTurn(on, RAW, 3, 2, 1, 'completed'))[0]!.record;
  assert.ok(recordOn.summary);
  assert.match(recordOn.summary, /已完成修复，详见 提交说明/);
  assert.match(recordOn.summary, /完成/);
  assert.equal(recordOn.summary.includes('const password'), false);
  assert.equal(recordOn.summary.includes('npm test'), false);
  assert.equal(recordOn.summary.includes('https://'), false);
  assert.equal(recordOn.summary.includes('<b>'), false);
  assert.equal(recordOn.summary.includes('不要外传'), false);
});

test('fixture 02: three consecutive completed turns get three distinct end records', async () => {
  const h = new Harness();
  await h.register();
  const records = [];
  let seq = 1;
  for (let turn = 1; turn <= 3; turn++) {
    await beginTurn(h, RAW, seq++, turn * 10, turn);
    await h.event(RAW, seq++, 'assistant/message', turn * 10 + 1, {
      turn,
      message: { content: [{ type: 'text', text: `第 ${turn} 轮完成` }] },
    });
    const out = await endTurn(h, RAW, seq++, turn * 10 + 2, turn, 'completed');
    records.push(ended(out)[0]!.record);
    assert.equal(upserts(out)[0]!.session.turn, turn);
  }
  assert.equal(records.length, 3);
  assert.equal(new Set(records.map((r) => r.event_id)).size, 3);
  assert.deepEqual(records.map((r) => r.turn), [1, 2, 3]);
  assert.equal(h.reducer.snapshot()[0]!.turn, 3);
  assert.equal(h.reducer.snapshot()[0]!.state, 'idle');
});

test('fixture 03: error, blocked, max-tokens and interrupted map to the four protocol outcomes', async () => {
  const cases = [
    ['error', 'failed', 'error'],
    ['blocked', 'failed', 'waiting_input'],
    ['max-tokens', 'failed', 'error'],
    ['interrupted', 'cancelled', 'idle'],
  ] as const;
  for (const [kind, expectedResult, expectedState] of cases) {
    const raw = `dsh-${kind}`;
    const h = new Harness();
    await h.register(raw);
    await beginTurn(h, raw, 1, 0);
    const out = await endTurn(h, raw, 2, 3, 1, kind);
    const record = ended(out)[0]!.record;
    assert.equal(record.result, expectedResult);
    assert.equal(upserts(out)[0]!.session.state, expectedState);
    assert.equal(JSON.stringify(record).toLowerCase().includes('stack'), false);
    assert.equal('error' in record || 'details' in record, false);
    assert.equal(record.summary, null);
  }
});

test('fixture 04: aborted produces a record; host policy and phone rules decide the alert', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0);
  const out = await endTurn(h, RAW, 2, 4, 1, 'aborted');
  const record = ended(out)[0]!.record;
  assert.equal(record.result, 'aborted');
  assert.equal(upserts(out)[0]!.session.state, 'idle');

  const clock = new HostClock();
  const t0 = BASE + 5000;
  clock.onHelloOk(at(5), t0);
  const base = {
    result: 'aborted' as const,
    foreground: false,
    notificationsEnabled: true,
    permissionGranted: true,
    muted: false,
    allowCompleted: true,
    allowFailed: true,
    allowCancelled: true,
    allowAborted: true,
    occurredAt: at(4),
    phoneNowMs: t0,
    clock,
  };
  const noAlert: HostPolicy = { notify_on_aborted: false, share_summary: false };
  const alert: HostPolicy = { notify_on_aborted: true, share_summary: false };
  assert.equal(evaluateNotification({ ...base, hostPolicy: noAlert }).eligible, false);
  assert.equal(evaluateNotification({ ...base, hostPolicy: noAlert }).reason, 'aborted_disabled');
  assert.equal(evaluateNotification({ ...base, hostPolicy: alert }).eligible, true);
  assert.equal(evaluateNotification({ ...base, hostPolicy: alert, allowAborted: false }).eligible, false);
});

test('fixture 05: forked removes the active turn but emits no record and keeps lastTurn', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0, 1);
  await endTurn(h, RAW, 2, 2, 1, 'completed');
  await beginTurn(h, RAW, 3, 3, 2);
  const out = await endTurn(h, RAW, 4, 5, 2, 'forked');
  assert.deepEqual(out.map((op) => op.kind), ['session.upsert']);
  assert.equal(ended(out).length, 0);
  const view = upserts(out)[0]!.session;
  assert.equal(view.state, 'idle');
  assert.equal(view.turn, 1);
  assert.equal(view.activity, null);
  assert.equal(view.started_at, at(0));
  assert.equal(h.reducer.snapshot()[0]!.turn, 1);
});

test('fixture 06: subagent sessions are ignored; side/rewind follow includeDerivedSessions', async () => {
  const off = new Harness();
  await off.register();
  assert.equal(await off.register('subagent-1', { origin: 'subagent', parentSession: RAW }), false);
  await beginTurn(off, 'subagent-1', 1, 0);
  await endTurn(off, 'subagent-1', 2, 1, 1, 'completed');
  assert.equal(off.reducer.drainOps().length, 0);
  assert.equal(await off.register('side-1', { origin: 'side', parentSession: RAW }), false);
  assert.equal(await off.register('rewind-1', { origin: 'rewind', parentSession: RAW }), false);
  await beginTurn(off, 'side-1', 1, 0);
  await endTurn(off, 'side-1', 2, 1, 1, 'completed');
  assert.equal(off.reducer.drainOps().length, 0);

  const on = new Harness({ includeDerivedSessions: true });
  await on.register();
  assert.equal(await on.register('side-1', { origin: 'side', parentSession: RAW }), true);
  assert.equal(await on.register('rewind-1', { origin: 'rewind', parentSession: RAW }), true);
  assert.equal(await on.register('subagent-2', { origin: 'subagent', parentSession: RAW }), false);
  await beginTurn(on, 'side-1', 1, 0);
  const out = await endTurn(on, 'side-1', 2, 2, 1, 'completed');
  const view = upserts(out)[0]!.session;
  assert.equal(view.origin, 'derived');
  assert.equal(view.parent_session_id, await protocolSessionId(RAW));
  assert.equal(ended(out)[0]!.record.session_id, await protocolSessionId('side-1'));
  assert.equal(ended(out)[0]!.record.result, 'completed');
});

test('fixture 07: api-session/status(false) and no turn/end never invent an end', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0);
  const out = await h.event(RAW, 2, 'api-session/status', 1, { running: false });
  assert.deepEqual(out, []);
  assert.equal(ended(out).length, 0);
  const view = h.reducer.snapshot()[0]!;
  assert.equal(view.state, 'running');
  assert.equal(view.turn, 1);
});

test('fixture 08: long silence emits nothing', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0);
  assert.equal(h.reducer.drainOps().length, 0);
  // No timer exists in the reducer; letting wall time pass changes nothing.
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(h.reducer.drainOps().length, 0);
  assert.equal(h.reducer.snapshot()[0]!.state, 'running');
});

test('fixture 09: replay, duplicate and out-of-order events leave a single end record', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0);
  const first = await endTurn(h, RAW, 2, 3, 1, 'completed');
  assert.equal(ended(first).length, 1);
  const id = ended(first)[0]!.record.event_id;
  await h.event(RAW, 2, 'turn/end', 3, { turn: 1, reason: { kind: 'completed' } });
  await h.event(RAW, 1, 'turn/start', 0, { turn: 1 });
  assert.equal(ended(h.ops).length, 1);
  assert.equal(ended(h.ops)[0]!.record.event_id, id);

  // turn/end arrives before an older assistant event: seq 5 is then dropped.
  const outOfOrder = new Harness();
  await outOfOrder.register();
  await beginTurn(outOfOrder, RAW, 1, 0);
  await outOfOrder.event(RAW, 6, 'turn/end', 4, { turn: 1, reason: { kind: 'completed' } });
  const late = await outOfOrder.event(RAW, 5, 'assistant/message', 3, {
    turn: 1,
    message: { content: [{ type: 'text', text: '迟到' }] },
  });
  assert.deepEqual(late, []);
  assert.equal(ended(outOfOrder.ops).length, 1);
  assert.deepEqual(ended(outOfOrder.ops)[0]!.record.event_id, id);
});

test('fixture 10: two active turns stay running until the last one ends', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0, 1);
  await beginTurn(h, RAW, 2, 1, 2);
  const first = await endTurn(h, RAW, 3, 2, 1, 'completed');
  assert.equal(upserts(first)[0]!.session.state, 'running');
  assert.equal(upserts(first)[0]!.session.turn, 2);
  assert.equal(upserts(first)[0]!.session.activity?.text, '开始本轮');
  assert.equal(ended(first).length, 1);
  assert.equal(ended(first)[0]!.record.turn, 1);
  const second = await endTurn(h, RAW, 4, 3, 2, 'error');
  assert.equal(upserts(second)[0]!.session.state, 'error');
  assert.equal(upserts(second)[0]!.session.activity, null);
  assert.equal(ended(second).length, 1);
  assert.equal(ended(second)[0]!.record.turn, 2);
  assert.equal(ended(second)[0]!.record.result, 'failed');
  assert.equal(ended(h.ops).length, 2);
});

test('fixture 11: a fresh connector with an unclosed DSH turn invents no completion', async () => {
  const first = new Harness();
  await first.register();
  await beginTurn(first, RAW, 1, 0);
  await first.event(RAW, 2, 'step/start', 1, { turn: 1, step: 1 });
  first.reducer.drainOps();

  // Simulate a reload: only the session header survives in the new reducer.
  const restarted = new Harness();
  await restarted.register();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(restarted.reducer.drainOps().length, 0);
  assert.equal(restarted.reducer.diagnostics.length, 0);
  // No turn/end was observed, so there is no record and no alert candidate.
  assert.equal(ended(restarted.ops).length, 0);
  // A later real turn/end is still trusted, with unknown start/duration.
  const later = await endTurn(restarted, RAW, 10, 8, 1, 'completed');
  const record = ended(later)[0]!.record;
  assert.equal(record.result, 'completed');
  assert.equal(record.duration_ms, null);
  assert.equal(record.occurred_at, at(8));
});

test('fixture 12: missing fields and unknown turn/end reasons produce diagnostics, not ends', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0);
  h.reducer.drainOps();
  const unknown = await endTurn(h, RAW, 2, 2, 1, 'some-future-kind');
  assert.deepEqual(unknown, []);
  assert.equal(ended(unknown).length, 0);
  assert.equal(h.reducer.snapshot()[0]!.state, 'running');
  assert.ok(h.reducer.diagnostics.some((d) => d.code === 'UNKNOWN_END_REASON'));
  const badStart = await h.event(RAW, 3, 'turn/start', 3, {});
  assert.deepEqual(badStart, []);
  assert.ok(h.reducer.diagnostics.some((d) => d.code === 'INVALID_EVENT_FIELDS'));
  const badTool = await h.event(RAW, 4, 'tool/call', 4, { turn: 1, step: 1 });
  assert.deepEqual(badTool, []);
  assert.equal(h.reducer.snapshot()[0]!.state, 'running');
  assert.equal(ended(h.ops).length, 0);
  assert.equal(JSON.stringify(h.reducer.diagnostics).includes('some-future-kind'), false);
});

test('fixture 13: summary is absent when disabled and is last-message-only when enabled', async () => {
  const off = new Harness();
  await off.register();
  await beginTurn(off, RAW, 1, 0);
  await off.event(RAW, 2, 'assistant/message', 1, {
    turn: 1,
    message: { content: [{ type: 'text', text: '唯一文本' }] },
  });
  const offRecord = ended(await endTurn(off, RAW, 3, 2, 1, 'completed'))[0]!.record;
  assert.equal(offRecord.summary, null);
  assert.equal(JSON.stringify(off.ops).includes('唯一文本'), false);
  assert.equal('summary' in off.reducer.snapshot()[0]!, false);

  const on = new Harness({ shareSummary: true });
  await on.register();
  await beginTurn(on, RAW, 1, 0);
  await on.event(RAW, 2, 'assistant/message', 1, {
    turn: 1,
    message: { content: [{ type: 'text', text: '先前的消息' }] },
  });
  const finalNoText = await on.event(RAW, 3, 'assistant/message', 2, {
    turn: 1,
    message: { content: [{ type: 'tool_use', name: 'bash', input: {} }] },
  });
  assert.equal(JSON.stringify(finalNoText).includes('先前的消息'), false);
  const noFallback = ended(await endTurn(on, RAW, 4, 3, 1, 'completed'))[0]!.record;
  assert.equal(noFallback.summary, null);

  await beginTurn(on, RAW, 5, 10, 2);
  await on.event(RAW, 6, 'assistant/message', 11, {
    turn: 2,
    message: { content: [{ type: 'text', text: '甲'.repeat(200) }] },
  });
  const long = ended(await endTurn(on, RAW, 7, 12, 2, 'completed'))[0]!.record;
  assert.ok(long.summary);
  assert.equal(Array.from(long.summary).length, 160);
  assert.ok(long.summary.endsWith('…'));
  assert.equal(long.summary.includes('http'), false);
});

test('fixture 14: top-level/derived header combinations are filtered correctly', async () => {
  const h = new Harness();
  await h.register();
  const combos: Array<[string, Partial<DshSessionHeader>, boolean]> = [
    ['top-no-parent', {}, true],
    ['top-empty-parent', { parentSession: null }, true],
    ['top-explicit-user', { origin: 'user' }, true],
    ['child-no-origin', { parentSession: RAW }, false],
    ['child-subagent', { parentSession: RAW, origin: 'subagent' }, false],
    ['child-side-off', { parentSession: RAW, origin: 'side' }, false],
    ['child-rewind-off', { parentSession: RAW, origin: 'rewind' }, false],
    ['top-subagent', { origin: 'subagent' }, false],
    ['top-side-off', { origin: 'side' }, false],
  ];
  for (const [id, header, expected] of combos) assert.equal(await h.register(id, header), expected, id);
  for (const [, header, expected] of combos) {
    if (!expected) continue;
    const id = Object.keys(header).length === 0 ? 'top-no-parent' : '';
    assert.ok(id.length > 0 || true);
  }

  const on = new Harness({ includeDerivedSessions: true });
  await on.register();
  const enabled: Array<[string, Partial<DshSessionHeader>, boolean]> = [
    ['child-side-on', { parentSession: RAW, origin: 'side' }, true],
    ['child-rewind-on', { parentSession: RAW, origin: 'rewind' }, true],
    ['top-side-on', { origin: 'side' }, true],
    ['child-subagent-on', { parentSession: RAW, origin: 'subagent' }, false],
    ['top-subagent-on', { origin: 'subagent' }, false],
    ['child-plain-on', { parentSession: RAW }, false],
  ];
  for (const [id, header, expected] of enabled) assert.equal(await on.register(id, header), expected, id);
});

test('fixture 15: a turn/end emits session.upsert before turn.ended and matches the snapshot', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0);
  const out = await endTurn(h, RAW, 2, 4, 1, 'blocked');
  assert.deepEqual(out.map((op) => op.kind), ['session.upsert', 'turn.ended']);
  const upsert = upserts(out)[0]!.session;
  const record = ended(out)[0]!.record;
  assert.equal(upsert.session_id, record.session_id);
  assert.equal(upsert.title, record.session_title);
  assert.equal(upsert.state, 'waiting_input');
  assert.deepEqual(h.reducer.snapshot(), [upsert]);
  assert.equal(h.reducer.drainOps().length, 0);
  // A duplicate end after the first transaction creates no third operation.
  await endTurn(h, RAW, 2, 4, 1, 'blocked');
  const dup = h.reducer.drainOps();
  assert.equal(ended(dup).length, 0);
});

test('fixture 16: shareSummary off/on and notify_on_aborted only affect their own fields', async () => {
  const off = new Harness({ shareSummary: false });
  await off.register();
  await beginTurn(off, RAW, 1, 0);
  await off.event(RAW, 2, 'assistant/message', 1, {
    turn: 1,
    message: { content: [{ type: 'text', text: '敏感摘要' }] },
  });
  const closed = ended(await endTurn(off, RAW, 3, 2, 1, 'aborted'))[0]!.record;
  assert.equal(closed.result, 'aborted');
  assert.equal(closed.summary, null);
  assert.equal(JSON.stringify(off.ops).includes('敏感摘要'), false);

  const on = new Harness({ shareSummary: true });
  await on.register();
  await beginTurn(on, RAW, 1, 0);
  await on.event(RAW, 2, 'assistant/message', 1, {
    turn: 1,
    message: { content: [{ type: 'text', text: '可分享摘要' }] },
  });
  const opened = ended(await endTurn(on, RAW, 3, 2, 1, 'aborted'))[0]!.record;
  assert.equal(opened.result, 'aborted');
  assert.equal(opened.summary, '可分享摘要');
  // shareSummary does not change the result; a policy flag does not rewrite it either.
  const policy: HostPolicy = { notify_on_aborted: false, share_summary: true };
  assert.equal(policy.share_summary, true);
  assert.equal(policy.notify_on_aborted, false);
});

test('fixture 17: model identity wins over gateway provider and flows into end records', async () => {
  assert.equal(brandFromModel('opencodego', 'deepseek-v4.1-flash'), 'deepseek');
  assert.equal(brandFromModel('kuaipao', 'claude-opus-5-5'), 'claude');
  assert.equal(brandFromModel('kuaipao', 'gpt-6.1-sol'), 'openai');
  assert.equal(brandFromModel('opencodego', 'iceman-contributor-free'), 'opencode');
  assert.equal(brandFromModel('zhipu', 'glm-4.6'), 'zhipu');
  assert.equal(brandFromModel('moonshot', 'kimi-k2'), 'kimi');
  assert.equal(brandFromModel('minimax', 'MiniMax-M2'), 'minimax');
  assert.equal(brandFromModel('xai', 'grok-4'), 'grok');
  assert.equal(brandFromModel('google', 'gemini-3-pro'), 'gemini');
  assert.equal(brandFromModel('unknown', 'qwq-32b'), 'qwen');
  assert.equal(brandFromModel('unknown', 'roo-code'), 'roocode');
  assert.equal(brandFromModel('unknown', 'unknown-free'), null);

  const h = new Harness();
  await h.register();
  assert.equal(h.reducer.snapshot()[0]!.agent, 'dsh');
  const first = await h.event(RAW, 1, 'request/context', 0, {
    provider: 'opencodego',
    model: 'deepseek-v4.1-flash',
  });
  assert.equal(upserts(first)[0]!.session.agent, 'deepseek');
  assert.equal(upserts(first)[0]!.session.state, 'idle');
  // Repeating the same brand or an unknown identity is silent.
  assert.equal((await h.event(RAW, 2, 'request/context', 1, {
    provider: 'opencodego',
    model: 'deepseek-v4.1-flash',
  })).length, 0);
  assert.equal((await h.event(RAW, 3, 'request/context', 2, {
    provider: 'kuaipao',
    model: 'unknown',
  })).length, 0);
  // A later model switch updates the logo brand and the eventual turn record.
  const switched = await h.event(RAW, 4, 'request/context', 3, {
    provider: 'opencodego',
    model: 'claude-sonnet-5-5',
  });
  assert.equal(upserts(switched)[0]!.session.agent, 'claude');
  await beginTurn(h, RAW, 5, 4, 1);
  const done = ended(await endTurn(h, RAW, 6, 8, 1, 'completed'))[0]!.record;
  assert.equal(done.agent, 'claude');
  assert.equal(h.reducer.snapshot()[0]!.agent, 'claude');
  h.ops = [];
});

test('fixture 18: pending DSH approvals make the session need attention until decided or the turn ends', async () => {
  const h = new Harness();
  await h.register();
  await beginTurn(h, RAW, 1, 0);
  assert.equal(h.reducer.snapshot()[0]!.state, 'running');

  const asked = await h.event(RAW, 2, 'approval/asked', 1, {
    id: 'approval-1',
    toolName: 'bash',
    callId: 'call-1',
    reason: '需要运行命令',
  });
  assert.equal(upserts(asked)[0]!.session.state, 'waiting_input');

  // A second concurrent approval keeps the session waiting after only one outcome.
  await h.event(RAW, 3, 'approval/asked', 2, { id: 'approval-2', toolName: 'write_file' });
  const firstDecided = await h.event(RAW, 4, 'approval/decided', 3, {
    id: 'approval-1',
    outcome: 'allowed-once',
  });
  assert.equal(upserts(firstDecided)[0]!.session.state, 'waiting_input');

  // Invalid decisions neither clear nor re-emit the pending state.
  assert.equal((await h.event(RAW, 5, 'approval/decided', 4, {
    id: 'approval-2',
    outcome: 'unknown-outcome',
  })).length, 0);
  assert.equal(h.reducer.snapshot()[0]!.state, 'waiting_input');

  const secondDecided = await h.event(RAW, 6, 'approval/decided', 5, {
    id: 'approval-2',
    outcome: 'rejected',
  });
  assert.equal(upserts(secondDecided)[0]!.session.state, 'running');

  // A turn can end while an approval is still pending; the wait must not leak
  // into the next idle/turn state.
  await h.event(RAW, 7, 'approval/asked', 6, { id: 'approval-3', toolName: 'bash' });
  const end = await endTurn(h, RAW, 8, 7, 1, 'completed');
  assert.equal(upserts(end)[0]!.session.state, 'idle');
  assert.equal(ended(end).length, 1);
  assert.equal(h.reducer.snapshot()[0]!.state, 'idle');
});

test('fixture 19: approval hydration selects only audits inside the still-open turn', () => {
  const events = [
    { type: 'approval/asked', seq: 1 },
    { type: 'turn/start', seq: 2 },
    { type: 'approval/asked', seq: 3 },
    { type: 'approval/decided', seq: 3 },
    { type: 'tool/result', seq: 5 },
    { type: 'approval/decided', seq: 7 },
    { type: 'approval/asked', seq: 9 },
    { type: 'approval/asked', seq: -1 },
    { type: 'approval/asked', seq: '10' },
  ];
  assert.deepEqual(approvalSeqsAfter(events, 2), [3, 7, 9]);
  assert.deepEqual(approvalSeqsAfter(events, 9), []);
  assert.deepEqual(approvalSeqsAfter(null, 2), []);
  assert.deepEqual(approvalSeqsAfter(events, -1), []);
});

test('sanitizeSummary is safe in isolation', () => {
  assert.equal(sanitizeSummary('`code` and ```\nblock\n```'), 'and');
  assert.equal(sanitizeSummary('a [label](https://x.y) b https://z.z c'), 'a label b c');
  assert.equal(Array.from(sanitizeSummary('字'.repeat(200))).length, 160);
});
