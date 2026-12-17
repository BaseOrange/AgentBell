import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NOTIFY_PREFS,
  createDemoData,
  endDemoTurn,
  formatDuration,
  focusSnapshot,
  layoutMode,
  notificationCopy,
  otherSessionSummary,
  pickSuggestedSession,
  shouldNotify,
} from '../src/model.ts';

test('layoutMode follows the documented width and height thresholds', () => {
  assert.equal(layoutMode(390, 844), 'compact');
  assert.equal(layoutMode(719, 560), 'compact');
  assert.equal(layoutMode(844, 319), 'compact');
  assert.equal(layoutMode(667, 375), 'short');
  assert.equal(layoutMode(719, 319), 'short');
  assert.equal(layoutMode(844, 390), 'split');
  assert.equal(layoutMode(720, 320), 'split');
  assert.equal(layoutMode(1024, 768), 'split');
});

test('default notification preference only enables completed and failed', () => {
  assert.deepEqual(DEFAULT_NOTIFY_PREFS, {
    completed: true,
    failed: true,
    cancelled: false,
    aborted: false,
    focusedOnly: true,
    backgroundStandby: false,
  });
  for (const result of ['completed', 'failed', 'cancelled', 'aborted'] as const) {
    assert.equal(
      shouldNotify({ result }, DEFAULT_NOTIFY_PREFS),
      result === 'completed' || result === 'failed',
    );
    assert.equal(shouldNotify({ result }, { ...DEFAULT_NOTIFY_PREFS, [result]: true }), true);
  }
});

test('notification copy has title, session name and duration but never the summary', () => {
  const data = createDemoData(Date.parse('2026-12-16T10:00:00.000Z'));
  const failed = data.turns.find((turn) => turn.result === 'failed');
  assert.ok(failed);
  const copy = notificationCopy(failed);
  assert.equal(copy.title, '会话已结束 · 失败');
  assert.equal(copy.body, '排查构建缓存失效\n用时 1 分 14 秒');
  assert.equal(copy.body.includes(failed.summary ?? '<<none>>'), false);
  assert.equal(copy.title.includes(failed.summary ?? '<<none>>'), false);

  const cancelled = data.turns.find((turn) => turn.result === 'cancelled');
  assert.ok(cancelled);
  assert.deepEqual(notificationCopy(cancelled), {
    title: '会话已结束 · 已取消',
    body: '整理发布说明与变更记录\n用时 38 秒',
  });
});

test('formatDuration rounds seconds and handles minutes, hours and unknown values', () => {
  assert.equal(formatDuration(null), '未知');
  assert.equal(formatDuration(Number.NaN), '未知');
  assert.equal(formatDuration(-10), '0 秒');
  assert.equal(formatDuration(59_600), '1 分 0 秒');
  assert.equal(formatDuration(74_000), '1 分 14 秒');
  assert.equal(formatDuration(3_660_000), '1 小时 1 分');
});

test('endDemoTurn emits a protocol-shaped record and moves a running session out of running', () => {
  const now = Date.parse('2026-12-16T10:00:00.000Z');
  const data = createDemoData(now);
  assert.equal(data.sessions.length, 5);
  const running = data.sessions.find((session) => session.session_id.endsWith('login'));
  assert.ok(running);
  assert.equal(running.state, 'running');
  assert.ok(running.started_at);
  const expectedDuration = now - Date.parse(running.started_at);

  const ended = endDemoTurn(data.sessions, running.session_id, 'failed', now);
  assert.ok(ended.record);
  assert.match(ended.record.event_id, /^[0-9a-f]{32}$/);
  assert.equal(ended.record.host_id, running.session_id.split(':')[0]);
  assert.equal(ended.record.session_id, running.session_id);
  assert.equal(ended.record.session_title, running.title);
  assert.equal(ended.record.turn, running.turn);
  assert.equal(ended.record.result, 'failed');
  assert.equal(ended.record.occurred_at, '2026-12-16T10:00:00.000Z');
  assert.equal(ended.record.duration_ms, expectedDuration);
  assert.equal(ended.record.summary, null);

  const next = ended.sessions.find((session) => session.session_id === running.session_id);
  assert.ok(next);
  assert.equal(next.state, 'error');
  assert.equal(next.started_at, null);
  assert.equal(next.activity, null);
  assert.equal(next.last_activity_at, '2026-12-16T10:00:00.000Z');
  assert.equal(ended.sessions.filter((session) => session.state === 'running').length, 1);
});

test('endDemoTurn refuses non-running or malformed sessions', () => {
  const now = Date.parse('2026-12-16T10:00:00.000Z');
  const data = createDemoData(now);
  const idle = data.sessions.find((session) => session.state === 'idle');
  assert.ok(idle);
  const unchanged = endDemoTurn(data.sessions, idle.session_id, 'completed', now);
  assert.equal(unchanged.record, null);
  assert.equal(unchanged.sessions, data.sessions);
  const missing = endDemoTurn(data.sessions, 'missing', 'completed', now);
  assert.equal(missing.record, null);
});

test('focus suggestion prefers running work and never auto-focuses idle sessions', () => {
  const data = createDemoData(Date.parse('2026-12-16T10:00:00.000Z'));
  const base = data.sessions[0];
  assert.ok(base);
  const running = { ...base, session_id: 'running', state: 'running' as const, last_activity_at: '2026-12-16T09:00:00.000Z' };
  const waiting = {
    ...base,
    session_id: 'waiting',
    state: 'waiting_input' as const,
    last_activity_at: '2026-12-16T09:59:00.000Z',
  };
  const idle = { ...base, session_id: 'idle', state: 'idle' as const };
  assert.equal(pickSuggestedSession([idle, waiting, running]), 'running');
  assert.equal(pickSuggestedSession([idle]), null);
  assert.deepEqual(otherSessionSummary([running, waiting, idle], 'running'), { running: 0, attention: 1 });
});

test('focus snapshot separates a running turn from an ended turn needing attention', () => {
  const data = createDemoData(Date.parse('2026-12-16T10:00:00.000Z'));
  const running = data.sessions.find((session) => session.state === 'running');
  assert.ok(running);
  assert.equal(focusSnapshot(running, data.turns).needsAttention, false);
  const failed = data.turns.find((turn) => turn.result === 'failed');
  assert.ok(failed);
  const idleSession = { ...running, session_id: failed.session_id, state: 'idle' as const };
  const snap = focusSnapshot(idleSession, [failed]);
  assert.equal(snap.status, 'ended');
  assert.equal(snap.needsAttention, true);
});
