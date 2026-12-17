import { useEffect, useState } from 'react';
import type { SessionResult, SessionView, TurnRecord } from '@agentbell/protocol';
import {
  formatDuration,
  formatRelativeTime,
  latestTurnForSession,
  RESULT_LABELS,
  sortSessions,
  sortTurns,
  type FocusSnapshot,
} from '../model.ts';
import { IconBack, IconChevron } from '../icons.tsx';

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

type Tone = 'running' | 'attention' | 'error' | 'success' | 'idle';

function viewFor(focus: FocusSnapshot, now: number): {
  tone: Tone;
  label: string;
  line: string;
  meta: string;
  motion: boolean;
} {
  const { session, record, status } = focus;
  if (status === 'running') {
    const started = session.started_at ? Date.parse(session.started_at) : Number.NaN;
    const elapsed = Number.isFinite(started) ? formatDuration(Math.max(0, now - started)) : null;
    return {
      tone: 'running',
      label: '进行中',
      line: session.activity?.text ?? 'Agent 正在处理，暂时没有新进度。',
      meta: `第 ${session.turn} 轮${elapsed ? ` · 已进行 ${elapsed}` : ''} · ${formatRelativeTime(session.last_activity_at, now)}更新`,
      motion: true,
    };
  }
  if (status === 'needs_input') {
    return {
      tone: 'attention',
      label: '需要你介入',
      line: 'Agent 停下来等你回复。先看它卡在哪里，再决定下一步。',
      meta: `第 ${session.turn} 轮 · ${formatRelativeTime(session.last_activity_at, now)}更新`,
      motion: false,
    };
  }
  if (status === 'error') {
    return {
      tone: 'attention',
      label: '需要你介入',
      line: '这一轮出错了。先看原因，再决定是否重试或换一个方向。',
      meta: `第 ${session.turn} 轮 · ${formatRelativeTime(session.last_activity_at, now)}更新`,
      motion: false,
    };
  }
  if (status === 'ended' && record) {
    const base = `用时 ${formatDuration(record.duration_ms)} · ${formatRelativeTime(record.occurred_at, now)}`;
    if (record.result === 'completed') {
      return {
        tone: 'success',
        label: '本轮已完成',
        line: '这一轮已经收尾，不需要你介入。可以继续安排下一步。',
        meta: base,
        motion: false,
      };
    }
    if (record.result === 'failed') {
      return {
        tone: 'error',
        label: '本轮失败',
        line: '没有正常收尾，需要你介入。先看本轮记录，再决定下一步。',
        meta: base,
        motion: false,
      };
    }
    if (record.result === 'aborted') {
      return {
        tone: 'attention',
        label: '本轮被中断',
        line: '任务没有跑完，可能需要你接手。先看本轮记录，再决定下一步。',
        meta: base,
        motion: false,
      };
    }
    return {
      tone: 'idle',
      label: '本轮已取消',
      line: '这一轮已取消。没有后续安排的话，可以收起这条关注。',
      meta: base,
      motion: false,
    };
  }
  return {
    tone: 'idle',
    label: '当前没有任务在跑',
    line: 'Agent 已经停下。可以换一个会话关注，或等它开始下一轮。',
    meta: `第 ${session.turn} 轮`,
    motion: false,
  };
}

export function FocusHome({
  focus,
  hostName,
  demo,
  connected,
  otherRunning,
  otherAttention,
  recordCount,
  onPick,
  onDetail,
  onRecord,
  onRecords,
  onAck,
  onDemoEnd,
}: {
  focus: FocusSnapshot | null;
  hostName: string;
  demo: boolean;
  connected: boolean;
  otherRunning: number;
  otherAttention: number;
  recordCount: number;
  onPick: () => void;
  onDetail: (sessionId: string) => void;
  onRecord: (turnId: string) => void;
  onRecords: () => void;
  onAck: () => void;
  onDemoEnd: (result: SessionResult) => void;
}) {
  const active = focus?.status === 'running';
  const now = useNow(active);
  const view = focus ? viewFor(focus, now) : null;
  const record = focus?.record ?? null;
  const ended = focus?.status === 'ended' && record !== null;
  const needsDetail = focus?.status === 'needs_input' || focus?.status === 'error';

  return (
    <div className="focus-pane">
      <header className="focus-head">
        <div>
          <p className="focus-kicker">关注</p>
          <p className="focus-host">
            <span className={`online-dot ${connected ? '' : 'is-offline'}`} aria-hidden="true" />
            <span>{hostName} · DSH</span>
            {demo && <span className="demo-badge">演示</span>}
          </p>
        </div>
        <button type="button" className="text-button" onClick={onPick}>
          选择会话
        </button>
      </header>

      {focus === null || view === null ? (
        <section className="focus-empty">
          <span className="focus-ring" aria-hidden="true" />
          <h1 className="focus-empty-title">只盯住一个会话</h1>
          <p className="focus-empty-copy">
            {otherRunning + otherAttention > 0
              ? `现在有 ${otherRunning + otherAttention} 个会话需要留意。选一个你想盯住的，其余的交给我安静地看着。`
              : '现在没有正在进行的会话。等 Agent 开始新任务，或从已有会话里选一个关注。'}
          </p>
          <button type="button" className="outline-button focus-main-action" onClick={onPick}>
            选择要关注的会话
          </button>
        </section>
      ) : (
        <section className={`focus-stage focus-tone-${view.tone}`} aria-live="polite">
          <div className="focus-status">
            <span className={`focus-status-dot ${view.motion ? 'is-moving' : ''}`} aria-hidden="true" />
            <span>{view.label}</span>
          </div>
          <h1 className="focus-title">{focus.session.title}</h1>
          <p className="focus-line">{view.line}</p>
          <p className="focus-meta">{view.meta}</p>

          {focus.status === 'running' && (
            <p className="focus-verdict">正在后台处理。完成后，这里只告诉你结果，以及是否需要你接手。</p>
          )}
          {focus.status === 'ended' && focus.record?.result === 'completed' && (
            <p className="focus-verdict">无需你介入 · 可以继续下一步</p>
          )}
          {ended && focus.needsAttention && (
            <p className="focus-verdict">需要你介入 · 先看本轮记录</p>
          )}
          {needsDetail && (
            <p className="focus-verdict">可回到电脑上的 DSH 继续处理。</p>
          )}

          <div className="focus-actions">
            {focus.status === 'running' && (
              <>
                <button type="button" className="outline-button" onClick={onPick}>
                  换个会话
                </button>
                <button type="button" className="text-button" onClick={() => onDetail(focus.session.session_id)}>
                  看详情
                </button>
              </>
            )}
            {focus.status === 'needs_input' && (
              <>
                <button type="button" className="outline-button" onClick={() => onDetail(focus.session.session_id)}>
                  看卡点
                </button>
                <button type="button" className="text-button" onClick={onPick}>
                  换个会话
                </button>
              </>
            )}
            {focus.status === 'error' && (
              <>
                <button type="button" className="outline-button" onClick={() => onDetail(focus.session.session_id)}>
                  看原因
                </button>
                <button type="button" className="text-button" onClick={onPick}>
                  换个会话
                </button>
              </>
            )}
            {focus.status === 'idle' && (
              <>
                <button type="button" className="outline-button" onClick={onPick}>
                  选择会话
                </button>
                <button type="button" className="text-button" onClick={() => onDetail(focus.session.session_id)}>
                  看详情
                </button>
              </>
            )}
            {ended && record !== null && (
              <>
                {focus.needsAttention ? (
                  <>
                    <button type="button" className="outline-button" onClick={() => onRecord(record.event_id)}>
                      看本轮记录
                    </button>
                    <button type="button" className="text-button" onClick={onAck}>
                      知道了
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="outline-button" onClick={onAck}>
                      知道了
                    </button>
                    <button type="button" className="text-button" onClick={() => onRecord(record.event_id)}>
                      看本轮记录
                    </button>
                  </>
                )}
              </>
            )}
          </div>

          {demo && focus.status === 'running' && (
            <div className="focus-demo" aria-label="演示控制">
              <p className="focus-demo-label">演示：让本轮结束在</p>
              <div className="focus-demo-buttons">
                <button type="button" onClick={() => onDemoEnd('completed')}>
                  完成
                </button>
                <button type="button" onClick={() => onDemoEnd('failed')}>
                  失败
                </button>
                <button type="button" onClick={() => onDemoEnd('aborted')}>
                  中断
                </button>
                <button type="button" onClick={() => onDemoEnd('cancelled')}>
                  取消
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <footer className="focus-foot">
        {focus !== null && otherRunning + otherAttention > 0 && (
          <button type="button" className="focus-quiet-row" onClick={onPick}>
            <span>
              {[
                otherRunning > 0 ? `另外 ${otherRunning} 个在运行` : '',
                otherAttention > 0 ? `${otherAttention} 个需要你处理` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <IconChevron width={18} height={18} />
          </button>
        )}
        <button type="button" className="focus-quiet-row" onClick={onPick}>
          <span>切换要关注的会话</span>
          <IconChevron width={18} height={18} />
        </button>
        <button type="button" className="focus-quiet-row" onClick={onRecords}>
          <span>结束记录（{recordCount}）</span>
          <IconChevron width={18} height={18} />
        </button>
      </footer>
    </div>
  );
}

function SessionPickerRow({
  session,
  turn,
  selected,
  onSelect,
  now,
}: {
  session: SessionView;
  turn: TurnRecord | null;
  selected: boolean;
  onSelect: () => void;
  now: number;
}) {
  let line: string;
  if (session.state === 'running') line = session.activity?.text ?? 'Agent 正在处理';
  else if (session.state === 'waiting_input') line = `等待输入 · ${formatRelativeTime(session.last_activity_at, now)}更新`;
  else if (session.state === 'error') line = `上一轮出错 · ${formatRelativeTime(session.last_activity_at, now)}更新`;
  else if (turn) line = `${RESULT_LABELS[turn.result]} · ${formatRelativeTime(turn.occurred_at, now)}`;
  else line = `空闲 · ${formatRelativeTime(session.last_activity_at, now)}更新`;

  return (
    <button
      type="button"
      className={`picker-row ${selected ? 'is-selected' : ''}`}
      aria-current={selected ? 'true' : undefined}
      onClick={onSelect}
    >
      <span className={`state-dot state-${session.state}`} aria-hidden="true" />
      <span className="picker-row-main">
        <span className="picker-row-title">{session.title}</span>
        <span className="picker-row-line">{line}</span>
      </span>
      {selected && <span className="picker-current">正在关注</span>}
    </button>
  );
}

export function SessionPicker({
  sessions,
  turns,
  focusId,
  onSelect,
  onBack,
}: {
  sessions: SessionView[];
  turns: TurnRecord[];
  focusId: string | null;
  onSelect: (sessionId: string) => void;
  onBack: () => void;
}) {
  const now = Date.now();
  const groups: Array<{ title: string; hint: string; items: SessionView[] }> = [
    {
      title: '需要你处理',
      hint: '停下来等你，或上一轮出错了',
      items: sortSessions(sessions.filter((s) => s.state === 'waiting_input' || s.state === 'error')),
    },
    {
      title: '进行中',
      hint: 'Agent 正在后台干活',
      items: sortSessions(sessions.filter((s) => s.state === 'running')),
    },
    {
      title: '其他会话',
      hint: '已经停下；点开即开始关注',
      items: sortSessions(sessions.filter((s) => s.state === 'idle')),
    },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="subpage">
      <header className="subpage-head">
        <button type="button" className="icon-button" onClick={onBack} aria-label="返回关注">
          <IconBack />
        </button>
        <div>
          <h1>选择要关注的会话</h1>
          <p className="subtle">一次只关注一个。其余会话安静留在后台，不会刷屏。</p>
        </div>
      </header>
      <div className="subpage-scroll">
        {groups.length === 0 && (
          <div className="empty-block">
            <p className="empty-title">还没有会话</p>
            <p className="subtle">等 DSH 开始一个会话后，再回来选一个要关注的对象。</p>
          </div>
        )}
        {groups.map((group) => (
          <section key={group.title} className="picker-group">
            <h2 className="picker-group-title">
              {group.title}
              <span className="picker-group-hint">{group.hint}</span>
            </h2>
            {group.items.map((session) => (
              <SessionPickerRow
                key={session.session_id}
                session={session}
                turn={latestTurnForSession(turns, session.session_id)}
                selected={session.session_id === focusId}
                now={now}
                onSelect={() => onSelect(session.session_id)}
              />
            ))}
          </section>
        ))}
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

export function RecordsList({
  turns,
  onSelect,
  onBack,
}: {
  turns: TurnRecord[];
  onSelect: (turnId: string) => void;
  onBack: () => void;
}) {
  const now = Date.now();
  const sorted = sortTurns(turns);
  return (
    <div className="subpage">
      <header className="subpage-head">
        <button type="button" className="icon-button" onClick={onBack} aria-label="返回关注">
          <IconBack />
        </button>
        <div>
          <h1>结束记录</h1>
          <p className="subtle">按结束时间倒序。只有你点开时才显示细节。</p>
        </div>
      </header>
      <div className="subpage-scroll">
        {sorted.length === 0 && (
          <div className="empty-block">
            <p className="empty-title">还没有结束记录</p>
            <p className="subtle">Agent 完成或停下一轮后，会留下一条记录。</p>
          </div>
        )}
        {sorted.map((turn) => (
          <button
            key={turn.event_id}
            type="button"
            className={`record-row result-${turn.result}`}
            onClick={() => onSelect(turn.event_id)}
          >
            <span className="record-glyph">
              <ResultGlyph result={turn.result} />
            </span>
            <span className="record-main">
              <span className="record-title">{turn.session_title}</span>
              <span className="record-line">
                {RESULT_LABELS[turn.result]} · 用时 {formatDuration(turn.duration_ms)} · {formatRelativeTime(turn.occurred_at, now)}
              </span>
            </span>
            <IconChevron width={18} height={18} />
          </button>
        ))}
      </div>
    </div>
  );
}
