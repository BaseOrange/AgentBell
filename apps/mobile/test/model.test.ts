import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { agentInitial, agentLabel, BRAND_DEFS, BRAND_KEYS, brandFor } from '../src/brands.ts';
import {
  boardCounts,
  boardSessions,
  createDemoData,
  DEFAULT_NOTIFY_PREFS,
  latestTurnForSession,
  layoutMode,
  notificationCopy,
  sessionStatus,
} from '../src/model.ts';
import type { SessionView, TurnRecord } from '@agentbell/protocol';

const NOW = Date.parse('2026-12-17T10:00:00.000Z');

function iso(minute: number): string {
  return new Date(NOW - minute * 60_000).toISOString();
}

function session(id: string, state: SessionView['state'], minute = 0): SessionView {
  return {
    session_id: `host_demo:${id}`,
    title: id,
    agent: 'dsh',
    origin: 'user',
    state,
    turn: 1,
    started_at: state === 'running' ? iso(minute) : null,
    last_activity_at: iso(minute),
    activity: null,
    parent_session_id: null,
  };
}

function turn(
  sessionId: string,
  result: TurnRecord['result'],
  minute = 1,
  turnNumber = 1,
): TurnRecord {
  return {
    event_id: `evt_${sessionId}_${minute}_${turnNumber}`,
    host_id: 'host_demo',
    session_id: `host_demo:${sessionId}`,
    session_title: sessionId,
    agent: 'dsh',
    turn: turnNumber,
    result,
    occurred_at: iso(minute),
    duration_ms: 1000,
    summary: null,
  };
}

test('layoutMode follows the documented width and height thresholds', () => {
  assert.equal(layoutMode(390, 844), 'compact');
  assert.equal(layoutMode(719, 560), 'compact');
  assert.equal(layoutMode(667, 375), 'short');
  assert.equal(layoutMode(844, 390), 'split');
  assert.equal(layoutMode(720, 320), 'split');
  assert.equal(layoutMode(1024, 768), 'split');
});

test('default prefs notify for completed and human-attention outcomes', () => {
  assert.deepEqual(DEFAULT_NOTIFY_PREFS, {
    completed: true,
    attention: true,
    backgroundStandby: false,
    keepScreenOn: true,
  });
});

test('notification copy has only the two outcomes and the session title', () => {
  assert.deepEqual(notificationCopy({ result: 'completed', session_title: '修复登录接口超时问题' }), {
    title: '已完成',
    body: '修复登录接口超时问题',
  });
  for (const result of ['failed', 'cancelled', 'aborted'] as const) {
    assert.deepEqual(notificationCopy({ result, session_title: '整理发布说明' }), {
      title: '需要人工介入',
      body: '整理发布说明',
    });
  }
});

test('sessionStatus collapses every session into exactly three states', () => {
  assert.equal(sessionStatus(session('running', 'running'), []), 'running');
  assert.equal(sessionStatus(session('blocked', 'waiting_input'), []), 'attention');
  assert.equal(sessionStatus(session('error', 'error'), []), 'attention');
  assert.equal(sessionStatus(session('done', 'idle'), []), 'completed');
  assert.equal(
    sessionStatus(session('done', 'idle'), [turn('done', 'completed')]),
    'completed',
  );
  assert.equal(
    sessionStatus(session('failed', 'idle'), [turn('failed', 'failed')]),
    'attention',
  );
  assert.equal(
    sessionStatus(session('aborted', 'idle'), [turn('aborted', 'aborted')]),
    'attention',
  );
});

test('latestTurnForSession picks the newest record for that session only', () => {
  const turns = [
    turn('done', 'completed', 50, 1),
    turn('done', 'failed', 10, 2),
    turn('other', 'completed', 1, 1),
  ];
  assert.equal(latestTurnForSession(turns, 'host_demo:done')?.turn, 2);
  assert.equal(latestTurnForSession(turns, 'host_demo:other')?.turn, 1);
  assert.equal(latestTurnForSession(turns, 'host_demo:missing'), null);
});

test('boardSessions orders attention, running, completed and caps completed rows', () => {
  const active = [
    session('done-old', 'idle', 90),
    session('run-new', 'running', 1),
    session('blocked', 'waiting_input', 20),
    session('run-old', 'running', 3),
    session('done-new', 'idle', 5),
    session('error', 'error', 30),
  ];
  const board = boardSessions(active, []);
  assert.deepEqual(
    board.map((item) => [item.session.session_id, item.status]),
    [
      ['host_demo:blocked', 'attention'],
      ['host_demo:error', 'attention'],
      ['host_demo:run-new', 'running'],
      ['host_demo:run-old', 'running'],
      ['host_demo:done-new', 'completed'],
      ['host_demo:done-old', 'completed'],
    ],
  );

  const manyCompleted = Array.from({ length: 8 }, (_, index) => session(`done-${index}`, 'idle', index));
  const manyRunning = Array.from({ length: 3 }, (_, index) => session(`run-${index}`, 'running', 100 + index));
  const limited = boardSessions([...manyCompleted, ...manyRunning], [], 5);
  assert.equal(limited.filter((item) => item.status === 'completed').length, 5);
  assert.equal(limited.filter((item) => item.status === 'running').length, 3);
});

test('boardCounts counts all sessions without the display cap', () => {
  const sessions = [
    session('a', 'running', 0),
    session('b', 'waiting_input', 0),
    session('c', 'error', 0),
    session('d', 'idle', 0),
    ...Array.from({ length: 7 }, (_, index) => session(`done-${index}`, 'idle', 10 + index)),
  ];
  assert.deepEqual(boardCounts(sessions, []), { attention: 2, running: 1, completed: 8 });
});

test('demo data covers all three states out of the box', () => {
  const data = createDemoData(NOW);
  assert.deepEqual(boardCounts(data.sessions, data.turns), {
    attention: 2,
    running: 2,
    completed: 1,
  });
  assert.deepEqual(
    [...new Set(data.sessions.map((item) => item.agent))].sort(),
    ['claude-code', 'deepseek', 'kimi', 'qwen', 'zhipu'],
  );
});

test('every brand definition has a bundled SVG and common aliases resolve', () => {
  const files = readdirSync(new URL('../src/assets/brands/', import.meta.url))
    .filter((name) => name.endsWith('.svg'));
  assert.equal(BRAND_DEFS.length, 41);
  assert.equal(files.length, BRAND_DEFS.length);
  for (const key of BRAND_KEYS) {
    assert.equal(files.includes(`${key}.svg`), true, `missing ${key}.svg`);
  }
  assert.equal(brandFor('dsh')?.key, 'deepseek');
  assert.equal(brandFor('DeepSeek-V4')?.key, 'deepseek');
  assert.equal(brandFor('Claude Code')?.key, 'claude-code');
  assert.equal(brandFor('claude_code')?.key, 'claude-code');
  assert.equal(brandFor('glm')?.key, 'zhipu');
  assert.equal(brandFor('MiniMax')?.key, 'minimax');
  assert.equal(brandFor('opencodego')?.key, 'opencode');
  assert.equal(brandFor('work-buddy')?.key, 'workbuddy');
  assert.equal(brandFor('gemini-cli')?.key, 'gemini');
  assert.equal(brandFor('qoder')?.key, 'qoder');
  assert.equal(brandFor('unknown-agent'), null);
  assert.equal(agentLabel('unknown-agent'), 'unknown agent');
  assert.equal(agentLabel(''), 'Agent');
  assert.equal(agentInitial('unknown-agent'), 'UA');
  assert.equal(agentInitial('worker'), 'W');
});
