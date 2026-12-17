import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ScreenOrientation, SessionResult } from '@agentbell/protocol';
import {
  createDemoData,
  DEFAULT_NOTIFY_PREFS,
  endDemoTurn,
  focusSnapshot,
  notificationCopy,
  otherSessionSummary,
  pickSuggestedSession,
  shouldNotify,
  type DemoData,
  type NotifyPrefs,
} from './model.ts';
import { useLayoutMode, useWindowSize } from './useLayout.ts';
import { Rail, TabBar, type Tab } from './components/Lists.tsx';
import { FocusHome, RecordsList, SessionPicker } from './components/Focus.tsx';
import { SessionDetail, TurnDetail } from './components/Detail.tsx';
import { SettingsPage } from './components/Settings.tsx';
import { PairingScreen } from './components/Pairing.tsx';
import { applyScreenOrientation } from './orientation.ts';
import { readNotificationPermission, requestNotificationPermission, showLocalNotification } from './sync/notify.ts';
import {
  startBackgroundStandby,
  stopBackgroundStandby,
  supportsBackgroundStandby,
} from './sync/standby.ts';
import { connectionLabel, useSync } from './sync/useSync.ts';

const KEYS = {
  prefs: 'agentbell.prefs',
  orientation: 'agentbell.orientation',
  focus: 'agentbell.focus',
} as const;

type View = 'home' | 'picker' | 'records' | 'session' | 'turn' | 'settings';
type TurnOrigin = 'home' | 'records';

interface FocusState {
  initialized: boolean;
  sessionId: string | null;
}

const INITIAL_FOCUS: FocusState = { initialized: false, sessionId: null };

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
    failed: stored.failed ?? DEFAULT_NOTIFY_PREFS.failed,
    aborted: stored.aborted ?? DEFAULT_NOTIFY_PREFS.aborted,
    cancelled: stored.cancelled ?? DEFAULT_NOTIFY_PREFS.cancelled,
    focusedOnly: stored.focusedOnly ?? DEFAULT_NOTIFY_PREFS.focusedOnly,
    backgroundStandby: stored.backgroundStandby ?? DEFAULT_NOTIFY_PREFS.backgroundStandby,
  };
}

function readFocus(): FocusState {
  const stored = readStorage<unknown>(KEYS.focus, null);
  if (stored && typeof stored === 'object') {
    const record = stored as { initialized?: unknown; sessionId?: unknown };
    if (typeof record.initialized === 'boolean') {
      return {
        initialized: record.initialized,
        sessionId: typeof record.sessionId === 'string' ? record.sessionId : null,
      };
    }
  }
  return INITIAL_FOCUS;
}

export default function App() {
  const layout = useLayoutMode();
  const viewport = useWindowSize();
  const densePairing = layout !== 'compact' && viewport.width >= 560 && viewport.height < 560;
  const [prefs, setPrefs] = useState<NotifyPrefs>(readPrefs);
  const standbyAvailable = supportsBackgroundStandby();
  const [orientation, setOrientation] = useState<ScreenOrientation>(() => {
    const stored = readStorage<unknown>(KEYS.orientation, 'system');
    return isOrientation(stored) ? stored : 'system';
  });
  const [demo, setDemo] = useState<DemoData>(() => createDemoData());
  const [focusState, setFocusState] = useState<FocusState>(readFocus);
  const sync = useSync({ prefs, focusSessionId: focusState.sessionId });
  const [view, setView] = useState<View>('home');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selectedTurnId, setSelectedTurnId] = useState<string | null>(null);
  const [turnOrigin, setTurnOrigin] = useState<TurnOrigin>('records');
  const [settingsPage, setSettingsPage] = useState<'root' | 'orientation'>('root');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const isDemo = sync.mode === 'demo';
  const hasHost = isDemo || (sync.mode === 'real' && Boolean(sync.account?.host));
  const activeHost = isDemo ? demo.host : sync.hostInfo;
  const activeSessions = isDemo ? demo.sessions : sync.sessions;
  const activeTurns = isDemo ? demo.turns : sync.turns;
  const hostName = activeHost?.name ?? '';

  const focusSession = useMemo(
    () => activeSessions.find((session) => session.session_id === focusState.sessionId) ?? null,
    [activeSessions, focusState.sessionId],
  );
  const focus = useMemo(
    () => (focusSession ? focusSnapshot(focusSession, activeTurns) : null),
    [focusSession, activeTurns],
  );
  const other = useMemo(
    () => otherSessionSummary(activeSessions, focusState.sessionId),
    [activeSessions, focusState.sessionId],
  );

  useEffect(() => {
    writeStorage(KEYS.prefs, prefs);
  }, [prefs]);

  useEffect(() => {
    writeStorage(KEYS.orientation, orientation);
    void applyScreenOrientation(orientation);
  }, [orientation]);

  useEffect(() => {
    writeStorage(KEYS.focus, focusState);
  }, [focusState]);

  // First run (or after the focused session disappears) quietly picks a single
  // session to follow: running first, then blocked/errored. Ended sessions never
  // re-attract focus on their own.
  useEffect(() => {
    if (!hasHost) return;
    if (!focusState.initialized) {
      if (activeSessions.length === 0) {
        if (isDemo || sync.connection.phase === 'online') {
          setFocusState({ initialized: true, sessionId: null });
        }
        return;
      }
      setFocusState({ initialized: true, sessionId: pickSuggestedSession(activeSessions) });
      return;
    }
    if (focusState.sessionId !== null && focusSession === null) {
      setFocusState({ initialized: true, sessionId: pickSuggestedSession(activeSessions) });
    }
  }, [
    hasHost,
    isDemo,
    activeSessions,
    focusState.initialized,
    focusState.sessionId,
    focusSession,
    sync.connection.phase,
  ]);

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

  function clearFocus(): void {
    setFocusState({ initialized: true, sessionId: null });
  }

  function selectFocus(sessionId: string): void {
    setFocusState({ initialized: true, sessionId });
    setView('home');
  }

  function navigate(tab: Tab): void {
    setView(tab === 'settings' ? 'settings' : 'home');
    setSettingsPage('root');
  }

  function openSession(sessionId: string): void {
    setSelectedSessionId(sessionId);
    setView('session');
  }

  function openTurn(turnId: string, from: TurnOrigin): void {
    setSelectedTurnId(turnId);
    setTurnOrigin(from);
    setView('turn');
  }

  function backFromTurn(): void {
    setView(turnOrigin === 'home' ? 'home' : 'records');
  }

  function startDemo(): void {
    const fresh = createDemoData();
    setDemo(fresh);
    setFocusState({ initialized: false, sessionId: null });
    setView('home');
    setSettingsPage('root');
    sync.enterDemo();
  }

  function resetDemo(): void {
    const fresh = createDemoData();
    setDemo(fresh);
    setFocusState({ initialized: false, sessionId: null });
    setView('home');
    showToast('演示数据已重置');
  }

  function leaveDemo(): void {
    sync.leaveDemo();
    setFocusState({ initialized: false, sessionId: null });
    setView('home');
    setSettingsPage('root');
  }

  function handleDemoEnd(result: SessionResult): void {
    if (!focusSession) {
      showToast('请先选择一个正在运行的会话');
      return;
    }
    const outcome = endDemoTurn(demo.sessions, focusSession.session_id, result);
    const record = outcome.record;
    if (!record) {
      showToast('这个会话当前不可结束');
      return;
    }
    setDemo({ host: demo.host, sessions: outcome.sessions, turns: [record, ...demo.turns] });
    if (!shouldNotify(record, prefs)) return;
    void (async () => {
      const granted = await requestNotificationPermission();
      if (!granted) {
        showToast('未获得系统通知权限，仅更新关注页');
        return;
      }
      const shown = await showLocalNotification(notificationCopy(record));
      if (!shown) showToast('通知未发送，仅更新关注页');
    })();
  }

  function handleDisconnect(): void {
    void sync.disconnect().then(() => {
      setFocusState({ initialized: false, sessionId: null });
      setView('home');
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
      <div className={`app layout-${layout} orientation-${orientation}`}>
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

  const isSecondary = view === 'picker' || view === 'records' || view === 'session' || view === 'turn';
  const showNavigation = !(layout === 'compact' && isSecondary);
  const tab: Tab = view === 'settings' ? 'settings' : 'focus';
  const demoSessionId = focus?.session.session_id ?? null;

  let content: ReactNode;
  if (view === 'settings') {
    content = (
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
    );
  } else if (view === 'picker') {
    content = (
      <SessionPicker
        sessions={activeSessions}
        turns={activeTurns}
        focusId={focusState.sessionId}
        onSelect={selectFocus}
        onBack={() => setView('home')}
      />
    );
  } else if (view === 'records') {
    content = (
      <RecordsList
        turns={activeTurns}
        onSelect={(turnId) => openTurn(turnId, 'records')}
        onBack={() => setView('home')}
      />
    );
  } else if (view === 'session') {
    const selected = activeSessions.find((session) => session.session_id === selectedSessionId) ?? null;
    content = selected ? (
      <SessionDetail session={selected} hostName={hostName} onBack={() => setView('home')} />
    ) : (
      <div className="detail-pane">
        <header className="detail-header">
          <button type="button" className="icon-button" onClick={() => setView('home')} aria-label="返回关注">
            <span aria-hidden="true">‹</span>
          </button>
          <span className="detail-header-label">会话详情</span>
        </header>
        <div className="detail-scroll">
          <div className="detail-inner">
            <h1 className="detail-title">会话已移除</h1>
            <p className="subtle detail-sub">电脑端已不再保留这个会话，结束记录仍会留在结束记录里。</p>
          </div>
        </div>
      </div>
    );
  } else if (view === 'turn') {
    const turn = activeTurns.find((item) => item.event_id === selectedTurnId) ?? null;
    content = turn ? (
      <TurnDetail turn={turn} hostName={hostName} onBack={backFromTurn} />
    ) : (
      <div className="detail-pane">
        <header className="detail-header">
          <button type="button" className="icon-button" onClick={backFromTurn} aria-label="返回">
            <span aria-hidden="true">‹</span>
          </button>
          <span className="detail-header-label">结束记录</span>
        </header>
        <div className="detail-scroll">
          <div className="detail-inner">
            <h1 className="detail-title">记录暂不可用</h1>
            <p className="subtle detail-sub">回到结束记录里选择另一条。</p>
          </div>
        </div>
      </div>
    );
  } else {
    content = (
      <FocusHome
        focus={focus}
        hostName={hostName}
        demo={isDemo}
        connected={isDemo || sync.connection.phase === 'online'}
        otherRunning={other.running}
        otherAttention={other.attention}
        recordCount={activeTurns.length}
        onPick={() => setView('picker')}
        onDetail={openSession}
        onRecord={(turnId) => openTurn(turnId, 'home')}
        onRecords={() => setView('records')}
        onAck={clearFocus}
        onDemoEnd={(result) => {
          if (demoSessionId) handleDemoEnd(result);
        }}
      />
    );
  }

  const showConnectionBanner = !isDemo && sync.connection.phase !== 'online';
  const bannerText = sync.connection.error
    ? sync.connection.error
    : sync.connection.phase === 'reconnecting'
      ? '与电脑的连接已断开，正在重连'
      : connectionLabel(sync.connection.phase);

  const liveLabel: Record<View, string> = {
    home: '关注',
    picker: '选择要关注的会话',
    records: '结束记录',
    session: '会话详情',
    turn: '本轮记录',
    settings: settingsPage === 'orientation' ? '屏幕方向' : '设置',
  };

  return (
    <div className={`app layout-${layout} orientation-${orientation}`}>
      {layout !== 'compact' && <Rail tab={tab} onNavigate={navigate} />}

      <div className="app-content">
        <main className="main-area">
          {showConnectionBanner && (
            <div
              className={`connection-banner ${sync.connection.phase === 'error' ? 'banner-error' : 'banner-info'}`}
              role="status"
            >
              {bannerText}
            </div>
          )}
          {content}
        </main>
        {layout === 'compact' && showNavigation && <TabBar tab={tab} onNavigate={navigate} />}
      </div>

      <div className="sr-only" aria-live="polite">
        {liveLabel[view]}
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
