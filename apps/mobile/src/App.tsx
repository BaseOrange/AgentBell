import { useEffect, useMemo, useRef, useState } from 'react';
import type { ScreenOrientation, SessionResult } from '@agentbell/protocol';
import {
  boardCounts,
  boardSessions,
  createDemoData,
  DEFAULT_NOTIFY_PREFS,
  notificationCopy,
  STATUS_LABELS,
  type DemoData,
  type NotifyPrefs,
  type SessionBoardItem,
  type SessionStatus,
} from './model.ts';
import { useLayoutMode, useWindowSize } from './useLayout.ts';
import { Rail, TabBar, type Tab } from './components/Lists.tsx';
import { BrandMark } from './components/BrandMark.tsx';
import { SettingsPage } from './components/Settings.tsx';
import { PairingScreen } from './components/Pairing.tsx';
import { agentLabel } from './brands.ts';
import { applyScreenOrientation } from './orientation.ts';
import { readNotificationPermission, requestNotificationPermission, showLocalNotification } from './sync/notify.ts';
import {
  setScreenAwake,
  startBackgroundStandby,
  stopBackgroundStandby,
  supportsBackgroundStandby,
  supportsScreenAwake,
} from './sync/standby.ts';
import { connectionLabel, useSync } from './sync/useSync.ts';

const KEYS = {
  prefs: 'agentbell.prefs',
  orientation: 'agentbell.orientation',
} as const;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in a restricted WebView; the current session still works.
  }
}

function isOrientation(value: unknown): value is ScreenOrientation {
  return value === 'system' || value === 'portrait' || value === 'landscape';
}

function readPrefs(): NotifyPrefs {
  const stored = readStorage<Partial<NotifyPrefs>>(KEYS.prefs, {});
  return {
    completed: stored.completed ?? DEFAULT_NOTIFY_PREFS.completed,
    attention: stored.attention ?? DEFAULT_NOTIFY_PREFS.attention,
    backgroundStandby: stored.backgroundStandby ?? DEFAULT_NOTIFY_PREFS.backgroundStandby,
    keepScreenOn: stored.keepScreenOn ?? DEFAULT_NOTIFY_PREFS.keepScreenOn,
  };
}

const DEMO_END_OPTIONS: Array<{ result: SessionResult; label: string }> = [
  { result: 'completed', label: '标记完成' },
  { result: 'failed', label: '需要人工介入' },
];

export default function App() {
  const layout = useLayoutMode();
  const viewport = useWindowSize();
  const densePairing = layout !== 'compact' && viewport.width >= 560 && viewport.height < 560;
  const [prefs, setPrefs] = useState<NotifyPrefs>(readPrefs);
  const standbyAvailable = supportsBackgroundStandby();
  const screenAwakeAvailable = supportsScreenAwake();
  const [orientation, setOrientation] = useState<ScreenOrientation>(() => {
    const stored = readStorage<unknown>(KEYS.orientation, 'system');
    return isOrientation(stored) ? stored : 'system';
  });
  const [demo, setDemo] = useState<DemoData>(() => createDemoData());
  const sync = useSync({ prefs });
  const [tab, setTab] = useState<Tab>('sessions');
  const [settingsPage, setSettingsPage] = useState<'root' | 'orientation'>('root');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);

  const isDemo = sync.mode === 'demo';
  const hasHost = isDemo || (sync.mode === 'real' && Boolean(sync.account?.host));
  const activeHost = isDemo ? null : sync.hostInfo;
  const activeSessions = isDemo ? demo.sessions : sync.sessions;
  const activeTurns = isDemo ? demo.turns : sync.turns;
  const hostName = activeHost?.name ?? '';
  const online = isDemo || sync.connection.phase === 'online';

  const board = useMemo(
    () => boardSessions(activeSessions, activeTurns),
    [activeSessions, activeTurns],
  );
  const counts = useMemo(() => boardCounts(activeSessions, activeTurns), [activeSessions, activeTurns]);

  useEffect(() => {
    writeStorage(KEYS.prefs, prefs);
  }, [prefs]);

  useEffect(() => {
    writeStorage(KEYS.orientation, orientation);
    void applyScreenOrientation(orientation);
  }, [orientation]);

  // Background service keeps the sync alive in the background; stop the few
  // logo animations while the WebView is hidden so they cost no battery there.
  useEffect(() => {
    const onVisibility = (): void => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Keep the Android window awake only while AgentBell is actually visible in
  // the foreground. Locking or switching away restores the system sleep policy.
  useEffect(() => {
    if (!screenAwakeAvailable) return;
    void setScreenAwake(prefs.keepScreenOn && pageVisible).catch(() => {
      showToast('无法更新屏幕常亮设置');
    });
  }, [prefs.keepScreenOn, pageVisible, screenAwakeAvailable]);

  useEffect(
    () => () => {
      if (screenAwakeAvailable) void setScreenAwake(false).catch(() => undefined);
    },
    [screenAwakeAvailable],
  );

  // A lightweight once-a-minute repaint keeps elapsed time honest without a
  // timer loop or extra network work.
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!standbyAvailable) return;
    let cancelled = false;
    const shouldRun = prefs.backgroundStandby && hasHost && sync.mode === 'real';
    const syncStandby = async (): Promise<void> => {
      try {
        if (!shouldRun) {
          await stopBackgroundStandby();
          return;
        }
        const granted = await readNotificationPermission();
        if (cancelled) return;
        if (!granted) {
          await stopBackgroundStandby();
          setPrefs((current) =>
            current.backgroundStandby ? { ...current, backgroundStandby: false } : current,
          );
          showToast('通知权限未开启，后台守候已停用');
          return;
        }
        await startBackgroundStandby();
      } catch (error) {
        if (cancelled) return;
        setPrefs((current) =>
          current.backgroundStandby ? { ...current, backgroundStandby: false } : current,
        );
        showToast(error instanceof Error ? error.message : '后台守候启动失败');
      }
    };
    void syncStandby();
    return () => {
      cancelled = true;
    };
  }, [prefs.backgroundStandby, hasHost, sync.mode, standbyAvailable]);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  function showToast(message: string): void {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }

  function navigate(nextTab: Tab): void {
    setTab(nextTab);
    setSettingsPage('root');
  }

  function startDemo(): void {
    setDemo(createDemoData());
    setTab('sessions');
    setSettingsPage('root');
    sync.enterDemo();
  }

  function resetDemo(): void {
    setDemo(createDemoData());
    setTab('sessions');
    showToast('演示数据已重置');
  }

  function leaveDemo(): void {
    sync.leaveDemo();
    setTab('sessions');
    setSettingsPage('root');
  }

  function markDemo(sessions: DemoData['sessions'], result: SessionResult, title: string): void {
    setDemo((current) => ({ ...current, sessions }));
    if ((result === 'completed' && !prefs.completed) || (result !== 'completed' && !prefs.attention)) return;
    const copy = notificationCopy({ result, session_title: title });
    void (async () => {
      const granted = await requestNotificationPermission();
      if (!granted) {
        showToast('未获得系统通知权限，列表状态已更新');
        return;
      }
      const shown = await showLocalNotification(copy);
      if (!shown) showToast('通知未发送，列表状态已更新');
    })();
  }

  function handleDemoEnd(sessionId: string, result: SessionResult): void {
    const target = demo.sessions.find((session) => session.session_id === sessionId);
    if (!target || target.state !== 'running') {
      showToast('这个会话当前不可标记');
      return;
    }
    const sessions = demo.sessions.map((session) =>
      session.session_id === sessionId
        ? {
            ...session,
            state: result === 'completed' ? ('idle' as const) : ('waiting_input' as const),
            started_at: null,
            activity: null,
            last_activity_at: new Date().toISOString(),
          }
        : session,
    );
    markDemo(sessions, result, target.title);
    showToast(result === 'completed' ? '已标记为完成' : '已标记为需要人工介入');
  }

  function handleDisconnect(): void {
    void sync.disconnect().then(() => {
      setTab('sessions');
      setSettingsPage('root');
    });
  }

  async function handleStandbyChange(next: boolean): Promise<void> {
    if (!standbyAvailable) return;
    if (!next) {
      try {
        await stopBackgroundStandby();
      } catch (error) {
        showToast(error instanceof Error ? error.message : '后台守候停止失败');
        return;
      }
      setPrefs((current) => ({ ...current, backgroundStandby: false }));
      return;
    }
    const granted = await sync.requestPermission();
    if (!granted) {
      showToast('未获得通知权限，后台守候保持关闭');
      return;
    }
    try {
      await startBackgroundStandby();
    } catch (error) {
      showToast(error instanceof Error ? error.message : '后台守候启动失败');
      return;
    }
    setPrefs((current) => ({ ...current, backgroundStandby: true }));
    showToast('后台守候已开启，切到后台仍会提醒');
  }

  if (!hasHost) {
    return (
      <div className={`app layout-${layout} orientation-${orientation}${pageVisible ? '' : ' motion-paused'}`}>
        <div className={`pairing-host${densePairing ? ' layout-short pairing-dense' : ''}`}>
          <PairingScreen
            onPreview={startDemo}
            pairing={sync.pairing}
            onPair={sync.pairWithInvite}
            onCancelPairing={sync.cancelPairing}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`app layout-${layout} orientation-${orientation}${pageVisible ? '' : ' motion-paused'}`}>
      {layout !== 'compact' && <Rail tab={tab} attentionCount={counts.attention} onNavigate={navigate} />}

      <div className="app-content">
        <main className="main-area">
          {!isDemo && !online && (
            <div
              className={`connection-banner ${sync.connection.phase === 'error' ? 'banner-error' : 'banner-info'}`}
              role="status"
            >
              {sync.connection.error ?? connectionLabel(sync.connection.phase)}
            </div>
          )}

          {tab === 'settings' ? (
            <SettingsPage
              page={settingsPage}
              mode={isDemo ? 'demo' : 'real'}
              prefs={prefs}
              orientation={orientation}
              hostName={hostName}
              host={activeHost}
              connection={sync.connection}
              permission={sync.permission}
              standbySupported={standbyAvailable && !isDemo}
              screenAwakeSupported={screenAwakeAvailable}
              onPrefsChange={setPrefs}
              onStandbyChange={(next) => {
                void handleStandbyChange(next);
              }}
              onOrientationChange={setOrientation}
              onOpenOrientation={() => setSettingsPage('orientation')}
              onBackFromOrientation={() => setSettingsPage('root')}
              onRequestPermission={() => {
                void sync.requestPermission();
              }}
              onResetDemo={resetDemo}
              onLeaveDemo={leaveDemo}
              onDisconnect={handleDisconnect}
            />
          ) : (
            <SessionsView
              hostName={hostName}
              online={online}
              demo={isDemo}
              board={board}
              counts={counts}
              nowMs={nowMs}
              onDemoEnd={handleDemoEnd}
            />
          )}
        </main>
        {layout === 'compact' && (
          <TabBar tab={tab} onNavigate={navigate} attentionCount={counts.attention} />
        )}
      </div>

      <div className="sr-only" aria-live="polite">
        {tab === 'settings' ? (settingsPage === 'orientation' ? '屏幕方向' : '设置') : '会话'}
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function elapsedLabel(startedAt: string | null, nowMs: number): string {
  if (!startedAt) return '';
  const ms = Date.parse(startedAt);
  if (!Number.isFinite(ms)) return '';
  const minutes = Math.max(0, Math.floor((nowMs - ms) / 60_000));
  if (minutes < 1) return '刚刚开始';
  if (minutes < 60) return `已运行 ${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  return `已运行 ${hours} 小时 ${minutes % 60} 分`;
}

function statusLine(item: SessionBoardItem, nowMs: number): string {
  if (item.status === 'completed') return '已完成';
  if (item.status === 'attention') {
    if (item.session.state === 'waiting_input') return '等待你的确认';
    if (item.session.state === 'error') return '本轮出错，需要你处理';
    return '本轮未完成，需要你处理';
  }
  return elapsedLabel(item.session.started_at, nowMs);
}

function SessionsView({
  hostName,
  online,
  demo,
  board,
  counts,
  nowMs,
  onDemoEnd,
}: {
  hostName: string;
  online: boolean;
  demo: boolean;
  board: SessionBoardItem[];
  counts: Record<SessionStatus, number>;
  nowMs: number;
  onDemoEnd: (sessionId: string, result: SessionResult) => void;
}) {
  const summary = `进行中 ${counts.running} · 需要人工介入 ${counts.attention} · 已完成 ${counts.completed}`;
  const groups: Array<{ status: SessionStatus; items: SessionBoardItem[] }> = [
    { status: 'attention', items: board.filter((item) => item.status === 'attention') },
    { status: 'running', items: board.filter((item) => item.status === 'running') },
    { status: 'completed', items: board.filter((item) => item.status === 'completed') },
  ];

  return (
    <div className="quiet-page">
      <header className="quiet-head">
        <div className="quiet-head-top">
          <h1>会话</h1>
          <span className="quiet-connection">
            <span className={`online-dot ${online ? '' : 'is-offline'}`} aria-hidden="true" />
            {demo ? '演示' : online ? '已连接' : '离线'}
          </span>
        </div>
        <p className="quiet-summary" aria-label={summary}>
          {summary}
        </p>
        {hostName && <p className="quiet-host">{hostName}</p>}
      </header>

      {board.length === 0 ? (
        <div className="quiet-empty">
          <p className="quiet-empty-title">暂无会话</p>
          <p className="quiet-empty-copy">在电脑上开始一个 Agent 会话后，这里会显示它的状态。</p>
        </div>
      ) : (
        <div className="quiet-list" role="list" aria-label="会话状态">
          {groups.map(
            (group) =>
              group.items.length > 0 && (
                <section key={group.status} className={`quiet-group tone-${group.status}`} aria-labelledby={`group-${group.status}`}>
                  <h2 id={`group-${group.status}`} className="quiet-group-title">
                    <span className="quiet-dot" aria-hidden="true" />
                    {STATUS_LABELS[group.status]}
                    <span className="quiet-group-count">{group.items.length}</span>
                  </h2>
                  {group.items.map((item) => (
                    <article key={item.session.session_id} className={`quiet-row is-${item.status}`} role="listitem">
                      <BrandMark agent={item.session.agent} status={item.status} />
                      <div className="quiet-row-main">
                        <div className="quiet-row-copy">
                          <p className="quiet-title">{item.session.title || '未命名会话'}</p>
                          <p className="quiet-line">
                            <span className="quiet-agent">{agentLabel(item.session.agent)}</span>
                            {statusLine(item, nowMs) && (
                              <>
                                <span className="quiet-sep" aria-hidden="true">·</span>
                                <span className="quiet-status">{statusLine(item, nowMs)}</span>
                              </>
                            )}
                          </p>
                        </div>
                        {demo && item.status === 'running' && (
                          <div className="quiet-demo-actions" aria-label="演示：标记本轮结果">
                            {DEMO_END_OPTIONS.map((option) => (
                              <button
                                key={option.result}
                                type="button"
                                className="text-button"
                                onClick={() => onDemoEnd(item.session.session_id, option.result)}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </section>
              ),
          )}
        </div>
      )}
    </div>
  );
}
