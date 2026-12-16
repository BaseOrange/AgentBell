import type { ReactNode } from 'react';
import type { SessionResult, SessionView, TurnRecord } from '@agentbell/protocol';
import {
  formatDuration,
  formatRelativeTime,
  RESULT_LABELS,
  STATE_LABELS,
} from '../model.ts';
import { IconBack } from '../icons.tsx';

function DetailHeader({ onBack, label }: { onBack: () => void; label: string }) {
  return (
    <header className="detail-header">
      <button type="button" className="icon-button" onClick={onBack} aria-label="返回列表">
        <IconBack />
      </button>
      <span className="detail-header-label">{label}</span>
    </header>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function StateDot({ state }: { state: SessionView['state'] }) {
  return <span className={`state-dot state-${state}`} aria-hidden="true" />;
}

export function SessionDetail({
  session,
  hostName,
  onBack,
  onDemoEnd,
}: {
  session: SessionView;
  hostName: string;
  onBack: () => void;
  onDemoEnd?: (result: SessionResult) => void;
}) {
  const running = session.state === 'running';
  return (
    <div className="detail-pane">
      <DetailHeader onBack={onBack} label="会话详情" />
      <div className="detail-scroll">
        <div className="detail-inner">
          <div className={`state-label state-text-${session.state}`}>
            <StateDot state={session.state} />
            <span>{STATE_LABELS[session.state]}</span>
            <span className="state-label-sep">·</span>
            <span>第 {session.turn} 轮</span>
          </div>
          <h1 className="detail-title">{session.title}</h1>
          <p className="subtle detail-sub">
            {hostName} · DSH · 最近更新 {formatRelativeTime(session.last_activity_at)}
          </p>

          {running && session.activity && (
            <section className="section-block">
              <h2 className="section-heading">正在做的事</h2>
              <p className="activity-text">{session.activity.text}</p>
              <p className="mono-meta">
                步骤 {session.activity.step} · 工具调用 {session.activity.tool_calls}
              </p>
              <p className="subtle small-note">进行中的状态点会低频呼吸；离开本页或退到后台后不保留动画。</p>
            </section>
          )}

          {session.state === 'waiting_input' && (
            <section className="inline-banner banner-attention">
              这个会话正在等待输入。回到电脑上的 DSH 处理后会继续。
            </section>
          )}
          {session.state === 'error' && (
            <section className="inline-banner banner-error">上一轮以失败结束。可回到电脑上的 DSH 查看错误并重试。</section>
          )}

          <section className="section-block">
            <h2 className="section-heading">本轮</h2>
            <dl className="detail-fields">
              <Field label="来源">{session.origin === 'derived' ? '衍生会话' : '手动发起'}</Field>
              <Field label="开始时间">{session.started_at ? formatRelativeTime(session.started_at) : '尚未开始'}</Field>
              <Field label="最近更新">{formatRelativeTime(session.last_activity_at)}</Field>
            </dl>
          </section>

          {running && onDemoEnd && (
            <section className="section-block demo-controls">
              <h2 className="section-heading">演示控制</h2>
              <p className="subtle small-note">
                模拟本轮结束，验证收件箱、通知文案与提醒开关。正式版本由电脑端 turn/end 触发。
              </p>
              <div className="demo-buttons">
                <button type="button" className="outline-button tone-success" onClick={() => onDemoEnd('completed')}>
                  模拟完成
                </button>
                <button type="button" className="outline-button tone-error" onClick={() => onDemoEnd('failed')}>
                  模拟失败
                </button>
                <button type="button" className="outline-button tone-attention" onClick={() => onDemoEnd('aborted')}>
                  模拟中断
                </button>
                <button type="button" className="outline-button" onClick={() => onDemoEnd('cancelled')}>
                  模拟取消
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export function TurnDetail({
  turn,
  hostName,
  onBack,
}: {
  turn: TurnRecord;
  hostName: string;
  onBack: () => void;
}) {
  return (
    <div className="detail-pane">
      <DetailHeader onBack={onBack} label="结束记录" />
      <div className="detail-scroll">
        <div className="detail-inner">
          <div className={`state-label result-text-${turn.result}`}>
            <span>{RESULT_LABELS[turn.result]}</span>
            <span className="state-label-sep">·</span>
            <span>第 {turn.turn} 轮</span>
          </div>
          <h1 className="detail-title">{turn.session_title}</h1>
          <p className="subtle detail-sub">
            {hostName} · DSH · {formatRelativeTime(turn.occurred_at)}结束
          </p>

          <section className="section-block">
            <h2 className="section-heading">摘要</h2>
            {turn.summary ? (
              <p className="summary-text">{turn.summary}</p>
            ) : (
              <p className="subtle">这次没有共享摘要。电脑端可在策略中打开「向手机共享摘要」。</p>
            )}
            <p className="subtle small-note">摘要留在这里，不会进入通知正文。</p>
          </section>

          <section className="section-block">
            <h2 className="section-heading">详情</h2>
            <dl className="detail-fields">
              <Field label="结果">{RESULT_LABELS[turn.result]}</Field>
              <Field label="用时">{formatDuration(turn.duration_ms)}</Field>
              <Field label="会话">{turn.session_title}</Field>
              <Field label="电脑">{hostName}</Field>
              <Field label="Agent">DSH</Field>
              <Field label="轮次">第 {turn.turn} 轮</Field>
              <Field label="结束时间">{new Date(turn.occurred_at).toLocaleString('zh-CN', { hour12: false })}</Field>
              <Field label="记录 ID">
                <span className="mono-break">{turn.event_id}</span>
              </Field>
            </dl>
          </section>

          <p className="subtle small-note footer-note">这是一条不可变的结束记录。重复通知和断线重连由 event_id 去重。</p>
        </div>
      </div>
    </div>
  );
}
