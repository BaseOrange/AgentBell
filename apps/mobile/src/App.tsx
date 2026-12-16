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
import { useLayoutMode } from './useLayout.ts';
import { DetailPlaceholder, InboxList, Rail, SessionList, TabBar, type Section } from './components/Lists.tsx';
import { SessionDetail, TurnDetail } from './components/Detail.tsx';
import { SettingsPage } from './components/Settings.tsx';
import { PairingScreen } from './components/Pairing.tsx';

type Detail = { kind: 'session'; id: string } | { kind: 'turn'; id: string };
type SettingsPageId = 'root' | 'orientation';

const KEYS = {
  paired: 'agentbell.paired',
  prefs: 'agentbell.notifyPrefs',
  orientation: 'agentbell.orientation',
  read: 'agentbell.readTurns',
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
    // A full or disabled localStorage must not break the UI.
  }
}

function isOrientation(value: unknown): value is ScreenOrientation {
  return value === 'system' || value === 'portrait' || value === 'landscape';
}

async function deliverNotification(record: Parameters<typeof notificationCopy>[0]): Promise<boolean> {
  const copy = notificationCopy(record);
  const tauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  if (tauri) {
    try {
      const notification = await import('@tauri-apps/plugin-notification');
      let granted = await notification.isPermissionGranted();
      if (!granted) granted = (await notification.requestPermission()) === 'granted';
      if (granted) {
        notification.sendNotification({ title: copy.title, body: copy.body });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }
  if (typeof Notification === 'undefined') return false;
  try {
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') return false;
    new Notification(copy.title, { body: copy.body });
    return true;
  } catch {
    return false;
  }
}

export default function App() {
  const [paired, setPaired] = useState<boolean>(() => readStorage(KEYS.paired, false));
  const [data, setData] = useState<DemoData>(() => createDemoData());
  const [prefs, setPrefs] = useState<NotifyPrefs>(() => ({
    ...DEFAULT_NOTIFY_PREFS,
    ...readStorage<Partial<NotifyPrefs>>(KEYS.prefs, {}),
  }));
  const [orientation, setOrientation] = useState<ScreenOrientation>(() => {
    const stored = readStorage<unknown>(KEYS.orientation, 'system');
    return isOrientation(stored) ? stored : 'system';
  });
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    const stored = readStorage<string[] | null>(KEYS.read, null);
    if (Array.isArray(stored)) return new Set(stored);
    return new Set(data.turns.slice(2).map((turn) => turn.event_id));
  });
  const [section, setSection] = useState<Section>('sessions');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [settingsPage, setSettingsPage] = useState<SettingsPageId>('root');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const layout = useLayoutMode();
  const split = layout === 'split';

  const unreadIds = useMemo(
    () => new Set(data.turns.filter((turn) => !readIds.has(turn.event_id)).map((turn) => turn.event_id)),
    [data.turns, readIds],
  );

  useEffect(() => {
    writeStorage(KEYS.paired, paired);
  }, [paired]);

  useEffect(() => {
    writeStorage(KEYS.prefs, prefs);
  }, [prefs]);

  useEffect(() => {
    writeStorage(KEYS.read, [...readIds]);
  }, [readIds]);

  useEffect(() => {
    writeStorage(KEYS.orientation, orientation);
    document.documentElement.dataset.orientation = orientation;
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('set_screen_orientation', { orientation }))
        .catch(() => undefined);
    }
  }, [orientation]);

  useEffect(
    () => () => {
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  };

  const navigate = (next: Section) => {
    setSection(next);
    setDetail(null);
    setSettingsPage('root');
  };

  const openSession = (id: string) => {
    setSettingsPage('root');
    setDetail({ kind: 'session', id });
  };

  const openTurn = (id: string) => {
    setReadIds((current) => {
      if (current.has(id)) return current;
      const next = new Set(current);
      next.add(id);
      return next;
    });
    setDetail({ kind: 'turn', id });
  };

  const handleDemoEnd = (result: SessionResult) => {
    if (detail?.kind !== 'session') return;
    const targetId = detail.id;
    const { sessions, record } = endDemoTurn(data.sessions, targetId, result);
    if (!record) {
      showToast('当前会话不在运行中');
      return;
    }
    setData((current) => ({ ...current, sessions, turns: [record, ...current.turns] }));
    if (!shouldNotify(record, prefs)) {
      showToast('本轮已结束；按当前提醒设置不通知');
      return;
    }
    void deliverNotification(record).then((delivered) => {
      showToast(delivered ? '本轮已结束，已生成本地通知' : '本轮已结束；当前环境未授权通知');
    });
  };

  const resetDemo = () => {
    const fresh = createDemoData();
    setData(fresh);
    setReadIds(new Set(fresh.turns.slice(2).map((turn) => turn.event_id)));
    setDetail(null);
    showToast('演示数据已重置');
  };

  if (!paired) {
    return (
      <div className={`app layout-${layout} orientation-${orientation}`}>
        <PairingScreen onPreview={() => setPaired(true)} />
      </div>
    );
  }

  const sessionForDetail =
    detail?.kind === 'session' ? data.sessions.find((session) => session.session_id === detail.id) ?? null : null;
  const turnForDetail =
    detail?.kind === 'turn' ? data.turns.find((turn) => turn.event_id === detail.id) ?? null : null;

  const detailPane = (() => {
    if (detail === null) {
      if (!split) return null;
      return <DetailPlaceholder kind={section === 'inbox' ? 'turn' : 'session'} />;
    }
    if (detail.kind === 'session') {
      if (!sessionForDetail) {
        return (
          <div className="detail-pane placeholder-pane">
            <div className="placeholder-inner">
              <p>会话已移除</p>
              <button type="button" className="text-button" onClick={() => setDetail(null)}>
                返回
              </button>
            </div>
          </div>
        );
      }
      return (
        <SessionDetail
          session={sessionForDetail}
          hostName={data.host.name}
          onBack={() => setDetail(null)}
          onDemoEnd={handleDemoEnd}
        />
      );
    }
    if (!turnForDetail) {
      return (
        <div className="detail-pane placeholder-pane">
          <div className="placeholder-inner">
            <p>记录不存在</p>
            <button type="button" className="text-button" onClick={() => setDetail(null)}>
              返回
            </button>
          </div>
        </div>
      );
    }
    return <TurnDetail turn={turnForDetail} hostName={data.host.name} onBack={() => setDetail(null)} />;
  })();

  const masterPane =
    section === 'inbox' ? (
      <InboxList
        turns={data.turns}
        hostName={data.host.name}
        unreadIds={unreadIds}
        selectedId={detail?.kind === 'turn' ? detail.id : null}
        onSelect={openTurn}
        onMarkAllRead={() => setReadIds(new Set(data.turns.map((turn) => turn.event_id)))}
      />
    ) : (
      <SessionList
        sessions={data.sessions}
        hostName={data.host.name}
        selectedId={detail?.kind === 'session' ? detail.id : null}
        onSelect={openSession}
      />
    );

  const settingsPane = (
    <SettingsPage
      page={settingsPage}
      prefs={prefs}
      orientation={orientation}
      hostName={data.host.name}
      onPrefsChange={setPrefs}
      onOrientationChange={(next) => {
        setOrientation(next);
        showToast(`屏幕方向：${next === 'system' ? '跟随系统' : next === 'portrait' ? '竖屏' : '横屏'}`);
      }}
      onOpenOrientation={() => setSettingsPage('orientation')}
      onBackFromOrientation={() => setSettingsPage('root')}
      onResetDemo={resetDemo}
    />
  );

  let content: ReactNode;
  if (section === 'settings') {
    content = settingsPane;
  } else if (split) {
    content = (
      <div className="split">
        <div className="split-master">{masterPane}</div>
        <div className="split-detail">{detailPane}</div>
      </div>
    );
  } else {
    content = detailPane ?? masterPane;
  }

  const showTabBar = layout === 'compact' && detail === null && !(section === 'settings' && settingsPage === 'orientation');
  const showRail = layout !== 'compact';
  const pageAnnouncement =
    section === 'settings'
      ? settingsPage === 'orientation'
        ? '屏幕方向设置'
        : '设置'
      : detail === null
        ? section === 'inbox'
          ? '收件箱列表'
          : '会话列表'
        : detail.kind === 'turn'
          ? '结束记录'
          : '会话详情';

  return (
    <div className={`app layout-${layout} orientation-${orientation}`}>
      {showRail && <Rail section={section} unreadCount={unreadIds.size} onNavigate={navigate} />}
      <div className="app-content">
        <p className="visually-hidden" role="status" aria-live="polite">
          {pageAnnouncement}
        </p>
        <main className="main-area">{content}</main>
        {showTabBar && <TabBar section={section} unreadCount={unreadIds.size} onNavigate={navigate} />}
      </div>
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
