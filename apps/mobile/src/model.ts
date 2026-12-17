import type {
  HostInfo,
  ScreenOrientation,
  SessionResult,
  SessionState,
  SessionView,
  TurnRecord,
} from '@agentbell/protocol';

export interface NotifyPrefs {
  completed: boolean;
  failed: boolean;
  cancelled: boolean;
  aborted: boolean;
  /** Only the session currently followed on the phone may notify. */
  focusedOnly: boolean;
  /** Android experimental foreground service that keeps the LAN client alive. */
  backgroundStandby: boolean;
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
  failed: true,
  cancelled: false,
  aborted: false,
  focusedOnly: true,
  backgroundStandby: false,
};

export const ORIENTATION_LABELS: Record<ScreenOrientation, string> = {
  system: '跟随系统',
  portrait: '竖屏',
  landscape: '横屏',
};

export const RESULT_LABELS: Record<SessionResult, string> = {
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
  aborted: '被中断',
};

export const STATE_LABELS: Record<SessionState, string> = {
  running: '运行中',
  waiting_input: '等待输入',
  idle: '空闲',
  error: '出错',
};

export function isSessionResult(value: unknown): value is SessionResult {
  return value === 'completed' || value === 'failed' || value === 'cancelled' || value === 'aborted';
}

export function shouldNotify(record: Pick<TurnRecord, 'result'>, prefs: NotifyPrefs): boolean {
  return prefs[record.result];
}

/** Title and body only. Summaries and host paths stay out of notification copy. */
export function notificationCopy(record: TurnRecord): { title: string; body: string } {
  const seconds = record.duration_ms === null ? null : Math.max(0, Math.round(record.duration_ms / 1000));
  const title = `会话已结束 · ${RESULT_LABELS[record.result]}`;
  const firstLine = record.session_title;
  const secondLine = seconds === null ? '用时未知' : `用时 ${formatDuration(record.duration_ms)}`;
  return { title, body: `${firstLine}\n${secondLine}` };
}

export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '未知';
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `${hours} 小时 ${minutes % 60} 分`;
  }
  if (minutes > 0) return `${minutes} 分 ${seconds} 秒`;
  return `${seconds} 秒`;
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '时间未知';
  const diff = Math.max(0, nowMs - then);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days === 1) return '昨天';
  return `${days} 天前`;
}

function newEventId(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Local stand-in for the turn.ended reducer until the LAN transport is wired.
 * It follows the protocol semantics: session.upsert-like state update + immutable record.
 */
export function endDemoTurn(
  sessions: SessionView[],
  sessionId: string,
  result: SessionResult,
  nowMs = Date.now(),
): { sessions: SessionView[]; record: TurnRecord | null } {
  const current = sessions.find((session) => session.session_id === sessionId);
  if (!current || current.state !== 'running' || current.started_at === null) {
    return { sessions, record: null };
  }
  const occurredAt = new Date(nowMs).toISOString();
  const duration = Math.max(0, nowMs - Date.parse(current.started_at));
  const record: TurnRecord = {
    event_id: newEventId(),
    host_id: current.session_id.split(':')[0] ?? 'host_demo',
    session_id: current.session_id,
    session_title: current.title,
    agent: current.agent,
    turn: current.turn,
    result,
    occurred_at: occurredAt,
    duration_ms: duration,
    summary: null,
  };
  const nextState: SessionState = result === 'failed' ? 'error' : 'idle';
  const next = sessions.map((session) =>
    session.session_id === sessionId
      ? { ...session, state: nextState, started_at: null, activity: null, last_activity_at: occurredAt }
      : session,
  );
  return { sessions: next, record };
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

function ago(nowMs: number, minutes: number): string {
  return new Date(nowMs - minutes * 60_000).toISOString();
}

export function createDemoData(nowMs = Date.now()): DemoData {
  const host: HostInfo = {
    host_id: HOST_ID,
    name: 'MacBook-Pro',
    agent: 'dsh',
    app_version: '0.2.0-demo',
  };
  const sessions: SessionView[] = [
    {
      session_id: sid('login'),
      title: '修复登录接口超时问题',
      agent: 'dsh',
      origin: 'user',
      state: 'running',
      turn: 3,
      started_at: ago(nowMs, 2),
      last_activity_at: ago(nowMs, 0),
      activity: { text: '正在读取 middleware/auth.ts', step: 5, tool_calls: 12 },
      parent_session_id: null,
    },
    {
      session_id: sid('release'),
      title: '整理发布说明与变更记录',
      agent: 'dsh',
      origin: 'user',
      state: 'running',
      turn: 1,
      started_at: ago(nowMs, 1),
      last_activity_at: ago(nowMs, 0),
      activity: { text: '正在汇总本周提交', step: 2, tool_calls: 4 },
      parent_session_id: null,
    },
    {
      session_id: sid('migration'),
      title: '生成数据库迁移脚本',
      agent: 'dsh',
      origin: 'user',
      state: 'waiting_input',
      turn: 2,
      started_at: null,
      last_activity_at: ago(nowMs, 6),
      activity: null,
      parent_session_id: null,
    },
    {
      session_id: sid('virtual-list'),
      title: '重构会话列表虚拟滚动',
      agent: 'dsh',
      origin: 'user',
      state: 'idle',
      turn: 2,
      started_at: null,
      last_activity_at: ago(nowMs, 48),
      activity: null,
      parent_session_id: null,
    },
    {
      session_id: sid('dependency'),
      title: '排查构建缓存失效',
      agent: 'dsh',
      origin: 'user',
      state: 'error',
      turn: 1,
      started_at: null,
      last_activity_at: ago(nowMs, 130),
      activity: null,
      parent_session_id: null,
    },
  ];
  const turns: TurnRecord[] = [
    {
      event_id: 'evt_demo_failed_build',
      host_id: HOST_ID,
      session_id: sid('dependency'),
      session_title: '排查构建缓存失效',
      agent: 'dsh',
      turn: 1,
      result: 'failed',
      occurred_at: ago(nowMs, 128),
      duration_ms: 74_000,
      summary: '依赖镜像不可用，需要手动切换 registry 后重试。',
    },
    {
      event_id: 'evt_demo_cancelled_release',
      host_id: HOST_ID,
      session_id: sid('release'),
      session_title: '整理发布说明与变更记录',
      agent: 'dsh',
      turn: 2,
      result: 'cancelled',
      occurred_at: ago(nowMs, 210),
      duration_ms: 38_000,
      summary: null,
    },
    {
      event_id: 'evt_demo_completed_list',
      host_id: HOST_ID,
      session_id: sid('virtual-list'),
      session_title: '重构会话列表虚拟滚动',
      agent: 'dsh',
      turn: 2,
      result: 'completed',
      occurred_at: ago(nowMs, 290),
      duration_ms: 228_000,
      summary: '已改为固定行高虚拟列表，首屏渲染节点从 420 降到 28。',
    },
    {
      event_id: 'evt_demo_aborted_old',
      host_id: HOST_ID,
      session_id: sid('login'),
      session_title: '修复登录接口超时问题',
      agent: 'dsh',
      turn: 1,
      result: 'aborted',
      occurred_at: ago(nowMs, 1_560),
      duration_ms: 51_000,
      summary: null,
    },
    {
      event_id: 'evt_demo_completed_setup',
      host_id: HOST_ID,
      session_id: sid('login'),
      session_title: '修复登录接口超时问题',
      agent: 'dsh',
      turn: 2,
      result: 'completed',
      occurred_at: ago(nowMs, 1_720),
      duration_ms: 193_000,
      summary: '定位到重试策略导致请求堆积，已补测试。',
    },
  ];
  return { host, sessions, turns };
}

export function sortSessions(sessions: SessionView[]): SessionView[] {
  const order: Record<SessionState, number> = { waiting_input: 0, running: 1, error: 2, idle: 3 };
  return [...sessions].sort((a, b) => {
    const stateDiff = order[a.state] - order[b.state];
    if (stateDiff !== 0) return stateDiff;
    return Date.parse(b.last_activity_at) - Date.parse(a.last_activity_at);
  });
}

export type FocusStatus = 'running' | 'needs_input' | 'error' | 'ended' | 'idle';

export interface FocusSnapshot {
  session: SessionView;
  status: FocusStatus;
  /** Latest ended turn for this session, when one exists. */
  record: TurnRecord | null;
  /** True when the agent is blocked or stopped on an error. */
  needsAttention: boolean;
}

/** Newest ending record first; records without a valid time sort last. */
export function sortTurns(turns: TurnRecord[]): TurnRecord[] {
  return [...turns].sort((a, b) => {
    const diff = Date.parse(b.occurred_at) - Date.parse(a.occurred_at);
    return Number.isFinite(diff) && diff !== 0 ? diff : 0;
  });
}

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
 * One followable session -> one calm answer: still working, needs you, or ended.
 * Session state wins over an older ending record.
 */
export function focusSnapshot(session: SessionView, turns: TurnRecord[]): FocusSnapshot {
  const record = latestTurnForSession(turns, session.session_id);
  if (session.state === 'running') return { session, status: 'running', record, needsAttention: false };
  if (session.state === 'waiting_input') {
    return { session, status: 'needs_input', record, needsAttention: true };
  }
  if (session.state === 'error') return { session, status: 'error', record, needsAttention: true };
  if (record) {
    return {
      session,
      status: 'ended',
      record,
      needsAttention: record.result === 'failed' || record.result === 'aborted',
    };
  }
  return { session, status: 'idle', record: null, needsAttention: false };
}

/**
 * First-run suggestion: prefer something that is still working, then something
 * blocked or errored. Idle or already-ended sessions never auto-attract focus.
 */
export function pickSuggestedSession(sessions: SessionView[]): string | null {
  const active = sessions.filter(
    (session) =>
      session.state === 'running' || session.state === 'waiting_input' || session.state === 'error',
  );
  if (active.length === 0) return null;
  const priority: Record<SessionView['state'], number> = {
    running: 0,
    waiting_input: 1,
    error: 2,
    idle: 3,
  };
  active.sort((a, b) => {
    const stateDiff = priority[a.state] - priority[b.state];
    if (stateDiff !== 0) return stateDiff;
    return Date.parse(b.last_activity_at) - Date.parse(a.last_activity_at);
  });
  return active[0].session_id;
}

export function otherSessionSummary(
  sessions: SessionView[],
  focusSessionId: string | null,
): { running: number; attention: number } {
  let running = 0;
  let attention = 0;
  for (const session of sessions) {
    if (session.session_id === focusSessionId) continue;
    if (session.state === 'running') running += 1;
    else if (session.state === 'waiting_input' || session.state === 'error') attention += 1;
  }
  return { running, attention };
}
