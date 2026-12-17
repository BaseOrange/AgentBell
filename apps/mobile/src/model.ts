import type {
  HostInfo,
  ScreenOrientation,
  SessionView,
  TurnRecord,
} from '@agentbell/protocol';

/**
 * v0.5: the phone shows exactly three session states. Everything else is
 * derived here so the screen stays a quiet, readable list.
 */
export type SessionStatus = 'attention' | 'running' | 'completed';

export const STATUS_LABELS: Record<SessionStatus, string> = {
  attention: '需要人工介入',
  running: '进行中',
  completed: '已完成',
};

export interface NotifyPrefs {
  completed: boolean;
  attention: boolean;
  /** Android experimental foreground service that keeps the LAN client alive. */
  backgroundStandby: boolean;
  /** Keep the Android screen on while AgentBell is visible in the foreground. */
  keepScreenOn: boolean;
}

export type LayoutMode = 'compact' | 'short' | 'split';

/** Window size only; docs/03 §3.2. Keyboard insets never change this mode. */
export function layoutMode(width: number, height: number): LayoutMode {
  if (width >= 720 && height >= 320) return 'split';
  if (width < 720 && height < 560) return 'short';
  return 'compact';
}

export const DEFAULT_NOTIFY_PREFS: NotifyPrefs = {
  completed: true,
  attention: true,
  backgroundStandby: false,
  keepScreenOn: true,
};

export const ORIENTATION_LABELS: Record<ScreenOrientation, string> = {
  system: '跟随系统',
  portrait: '竖屏',
  landscape: '横屏',
};

export function latestTurnForSession(turns: TurnRecord[], sessionId: string): TurnRecord | null {
  let latest: TurnRecord | null = null;
  let latestMs = Number.NEGATIVE_INFINITY;
  for (const turn of turns) {
    if (turn.session_id !== sessionId) continue;
    const ms = Date.parse(turn.occurred_at);
    if (latest === null || (Number.isFinite(ms) && ms > latestMs)) {
      latest = turn;
      latestMs = Number.isFinite(ms) ? ms : latestMs;
    }
  }
  return latest;
}

/**
 * running -> 进行中; blocked/error -> 需要人工介入; idle -> 已完成,
 * unless the last finished turn did not complete cleanly.
 */
export function sessionStatus(session: SessionView, turns: TurnRecord[]): SessionStatus {
  if (session.state === 'running') return 'running';
  if (session.state === 'waiting_input' || session.state === 'error') return 'attention';
  const last = latestTurnForSession(turns, session.session_id);
  return last && last.result !== 'completed' ? 'attention' : 'completed';
}

export interface SessionBoardItem {
  session: SessionView;
  status: SessionStatus;
  latestTurn: TurnRecord | null;
}

export function boardCounts(sessions: SessionView[], turns: TurnRecord[]): Record<SessionStatus, number> {
  const counts: Record<SessionStatus, number> = { attention: 0, running: 0, completed: 0 };
  for (const session of sessions) counts[sessionStatus(session, turns)] += 1;
  return counts;
}

const STATUS_ORDER: Record<SessionStatus, number> = { attention: 0, running: 1, completed: 2 };

/**
 * All active sessions, plus at most `completedLimit` most recent completed ones.
 * Ordered: needs you -> running -> completed; newest activity first in each group.
 */
export function boardSessions(
  sessions: SessionView[],
  turns: TurnRecord[],
  completedLimit = 5,
): SessionBoardItem[] {
  const items: SessionBoardItem[] = sessions.map((session) => ({
    session,
    status: sessionStatus(session, turns),
    latestTurn: latestTurnForSession(turns, session.session_id),
  }));
  items.sort((a, b) => {
    const group = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (group !== 0) return group;
    const diff = Date.parse(b.session.last_activity_at) - Date.parse(a.session.last_activity_at);
    return Number.isFinite(diff) ? diff : 0;
  });
  let completed = 0;
  return items.filter((item) => {
    if (item.status !== 'completed') return true;
    completed += 1;
    return completed <= Math.max(0, completedLimit);
  });
}

/** Title and body only. Summaries and host paths stay out of notification copy. */
export function notificationCopy(record: Pick<TurnRecord, 'result' | 'session_title'>): {
  title: string;
  body: string;
} {
  return {
    title: record.result === 'completed' ? '已完成' : '需要人工介入',
    body: record.session_title,
  };
}

export interface DemoData {
  host: HostInfo;
  sessions: SessionView[];
  turns: TurnRecord[];
}

const HOST_ID = 'host_0123456789abcdef';

function sid(name: string): string {
  return `${HOST_ID}:ses_demo_${name}`;
}

export function createDemoData(nowMs = Date.now()): DemoData {
  const host: HostInfo = {
    host_id: HOST_ID,
    name: 'MacBook-Pro',
    agent: 'dsh',
    app_version: '0.5.0-demo',
  };
  const ago = (minutes: number): string => new Date(nowMs - minutes * 60_000).toISOString();
  const sessions: SessionView[] = [
    {
      session_id: sid('migration'),
      title: '生成数据库迁移脚本',
      agent: 'zhipu',
      origin: 'user',
      state: 'waiting_input',
      turn: 2,
      started_at: null,
      last_activity_at: ago(6),
      activity: null,
      parent_session_id: null,
    },
    {
      session_id: sid('login'),
      title: '修复登录接口超时问题',
      agent: 'deepseek',
      origin: 'user',
      state: 'running',
      turn: 3,
      started_at: ago(2),
      last_activity_at: ago(0),
      activity: { text: '正在读取 middleware/auth.ts', step: 5, tool_calls: 12 },
      parent_session_id: null,
    },
    {
      session_id: sid('release'),
      title: '整理发布说明与变更记录',
      agent: 'kimi',
      origin: 'user',
      state: 'running',
      turn: 1,
      started_at: ago(1),
      last_activity_at: ago(0),
      activity: { text: '正在汇总本周提交', step: 2, tool_calls: 4 },
      parent_session_id: null,
    },
    {
      session_id: sid('virtual-list'),
      title: '重构会话列表虚拟滚动',
      agent: 'qwen',
      origin: 'user',
      state: 'idle',
      turn: 2,
      started_at: null,
      last_activity_at: ago(48),
      activity: null,
      parent_session_id: null,
    },
    {
      session_id: sid('dependency'),
      title: '排查构建缓存失效',
      agent: 'claude-code',
      origin: 'user',
      state: 'error',
      turn: 1,
      started_at: null,
      last_activity_at: ago(130),
      activity: null,
      parent_session_id: null,
    },
  ];
  return { host, sessions, turns: [] };
}
