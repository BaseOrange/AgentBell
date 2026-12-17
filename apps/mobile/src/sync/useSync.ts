import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildNotificationCopy,
  evaluateNotification,
  type HostInfo,
  type SessionView,
  type TurnRecord,
} from '@agentbell/protocol';
import type { NotifyPrefs } from '../model.ts';
import {
  SyncClient,
  type AccountState,
  type ConnectionPhase,
  type ConnectionState,
  type DeviceDescriptor,
} from './client.ts';
import { InviteError, parsePairInvite, type PairInvite } from './invite.ts';
import {
  readNotificationPermission,
  requestNotificationPermission,
  showLocalNotification,
} from './notify.ts';
import { supportsBackgroundStandby } from './standby.ts';
import { TauriLanTransport, isTauriRuntime } from './transport.ts';

export type SyncMode = 'demo' | 'real';

export interface PairingState {
  phase: 'idle' | 'connecting' | 'error';
  error: string | null;
  invite: PairInvite | null;
}

export interface PairResult {
  ok: boolean;
  error?: string;
}

const MODE_KEY = 'agentbell.syncMode';
const ACCOUNT_KEY = 'agentbell.account';
const LEGACY_PAIRED_KEY = 'agentbell.paired';
const APP_VERSION = '0.2.0';

function writeStored(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is best-effort; pairing already holds the live session in memory.
  }
}

function readAccount(): AccountState | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AccountState;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.device_id !== 'string' || typeof parsed.token !== 'string') return null;
    if (!parsed.host || typeof parsed.host !== 'object') return null;
    if (!parsed.host.host || typeof parsed.host.host.name !== 'string') return null;
    if (!Array.isArray(parsed.host.sessions) || !Array.isArray(parsed.host.turns)) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface BootState {
  mode: SyncMode | null;
  account: AccountState | null;
}

function loadBoot(): BootState {
  let storedMode: unknown = null;
  let legacyPaired = false;
  try {
    const rawMode = localStorage.getItem(MODE_KEY);
    storedMode = rawMode === null ? null : JSON.parse(rawMode);
    legacyPaired = localStorage.getItem(LEGACY_PAIRED_KEY) === 'true';
  } catch {
    // Fall through to an unpaired state.
  }
  if (storedMode === 'demo') return { mode: 'demo', account: null };
  if (storedMode === 'real') {
    const account = readAccount();
    if (account?.host) return { mode: 'real', account };
  }
  if (legacyPaired) return { mode: 'demo', account: null };
  return { mode: null, account: null };
}

function deviceDescriptor(): DeviceDescriptor {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const android = /Android/i.test(ua);
  return {
    name: android ? 'AgentBell Android' : 'AgentBell iPhone',
    platform: android ? 'android' : 'ios',
    app_version: APP_VERSION,
  };
}

const IDLE_PAIRING: PairingState = { phase: 'idle', error: null, invite: null };
const IDLE_CONNECTION: ConnectionState = { phase: 'idle', error: null, lastSyncAt: null };

export function connectionLabel(phase: ConnectionPhase): string {
  switch (phase) {
    case 'online':
      return '在线';
    case 'connecting':
      return '正在连接';
    case 'syncing':
      return '正在同步';
    case 'reconnecting':
      return '正在重连';
    case 'error':
      return '连接异常';
    default:
      return '未连接';
  }
}

export interface SyncApi {
  mode: SyncMode | null;
  account: AccountState | null;
  hostInfo: HostInfo | null;
  sessions: SessionView[];
  turns: TurnRecord[];
  connection: ConnectionState;
  pairing: PairingState;
  permission: boolean | null;
  pairWithInvite: (payload: string) => Promise<PairResult>;
  cancelPairing: () => void;
  enterDemo: () => void;
  leaveDemo: () => void;
  disconnect: () => Promise<void>;
  requestPermission: () => Promise<boolean>;
}

/**
 * Owns the phone-side LAN client and its persistence. M2 keeps the paired
 * account in local storage; release builds move the token to Keychain/Keystore.
 */
export function useSync({
  prefs,
  focusSessionId,
}: {
  prefs: NotifyPrefs;
  focusSessionId: string | null;
}): SyncApi {
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const focusSessionIdRef = useRef<string | null>(focusSessionId);
  focusSessionIdRef.current = focusSessionId;

  const bootRef = useRef<BootState | null>(null);
  if (bootRef.current === null) bootRef.current = loadBoot();
  const boot = bootRef.current;

  const [mode, setMode] = useState<SyncMode | null>(boot.mode);
  const [account, setAccount] = useState<AccountState | null>(boot.account);
  const [connection, setConnection] = useState<ConnectionState>(IDLE_CONNECTION);
  const [pairing, setPairing] = useState<PairingState>(IDLE_PAIRING);
  const [permission, setPermission] = useState<boolean | null>(null);

  const modeRef = useRef<SyncMode | null>(mode);
  modeRef.current = mode;
  const accountRef = useRef<AccountState | null>(account);
  accountRef.current = account;
  const pairingRef = useRef<PairingState>(pairing);
  pairingRef.current = pairing;
  const permissionRef = useRef<boolean | null>(permission);
  permissionRef.current = permission;
  const clientRef = useRef<SyncClient | null>(null);

  useEffect(() => {
    let active = true;
    let client: SyncClient | null = null;

    const onAccount = (next: AccountState): void => {
      if (!active) return;
      accountRef.current = next;
      setAccount(next);
      writeStored(ACCOUNT_KEY, next);
      if (next.host) {
        if (modeRef.current !== 'real') {
          modeRef.current = 'real';
          setMode('real');
          writeStored(MODE_KEY, 'real');
          try {
            localStorage.removeItem(LEGACY_PAIRED_KEY);
          } catch {
            // ignore
          }
        }
        if (pairingRef.current.phase !== 'idle') {
          pairingRef.current = IDLE_PAIRING;
          setPairing(IDLE_PAIRING);
        }
      }
    };

    const onConnection = (next: ConnectionState): void => {
      if (!active) return;
      setConnection(next);
      if (
        !accountRef.current?.host &&
        pairingRef.current.phase === 'connecting' &&
        next.phase === 'error'
      ) {
        const failed: PairingState = {
          ...pairingRef.current,
          phase: 'error',
          error: next.error ?? '配对失败，请检查配对链接与局域网连接',
        };
        pairingRef.current = failed;
        setPairing(failed);
      }
    };

    const onTurnEnded = async (record: TurnRecord): Promise<void> => {
      const activeClient = client;
      const activeAccount = activeClient?.account;
      const saved = activeAccount?.host;
      if (!activeClient || !saved) return;
      const currentPrefs = prefsRef.current;
      // Focus mode: other sessions stay silent in the notification tray. Their
      // records are still synced and available under "结束记录".
      if (currentPrefs.focusedOnly && focusSessionIdRef.current !== record.session_id) return;
      const granted = await readNotificationPermission();
      if (!active) return;
      permissionRef.current = granted;
      setPermission(granted);
      const verdict = evaluateNotification({
        result: record.result,
        foreground: document.visibilityState === 'visible',
        notificationsEnabled: true,
        permissionGranted: granted,
        muted: false,
        allowCompleted: currentPrefs.completed,
        allowFailed: currentPrefs.failed,
        allowCancelled: currentPrefs.cancelled,
        allowAborted: currentPrefs.aborted,
        hostPolicy: saved.policy,
        occurredAt: record.occurred_at,
        phoneNowMs: Date.now(),
        clock: activeClient.hostClock,
        alreadyNotified: saved.notified.includes(record.event_id),
      });
      if (!verdict.eligible) return;
      const sent = await showLocalNotification(
        buildNotificationCopy({
          sessionTitle: record.session_title,
          result: record.result,
          durationMs: record.duration_ms,
        }),
      );
      if (sent) activeClient.markNotified(record.event_id);
    };

    client = new SyncClient(
      {
        createTransport: (endpoint) => new TauriLanTransport(endpoint),
        device: deviceDescriptor(),
        onAccount,
        onConnection,
        onTurnEnded,
      },
      boot.account,
    );
    clientRef.current = client;

    const syncForeground = (): void => {
      client?.setForeground(
        document.visibilityState === 'visible',
        prefsRef.current.backgroundStandby &&
          modeRef.current === 'real' &&
          supportsBackgroundStandby(),
      );
    };
    // SyncClient starts with foreground=true; flip it through the real state once
    // so a persisted real pairing connects immediately on launch.
    client.setForeground(false);
    syncForeground();
    document.addEventListener('visibilitychange', syncForeground);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', syncForeground);
      client?.dispose();
      if (clientRef.current === client) clientRef.current = null;
    };
    // The client is a process-lifetime singleton; props are read through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    clientRef.current?.setForeground(
      document.visibilityState === 'visible',
      prefs.backgroundStandby && mode === 'real' && supportsBackgroundStandby(),
    );
  }, [prefs.backgroundStandby, mode]);

  useEffect(() => {
    if (mode !== 'real' || !account?.host) return;
    let cancelled = false;
    const refresh = async (ask: boolean): Promise<void> => {
      const granted = ask
        ? await requestNotificationPermission()
        : await readNotificationPermission();
      if (cancelled) return;
      permissionRef.current = granted;
      setPermission(granted);
    };
    if (document.visibilityState === 'visible') void refresh(true);
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') void refresh(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mode, account?.device_id]);

  const pairWithInvite = useCallback(async (payload: string): Promise<PairResult> => {
    const client = clientRef.current;
    if (!client) return { ok: false, error: '连接组件尚未就绪，请重试' };
    let invite: PairInvite;
    try {
      invite = parsePairInvite(payload);
    } catch (error) {
      return {
        ok: false,
        error: error instanceof InviteError ? error.message : '配对链接格式不正确',
      };
    }
    const next: PairingState = { phase: 'connecting', error: null, invite };
    pairingRef.current = next;
    setPairing(next);
    try {
      await client.pair(invite);
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : '配对失败，请重试';
      const failed: PairingState = { phase: 'error', error: message, invite };
      pairingRef.current = failed;
      setPairing(failed);
      return { ok: false, error: message };
    }
  }, []);

  const cancelPairing = useCallback((): void => {
    const client = clientRef.current;
    if (client) {
      client.setForeground(false);
      if (document.visibilityState === 'visible') client.setForeground(true);
    }
    pairingRef.current = IDLE_PAIRING;
    setPairing(IDLE_PAIRING);
    if (!accountRef.current?.host) {
      modeRef.current = null;
      setMode(null);
      writeStored(MODE_KEY, null);
    }
  }, []);

  const enterDemo = useCallback((): void => {
    const client = clientRef.current;
    if (client?.account) void client.unpair();
    try {
      localStorage.removeItem(ACCOUNT_KEY);
      localStorage.removeItem(LEGACY_PAIRED_KEY);
    } catch {
      // ignore
    }
    accountRef.current = null;
    setAccount(null);
    modeRef.current = 'demo';
    setMode('demo');
    writeStored(MODE_KEY, 'demo');
    pairingRef.current = IDLE_PAIRING;
    setPairing(IDLE_PAIRING);
    setConnection(IDLE_CONNECTION);
  }, []);

  const leaveDemo = useCallback((): void => {
    modeRef.current = null;
    setMode(null);
    writeStored(MODE_KEY, null);
    try {
      localStorage.removeItem(LEGACY_PAIRED_KEY);
    } catch {
      // ignore
    }
  }, []);

  const disconnect = useCallback(async (): Promise<void> => {
    const client = clientRef.current;
    if (client) await client.unpair();
    try {
      localStorage.removeItem(ACCOUNT_KEY);
      localStorage.removeItem(MODE_KEY);
      localStorage.removeItem(LEGACY_PAIRED_KEY);
    } catch {
      // ignore
    }
    accountRef.current = null;
    setAccount(null);
    modeRef.current = null;
    setMode(null);
    pairingRef.current = IDLE_PAIRING;
    setPairing(IDLE_PAIRING);
    setConnection(IDLE_CONNECTION);
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    const granted = await requestNotificationPermission();
    permissionRef.current = granted;
    setPermission(granted);
    return granted;
  }, []);

  const pairedHost = mode === 'real' ? account?.host ?? null : null;
  return {
    mode,
    account,
    hostInfo: pairedHost?.host ?? null,
    sessions: pairedHost?.sessions ?? [],
    turns: pairedHost?.turns ?? [],
    connection,
    pairing,
    permission,
    pairWithInvite,
    cancelPairing,
    enterDemo,
    leaveDemo,
    disconnect,
    requestPermission,
  };
}
