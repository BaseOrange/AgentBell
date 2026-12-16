import type { ReactNode } from 'react';
import type { TurnRecord, SessionView } from '@agentbell/protocol';
import {
  formatDuration,
  formatRelativeTime,
  RESULT_LABELS,
  sortSessions,
  STATE_LABELS,
} from '../model.ts';
import { IconInbox, IconSessions, IconSettings } from '../icons.tsx';

export type Section = 'sessions' | 'inbox' | 'settings';

export function Rail({
  section,
  unreadCount,
  onNavigate,
}: {
  section: Section;
  unreadCount: number;
  onNavigate: (section: Section) => void;
}) {
  const items: Array<{ id: Section; label: string; icon: ReactNode }> = [
    { id: 'sessions', label: '会话', icon: <IconSessions /> },
    { id: 'inbox', label: '收件箱', icon: <IconInbox /> },
    { id: 'settings', label: '设置', icon: <IconSettings /> },
  ];
  return (
    <nav className="rail" aria-label="主导航">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`rail-item ${section === item.id ? 'is-active' : ''}`}
          aria-current={section === item.id ? 'page' : undefined}
          aria-label={item.id === 'inbox' && unreadCount > 0 ? `收件箱，${unreadCount} 条未读` : item.label}
          onClick={() => onNavigate(item.id)}
        >
          <span className="rail-icon">
            {item.icon}
            {item.id === 'inbox' && unreadCount > 0 && <span className="nav-badge">{unreadCount}</span>}
          </span>
          <span className="rail-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

export function TabBar({
  section,
  unreadCount,
  onNavigate,
}: {
  section: Section;
  unreadCount: number;
  onNavigate: (section: Section) => void;
}) {
  const items: Array<{ id: Section; label: string; icon: ReactNode }> = [
    { id: 'sessions', label: '会话', icon: <IconSessions /> },
    { id: 'inbox', label: '收件箱', icon: <IconInbox /> },
    { id: 'settings', label: '设置', icon: <IconSettings /> },
  ];
  return (
    <nav className="tabbar" aria-label="主导航">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`tab-item ${section === item.id ? 'is-active' : ''}`}
          aria-current={section === item.id ? 'page' : undefined}
          aria-label={item.id === 'inbox' && unreadCount > 0 ? `收件箱，${unreadCount} 条未读` : item.label}
          onClick={() => onNavigate(item.id)}
        >
          <span className="tab-icon">
            {item.icon}
            {item.id === 'inbox' && unreadCount > 0 && <span className="nav-badge">{unreadCount}</span>}
          </span>
          <span className="tab-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

function StateDot({ state, animate = true }: { state: SessionView['state']; animate?: boolean }) {
  return <span className={`state-dot state-${state} ${animate ? '' : 'is-static'}`} aria-hidden="true" />;
}

export function SessionList({
  sessions,
  hostName,
  selectedId,
  onSelect,
  demo = false,
  connected = true,
}: {
  sessions: SessionView[];
  hostName: string;
  selectedId: string | null;
  onSelect: (sessionId: string) => void;
  demo?: boolean;
  connected?: boolean;
}) {
  const sorted = sortSessions(sessions);
  const running = sessions.filter((session) => session.state === 'running').length;
  const groups: Array<{ state: SessionView['state']; label: string; items: SessionView[] }> = [];
  for (const item of sorted) {
    const last = groups.at(-1);
    if (last && last.state === item.state) last.items.push(item);
    else groups.push({ state: item.state, label: STATE_LABELS[item.state], items: [item] });
  }
  const groupOrder: SessionView['state'][] = ['waiting_input', 'running', 'error', 'idle'];
  groups.sort((a, b) => groupOrder.indexOf(a.state) - groupOrder.indexOf(b.state));

  return (
    <div className="master list-pane">
      <header className="page-head">
        <div className="page-title-row">
          <h1>会话</h1>
          {demo && <span className="demo-badge">演示</span>}
        </div>
        <div className="host-line">
          <span className={`online-dot ${connected ? '' : 'is-offline'}`} aria-hidden="true" />
          <span>{hostName} · DSH</span>
        </div>
        <p className="subtle summary-line">
          {sessions.length} 个会话 · {running} 个进行中
        </p>
        <div className="host-chips" aria-label="电脑筛选">
          <button type="button" className="host-chip is-active" aria-pressed="true">
            {hostName}
          </button>
        </div>
      </header>
      <div className="scroll-area" role="list">
        {groups.map((group) => (
          <section key={group.state} className="session-group">
            <h2 className="group-head">
              <span>{group.label}</span>
              <span className="group-count">{group.items.length}</span>
            </h2>
            {group.items.map((session) => {
              const selected = session.session_id === selectedId;
              return (
                <button
                  key={session.session_id}
                  type="button"
                  role="listitem"
                  className={`row session-row ${selected ? 'is-selected' : ''}`}
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => onSelect(session.session_id)}
                >
                  <span className="row-leading">
                    <StateDot state={session.state} />
                  </span>
                  <span className="row-main">
                    <span className="row-title">{session.title}</span>
                    <span className="row-line-2">
                      {session.state === 'running' && session.activity
                        ? session.activity.text
                        : `${STATE_LABELS[session.state]} · 第 ${session.turn} 轮`}
                    </span>
                    <span className="row-meta">
                      {session.state === 'running' && session.activity
                        ? `步骤 ${session.activity.step} · 工具 ${session.activity.tool_calls} · `
                        : ''}
                      {formatRelativeTime(session.last_activity_at)}
                    </span>
                  </span>
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

export function InboxList({
  turns,
  hostName,
  unreadIds,
  selectedId,
  onSelect,
  onMarkAllRead,
}: {
  turns: TurnRecord[];
  hostName: string;
  unreadIds: Set<string>;
  selectedId: string | null;
  onSelect: (turnId: string) => void;
  onMarkAllRead: () => void;
}) {
  const sorted = [...turns].sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));
  const unreadCount = sorted.filter((turn) => unreadIds.has(turn.event_id)).length;
  return (
    <div className="master list-pane">
      <header className="page-head">
        <div className="page-title-row">
          <h1>收件箱</h1>
          <button type="button" className="text-button" disabled={unreadCount === 0} onClick={onMarkAllRead}>
            全部已读
          </button>
        </div>
        <p className="subtle summary-line">
          {unreadCount > 0 ? `${unreadCount} 条未读 · ` : ''}
          按结束时间倒序
        </p>
      </header>
      <div className="scroll-area" role="list">
        {sorted.length === 0 && <EmptyBlock title="还没有结束记录" text="电脑上的 Agent 结束一轮后，记录会出现在这里。" />}
        {sorted.map((turn) => {
          const unread = unreadIds.has(turn.event_id);
          const selected = turn.event_id === selectedId;
          return (
            <button
              key={turn.event_id}
              type="button"
              role="listitem"
              className={`row inbox-row result-${turn.result} ${selected ? 'is-selected' : ''}`}
              aria-current={selected ? 'true' : undefined}
              onClick={() => onSelect(turn.event_id)}
            >
              <span className="inbox-glyph">
                <ResultGlyph result={turn.result} />
              </span>
              <span className="row-main">
                <span className="row-title-line">
                  <span className="row-title">{turn.session_title}</span>
                  {unread && <span className="unread-dot" aria-label="未读" />}
                </span>
                <span className="row-line-2">
                  会话已结束 · {RESULT_LABELS[turn.result]} · 用时 {formatDuration(turn.duration_ms)}
                </span>
                <span className="row-line-3">{turn.summary ?? '未共享摘要'}</span>
                <span className="row-meta">
                  {hostName} · DSH · 第 {turn.turn} 轮 · {formatRelativeTime(turn.occurred_at)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ResultGlyph({ result }: { result: TurnRecord['result'] }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.5" />
      {result === 'completed' && (
        <path d="m6.6 10.2 2.2 2.2 4.6-4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {result === 'failed' && (
        <path d="m7.2 7.2 5.6 5.6M12.8 7.2l-5.6 5.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      )}
      {(result === 'cancelled' || result === 'aborted') && (
        <path d="M6.8 10h6.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function EmptyBlock({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty-block">
      <p className="empty-title">{title}</p>
      <p className="subtle">{text}</p>
    </div>
  );
}

export function DetailPlaceholder({ kind }: { kind: 'session' | 'turn' }) {
  return (
    <div className="detail-pane placeholder-pane">
      <div className="placeholder-inner">
        <span className="placeholder-mark" aria-hidden="true" />
        <p>{kind === 'session' ? '从左侧选择一个会话查看详情' : '从左侧选择一条记录'}</p>
        <p className="subtle">列表与筛选会保留在这里。</p>
      </div>
    </div>
  );
}
