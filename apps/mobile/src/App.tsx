import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ScreenOrientation, SessionResult } from '@agentbell/protocol';
import {
  createDemoData,
  DEFAULT_NOTIFY_PREFS,
  endDemoTurn,
  notificationCopy,
  shouldNotify,
  type DemoData,
  type NotifyPrefs,
} from './model.ts';
import { useLayoutMode, useWindowSize } from './useLayout.ts';
import { DetailPlaceholder, InboxList, Rail, SessionList, TabBar, type Section } from './components/Lists.tsx';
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
  read: 'agentbell.readTurns',
} as const;

type DetailTarget =
  | { type: 'session'; sessionId: string }
  | { type: 'turn'; turnId: string; from: 'sessions' | 'inbox' };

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
    backgroundStandby: stored.backgroundStandby ?? DEFAULT_NOTIFY_PREFS.backgroundStandby,
  };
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
  const sync = useSync({ prefs });
  const [section, setSection] = useState<Section>('sessions');
  const [detail, setDetail] = useState<DetailTarget | null>(null);
  const [settingsPage, setSettingsPage] = useState<'root' | 'orientation'>('root');
  const [toast, setToast] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    const saved = readStorage<unknown>(KEYS.read, null);
    if (Array.isArray(saved)) return new Set(saved.filter((value): value is string => typeof value === 'string'));
    return new Set(sync.mode === 'demo' ? demo.turns.slice(2).map((turn) => turn.event_id) : []);
  });
  const toastTimer = useRef<number | null>(null);

  const isDemo = sync.mode === 'demo';
  const hasHost = isDemo || (sync.mode === 'real' && Boolean(sync.account?.host));
  const hasRealHost = sync.mode === 'real' && Boolean(sync.account?.host);
  const activeHost = isDemo ? demo.host : sync.hostInfo;
  const activeSessions = isDemo ? demo.sessions : sync.sessions;
  const activeTurns = isDemo ? demo.turns : sync.turns;
  const hostName = activeHost?.name ?? '';
  const unreadIds = useMemo(
    () => new Set(activeTurns.filter((turn) => !readIds.has(turn.event_id)).map((turn) => turn.event_id)),
    [activeTurns, readIds],
  );

  useEffect(() => {
    writeStorage(KEYS.prefs, prefs);
  }, [prefs]);

  useEffect(() => {
    writeStorage(KEYS.orientation, orientation);
    void applyScreenOrientation(orientation);
  }, [orientation]);

  useEffect(() => {
    writeStorage(KEYS.read, [...readIds]);
  }, [readIds]);

  useEffect(() => {
    if (!standbyAvailable) return;
    let cancelled = false;
    const shouldRun = prefs.backgroundStandby && hasRealHost;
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
  }, [prefs.backgroundStandby, hasRealHost, standbyAvailable]);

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

  function markRead(ids: string[]): void {
    if (ids.length === 0) return;
    setReadIds((current) => {
      if (ids.every((id) => current.has(id))) return current;
      const next = new Set(current);
      for (const id of ids) next.add(id);
      return next;
    });
  }

  function navigate(next: Section): void {
    setSection(next);
    setDetail(null);
    setSettingsPage('root');
  }

  function openSession(sessionId: string): void {
    setDetail({ type: 'session', sessionId });
  }

  function openTurn(turnId: string, from: 'inbox' | 'sessions'): void {
    markRead([turnId]);
    setDetail({ type: 'turn', turnId, from });
  }

  function goBack(): void {
    if (detail?.type === 'turn' && detail.from === 'inbox') setSection('inbox');
    setDetail(null);
  }

  function startDemo(): void {
    const fresh = createDemoData();
    setDemo(fresh);
    setReadIds(new Set(fresh.turns.slice(2).map((turn) => turn.event_id)));
    setSection('sessions');
    setDetail(null);
    setSettingsPage('root');
    sync.enterDemo();
  }

  function resetDemo(): void {
    const fresh = createDemoData();
    setDemo(fresh);
    setReadIds(new Set(fresh.turns.slice(2).map((turn) => turn.event_id)));
    setSection('sessions');
    setDetail(null);
    showToast('演示数据已重置');
  }

  function leaveDemo(): void {
    sync.leaveDemo();
    setSection('sessions');
    setDetail(null);
    setSettingsPage('root');
  }

  function handleDemoEnd(sessionId: string, result: SessionResult): void {
    const outcome = endDemoTurn(demo.sessions, sessionId, result);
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
        showToast('未获得系统通知权限，仅更新收件箱');
        return;
      }
      const shown = await showLocalNotification(notificationCopy(record));
      if (!shown) showToast('通知未发送，仅更新收件箱');
    })();
  }

  function handleDisconnect(): void {
    void sync.disconnect().then(() => {
      setSection('sessions');
      setDetail(null);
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

  const showNavigation = !(layout === 'compact' && detail !== null);
  const selectedSession = detail?.type === 'session'
    ? activeSessions.find((session) => session.session_id === detail.sessionId) ?? null
    : null;

  let detailPane: ReactNode;
  if (detail === null) {
    detailPane = <DetailPlaceholder kind={section === 'inbox' ? 'turn' : 'session'} />;
  } else if (detail.type === 'session') {
    detailPane = selectedSession ? (
      <SessionDetail
        session={selectedSession}
        hostName={hostName}
        onBack={goBack}
        onDemoEnd={isDemo ? (result) => handleDemoEnd(detail.sessionId, result) : undefined}
      />
    ) : (
      <div className="detail-pane">
        <header className="detail-header">
          <button type="button" className="icon-button" onClick={goBack} aria-label="返回列表">
            <span aria-hidden="true">‹</span>
          </button>
          <span className="detail-header-label">会话详情</span>
        </header>
        <div className="detail-scroll">
          <div className="detail-inner">
            <h1 className="detail-title">会话已移除</h1>
            <p className="subtle detail-sub">电脑端已不再保留这个会话，结束记录仍会留在收件箱中。</p>
          </div>
        </div>
      </div>
    );
  } else {
    const turn = activeTurns.find((item) => item.event_id === detail.turnId) ?? null;
    detailPane = turn ? (
      <TurnDetail turn={turn} hostName={hostName} onBack={goBack} />
    ) : (
      <div className="detail-pane">
        <header className="detail-header">
          <button type="button" className="icon-button" onClick={goBack} aria-label="返回列表">
            <span aria-hidden="true">‹</span>
          </button>
          <span className="detail-header-label">结束记录</span>
        </header>
        <div className="detail-scroll">
          <div className="detail-inner">
            <h1 className="detail-title">记录暂不可用</h1>
            <p className="subtle detail-sub">请回到列表选择另一条结束记录。</p>
          </div>
        </div>
      </div>
    );
  }

  const masterPane = section === 'inbox' ? (
    <InboxList
      turns={activeTurns}
      hostName={hostName}
      unreadIds={unreadIds}
      selectedId={detail?.type === 'turn' ? detail.turnId : null}
      onSelect={(turnId) => openTurn(turnId, 'inbox')}
      onMarkAllRead={() => markRead(activeTurns.map((turn) => turn.event_id))}
    />
  ) : (
    <SessionList
      sessions={activeSessions}
      hostName={hostName}
      selectedId={detail?.type === 'session' ? detail.sessionId : null}
      onSelect={openSession}
      demo={isDemo}
      connected={isDemo || sync.connection.phase === 'online'}
    />
  );

  const settingsPane = (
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

  let content: ReactNode;
  if (section === 'settings') {
    content = settingsPane;
  } else if (layout === 'split') {
    content = (
      <div className="split">
        <div className="split-master">{masterPane}</div>
        <div className="split-detail">{detailPane}</div>
      </div>
    );
  } else {
    content = detail !== null ? detailPane : masterPane;
  }

  const showConnectionBanner = !isDemo && sync.connection.phase !== 'online';
  const bannerText = sync.connection.error
    ? sync.connection.error
    : sync.connection.phase === 'reconnecting'
      ? '与电脑的连接已断开，正在重连'
      : connectionLabel(sync.connection.phase);

  return (
    <div className={`app layout-${layout} orientation-${orientation}`}>
      {layout !== 'compact' && <Rail section={section} unreadCount={unreadIds.size} onNavigate={navigate} />}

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
        {layout === 'compact' && showNavigation && (
          <TabBar section={section} unreadCount={unreadIds.size} onNavigate={navigate} />
        )}
      </div>

      <div className="sr-only" aria-live="polite">
        {detail ? '正在查看详情' : section === 'inbox' ? '收件箱' : section === 'settings' ? '设置' : '会话'}
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
