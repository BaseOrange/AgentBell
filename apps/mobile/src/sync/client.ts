import {
  HostClock,
  LIMITS,
  SnapshotAssembler,
  encodeEnvelope,
  parseEnvelope,
  type Cursor,
  type Envelope,
  type HelloOkPayload,
  type HostInfo,
  type HostPolicy,
  type PairOkPayload,
  type ResyncPayload,
  type SessionRemovedPayload,
  type SessionUpsertPayload,
  type SessionView,
  type SnapshotBeginPayload,
  type SnapshotChunkPayload,
  type SnapshotEndPayload,
  type SnapshotGetPayload,
  type TurnEndedPayload,
  type TurnRecord,
  type PolicyUpdatedPayload,
  type ErrorPayload,
  type AckPayload,
  type HelloPayload,
  type PairRequestPayload,
} from '@agentbell/protocol';
import { inviteEndpoint, type LanEndpoint, type PairInvite } from './invite.ts';
import type { Transport, TransportClose } from './transport.ts';

export type ConnectionPhase = 'idle' | 'connecting' | 'syncing' | 'online' | 'reconnecting' | 'error';

export interface ConnectionState {
  phase: ConnectionPhase;
  error: string | null;
  lastSyncAt: string | null;
}

export interface DeviceDescriptor {
  name: string;
  platform: 'android' | 'ios';
  app_version: string;
}

export interface SavedHost {
  host: HostInfo;
  endpoint: LanEndpoint;
  policy: HostPolicy;
  cursor: Cursor | null;
  sessions: SessionView[];
  turns: TurnRecord[];
  notified: string[];
  paired_at: string;
}

export interface AccountState {
  device_id: string;
  token: string;
  host: SavedHost | null;
}

export interface SyncClientOptions {
  createTransport: (endpoint: LanEndpoint) => Transport;
  device: DeviceDescriptor;
  now?: () => number;
  ackDelayMs?: number;
  pingIntervalMs?: number;
  handshakeTimeoutMs?: number;
  onAccount?: (account: AccountState) => void;
  onConnection?: (connection: ConnectionState) => void;
  onTurnEnded?: (record: TurnRecord) => void | Promise<void>;
  onNotice?: (message: string) => void;
}

type ConnectionContext = 'pair' | 'reconnect';

const RECONNECT_DELAYS = [1000, 2000, 4000, 8000, 16000, 30000];

function unrefTimer(timer: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>): void {
  (timer as unknown as { unref?: () => void }).unref?.();
}

function addUnique<T>(items: T[], next: T, key: (item: T) => string): T[] {
  const id = key(next);
  const index = items.findIndex((item) => key(item) === id);
  if (index === -1) return [...items, next];
  const copy = items.slice();
  copy[index] = next;
  return copy;
}

function sortTurns(items: TurnRecord[]): TurnRecord[] {
  return [...items].sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));
}

export function describeFailure(reason: string): string {
  if (/[\u4e00-\u9fff]/.test(reason)) return reason;
  if (/fingerprint/i.test(reason)) return '证书指纹不一致，已停止连接';
  if (/timeout|timed out/i.test(reason)) return '连接超时，请确认电脑端 AgentBell 正在运行';
  if (/refused|unreachable|connect|network|dns|route/i.test(reason)) {
    return '连接失败，请确认手机与电脑在同一网络、电脑端服务已启动';
  }
  return '连接已断开';
}

export function describeErrorCode(code: string, message: string): string {
  switch (code) {
    case 'PAIR_WINDOW_CLOSED':
      return '配对窗口已关闭，请在电脑上重新生成配对链接';
    case 'PAIR_FAILED':
      return '配对失败，请重新生成配对链接后再试';
    case 'PAIR_LOCKED':
      return '尝试次数过多，请稍后在电脑上重新生成配对链接';
    case 'PAIRING_REQUIRED':
      return '这组配对信息已被使用，请重新生成配对链接';
    case 'NOT_AUTHENTICATED':
      return '设备凭证已失效，请移除配对后重新连接';
    case 'UNSUPPORTED_VERSION':
      return '电脑端协议版本不兼容，请升级两端 AgentBell';
    case 'PAYLOAD_TOO_LARGE':
    case 'BAD_REQUEST':
      return '配对信息不正确，请重新复制电脑端显示的链接';
    default:
      return message.length > 0 && message.length <= 120 ? message : '电脑端返回了错误，请稍后重试';
  }
}

/**
 * Phone-side protocol state machine for the LAN link.
 * It owns the persisted projection: pairing, hello, snapshot, sequenced
 * increments, acks, heartbeat-based clock correction and reconnect.
 */
export class SyncClient {
  private state: AccountState | null;
  private connection: ConnectionState = { phase: 'idle', error: null, lastSyncAt: null };
  private transport: Transport | null = null;
  private context: ConnectionContext | null = null;
  private pendingInvite: PairInvite | null = null;
  private desiredOnline = false;
  private foreground = true;
  private backgroundStandby = false;
  private disposed = false;
  private authenticated = false;
  private clock = new HostClock();
  private assembler = new SnapshotAssembler();
  private snapshot: { epoch: number; headSeq: number; chunkBytes: number } | null = null;
  private deferred: Envelope[] = [];
  private pendingAckEpoch: number | null = null;
  private pendingAckSeq: number | null = null;
  private pendingAckCount = 0;
  private ackTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private handshakeTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private inbox: Array<{ transport: Transport; envelope: Envelope }> = [];
  private holdingInbox = false;
  private lastPingSentAt: number | null = null;
  private retryIndex = 0;
  private now: () => number;
  private ackDelayMs: number;
  private pingIntervalMs: number;
  private handshakeTimeoutMs: number;
  private readonly options: SyncClientOptions;

  constructor(options: SyncClientOptions, initial: AccountState | null = null) {
    this.options = options;
    this.now = options.now ?? (() => Date.now());
    this.ackDelayMs = options.ackDelayMs ?? 2000;
    this.pingIntervalMs = options.pingIntervalMs ?? LIMITS.lanHeartbeatMs;
    this.handshakeTimeoutMs = options.handshakeTimeoutMs ?? 15_000;
    this.state = initial ? structuredClone(initial) : null;
  }

  get account(): AccountState | null {
    return this.state;
  }

  get connectionState(): ConnectionState {
    return { ...this.connection };
  }

  get hostClock(): HostClock {
    return this.clock;
  }

  private publishAccount(): void {
    const current = this.state;
    if (!current) return;
    const host = current.host;
    this.options.onAccount?.({
      device_id: current.device_id,
      token: current.token,
      host: host
        ? {
            ...host,
            host: { ...host.host },
            endpoint: { ...host.endpoint },
            policy: { ...host.policy },
            cursor: host.cursor ? { ...host.cursor } : null,
            sessions: [...host.sessions],
            turns: [...host.turns],
            notified: [...host.notified],
          }
        : null,
    });
  }

  private publishConnection(): void {
    this.options.onConnection?.({ ...this.connection });
  }

  private setConnection(phase: ConnectionPhase, error: string | null = null): void {
    this.connection = { ...this.connection, phase, error };
    this.publishConnection();
  }

  /**
   * `backgroundStandby` means Android's explicit "keep the current connection
   * while hidden" mode. It may keep an established LAN link alive, but unlike
   * foreground it never starts or retries a connection.
   */
  setForeground(foreground: boolean, backgroundStandby = false): void {
    if (this.disposed) return;
    if (this.foreground === foreground && this.backgroundStandby === backgroundStandby) return;
    this.foreground = foreground;
    this.backgroundStandby = backgroundStandby;
    if (!foreground && !backgroundStandby) {
      this.desiredOnline = false;
      this.closeTransport();
      this.clearTimers();
      if (this.connection.phase !== 'error') this.setConnection('idle');
      return;
    }
    if (!foreground) {
      // Hidden with standby allowed: keep the existing transport and its
      // heartbeat, but do not open a new socket or keep a retry timer running.
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (!this.transport && this.connection.phase !== 'error') this.setConnection('idle');
      return;
    }
    this.desiredOnline = true;
    this.retryIndex = 0;
    if (this.state?.host && !this.transport) this.connect();
  }

  async pair(invite: PairInvite): Promise<void> {
    if (this.disposed) return;
    this.desiredOnline = true;
    this.retryIndex = 0;
    this.closeTransport();
    this.clearTimers();
    this.resetConnectionState();
    this.pendingInvite = invite;
    this.context = 'pair';
    this.setConnection('connecting');
    this.openTransport(inviteEndpoint(invite));
  }

  connect(): void {
    if (this.disposed || !this.foreground || !this.desiredOnline) return;
    const saved = this.state?.host;
    if (!saved) return;
    this.closeTransport();
    this.clearTimers();
    this.resetConnectionState();
    this.context = 'reconnect';
    this.pendingInvite = null;
    this.setConnection(this.retryIndex > 0 ? 'reconnecting' : 'connecting');
    this.openTransport(saved.endpoint);
  }

  async unpair(): Promise<void> {
    const saved = this.state?.host;
    this.desiredOnline = false;
    if (saved && this.transport && this.authenticated) {
      try {
        this.send('unpair', { device_id: this.state?.device_id ?? '' });
        await new Promise((resolve) => setTimeout(resolve, 250));
      } catch {
        // Local removal still proceeds when the host is offline.
      }
    }
    this.closeTransport();
    this.clearTimers();
    this.state = null;
    this.authenticated = false;
    this.context = null;
    this.pendingInvite = null;
    this.resetConnectionState();
    this.setConnection('idle');
    this.publishAccount();
  }

  /** Marks a record as already notified; keeps the list bounded per docs/05. */
  markNotified(eventId: string): void {
    const saved = this.state?.host;
    if (!saved || saved.notified.includes(eventId)) return;
    saved.notified = [...saved.notified, eventId].slice(-LIMITS.notifiedEntries);
    this.publishAccount();
  }

  flushAck(): void {
    if (this.ackTimer) {
      clearTimeout(this.ackTimer);
      this.ackTimer = null;
    }
    const saved = this.state?.host;
    if (!saved || this.pendingAckEpoch === null || this.pendingAckSeq === null || !this.transport) return;
    const payload: AckPayload = { epoch: this.pendingAckEpoch, seq: this.pendingAckSeq };
    this.pendingAckEpoch = null;
    this.pendingAckSeq = null;
    this.pendingAckCount = 0;
    this.send('ack', payload);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.desiredOnline = false;
    this.closeTransport();
    this.clearTimers();
  }

  private resetConnectionState(): void {
    this.authenticated = false;
    this.snapshot = null;
    this.deferred = [];
    this.assembler = new SnapshotAssembler(() => this.now());
    this.pendingAckEpoch = null;
    this.pendingAckSeq = null;
    this.pendingAckCount = 0;
    this.lastPingSentAt = null;
    this.clock.reset();
  }

  private openTransport(endpoint: LanEndpoint): void {
    let transport: Transport;
    try {
      transport = this.options.createTransport(endpoint);
    } catch (error) {
      this.context = null;
      this.pendingInvite = null;
      this.setConnection('error', error instanceof Error ? error.message : '当前环境不支持 LAN 传输');
      return;
    }
    this.transport = transport;
    transport.onOpen(() => {
      if (this.transport !== transport) return;
      this.onOpen(transport);
    });
    transport.onMessage((text) => {
      this.enqueueMessage(transport, text);
    });
    transport.onClose((close) => {
      if (this.transport !== transport) return;
      this.onTransportClose(close);
    });
    transport.start();
  }

  /**
   * Fast envelopes are dispatched synchronously (pair/hello handshakes must
   * keep their ordering guarantees). Only snapshot.end is async because the
   * assembled bytes are verified with WebCrypto; messages that arrive while it
   * is being verified are queued and replayed in order afterwards.
   */
  private enqueueMessage(transport: Transport, text: string): void {
    let envelope: Envelope;
    try {
      envelope = parseEnvelope(text, { maxBytes: LIMITS.lanMessageBytes });
    } catch (error) {
      if (this.transport === transport) {
        this.protocolFailure(error instanceof Error ? error : new Error('invalid message'));
      }
      return;
    }
    if (this.holdingInbox) {
      this.inbox.push({ transport, envelope });
      return;
    }
    if (envelope.type === 'snapshot.end') {
      this.holdingInbox = true;
      this.dispatchHeld(transport, envelope);
      return;
    }
    if (this.transport !== transport) return;
    void this.handleEnvelope(envelope).catch((error: unknown) => {
      if (this.transport !== transport) return;
      this.protocolFailure(new Error(error instanceof Error ? error.message : String(error)));
    });
  }

  private dispatchHeld(transport: Transport, envelope: Envelope): void {
    if (this.transport !== transport) {
      this.drainInbox();
      return;
    }
    this.handleEnvelope(envelope).then(
      () => this.drainInbox(),
      (error: unknown) => {
        this.protocolFailure(new Error(error instanceof Error ? error.message : String(error)));
        this.drainInbox();
      },
    );
  }

  private drainInbox(): void {
    while (this.inbox.length > 0) {
      const next = this.inbox[0];
      if (!next) break;
      if (this.transport !== next.transport) {
        this.inbox.shift();
        continue;
      }
      this.inbox.shift();
      this.dispatchHeld(next.transport, next.envelope);
      return;
    }
    this.holdingInbox = false;
  }

  private onOpen(transport: Transport): void {
    if (this.transport !== transport) return;
    if (this.context === 'pair' && this.pendingInvite) {
      const invite = this.pendingInvite;
      const payload: PairRequestPayload = {
        pairing_id: invite.pairingId,
        method: 'qr',
        secret: invite.secret,
        device: { ...this.options.device },
      };
      this.send('pair.request', payload);
      this.armHandshakeTimeout('配对请求超时，请在电脑上重新生成配对链接');
      return;
    }
    const saved = this.state?.host;
    if (!saved) return;
    this.sendHello();
  }

  private sendHello(): void {
    const saved = this.state?.host;
    const state = this.state;
    if (!saved || !state) return;
    const payload: HelloPayload = {
      device_id: state.device_id,
      token: state.token,
      link: 'lan',
      app_version: this.options.device.app_version,
    };
    if (saved.cursor) payload.cursor = { ...saved.cursor };
    this.send('hello', payload);
    this.armHandshakeTimeout('握手超时，正在重试连接');
  }

  private send(type: string, payload: unknown): void {
    if (!this.transport) return;
    this.transport.send(encodeEnvelope(type, payload));
  }

  private armHandshakeTimeout(message: string): void {
    if (this.handshakeTimer) clearTimeout(this.handshakeTimer);
    this.handshakeTimer = setTimeout(() => {
      this.handshakeTimer = null;
      this.protocolFailure(new Error(message));
    }, this.handshakeTimeoutMs);
    unrefTimer(this.handshakeTimer);
  }

  private clearHandshakeTimer(): void {
    if (this.handshakeTimer) {
      clearTimeout(this.handshakeTimer);
      this.handshakeTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearHandshakeTimer();
    if (this.ackTimer) {
      clearTimeout(this.ackTimer);
      this.ackTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeTransport(): void {
    const transport = this.transport;
    this.transport = null;
    if (transport) transport.close();
  }

  private protocolFailure(error: Error): void {
    if (this.context === 'pair') {
      this.pendingInvite = null;
      this.context = null;
      this.closeTransport();
      this.clearTimers();
      this.setConnection('error', describeFailure(error.message));
      return;
    }
    this.closeTransport();
    this.clearTimers();
    this.authenticated = false;
    this.scheduleReconnect(describeFailure(error.message));
  }

  private onTransportClose(close: TransportClose): void {
    this.transport = null;
    this.clearTimers();
    this.authenticated = false;
    const message = describeFailure(close.reason);
    if (this.context === 'pair') {
      this.pendingInvite = null;
      this.context = null;
      this.setConnection('error', message);
      return;
    }
    if (this.connection.phase === 'error') return;
    this.scheduleReconnect(message);
  }

  private scheduleReconnect(reason: string): void {
    if (this.disposed || !this.desiredOnline || !this.foreground || !this.state?.host) {
      this.setConnection('idle');
      return;
    }
    if (this.reconnectTimer) return;
    const delay = RECONNECT_DELAYS[Math.min(this.retryIndex, RECONNECT_DELAYS.length - 1)] ?? 30_000;
    this.retryIndex += 1;
    this.context = 'reconnect';
    this.snapshot = null;
    this.deferred = [];
    this.setConnection('reconnecting', reason);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.disposed || !this.desiredOnline || !this.foreground) return;
      this.connect();
    }, delay);
    unrefTimer(this.reconnectTimer);
  }

  private armPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (!this.transport || !this.authenticated) return;
      this.lastPingSentAt = this.now();
      this.send('ping', {});
    }, this.pingIntervalMs);
    unrefTimer(this.pingTimer);
  }

  private async handleEnvelope(envelope: Envelope): Promise<void> {
    const payload = envelope.payload as Record<string, unknown>;
    switch (envelope.type) {
      case 'pair.ok':
        this.onPairOk(payload as unknown as PairOkPayload);
        return;
      case 'hello.ok':
        this.onHelloOk(payload as unknown as HelloOkPayload);
        return;
      case 'resync':
        this.onResync(payload as unknown as ResyncPayload);
        return;
      case 'snapshot.begin':
        this.onSnapshotBegin(payload as unknown as SnapshotBeginPayload);
        return;
      case 'snapshot.chunk':
        this.assembler.chunk(payload as unknown as SnapshotChunkPayload);
        return;
      case 'snapshot.end':
        await this.onSnapshotEnd(payload as unknown as SnapshotEndPayload);
        return;
      case 'session.upsert':
      case 'session.removed':
      case 'turn.ended':
      case 'policy.updated':
        if (this.snapshot) {
          this.deferred.push(envelope);
          return;
        }
        this.onIncremental(envelope.type, payload);
        return;
      case 'pong': {
        const hostTime = payload.host_time;
        if (typeof hostTime === 'string') {
          const rtt = this.lastPingSentAt === null ? 0 : Math.max(0, this.now() - this.lastPingSentAt);
          this.lastPingSentAt = null;
          this.clock.onPong(hostTime, this.now(), rtt);
        }
        return;
      }
      case 'error': {
        const error = payload as unknown as ErrorPayload;
        const message = describeErrorCode(error.code, error.message);
        this.closeTransport();
        this.clearTimers();
        this.pendingInvite = null;
        this.context = null;
        this.authenticated = false;
        this.setConnection('error', message);
        return;
      }
      default:
        return;
    }
  }

  private onPairOk(payload: PairOkPayload): void {
    if (this.context !== 'pair' || !this.pendingInvite) return;
    this.state = {
      device_id: payload.device_id,
      token: payload.token,
      host: {
        host: { ...payload.host },
        endpoint: inviteEndpoint(this.pendingInvite),
        policy: { ...payload.policy },
        cursor: null,
        sessions: [],
        turns: [],
        notified: [],
        paired_at: new Date(this.now()).toISOString(),
      },
    };
    this.pendingInvite = null;
    this.context = 'reconnect';
    this.authenticated = false;
    this.publishAccount();
    this.sendHello();
  }

  private onHelloOk(payload: HelloOkPayload): void {
    const saved = this.state?.host;
    if (!saved) return;
    this.clearHandshakeTimer();
    this.authenticated = true;
    saved.host = { ...payload.host };
    saved.policy = { ...payload.policy };
    this.clock.onHelloOk(payload.server_time, this.now());
    this.armPing();
    this.retryIndex = 0;
    const cursor = saved.cursor;
    if (cursor && cursor.epoch === payload.epoch) {
      this.connection = {
        phase: 'online',
        error: null,
        lastSyncAt: new Date(this.now()).toISOString(),
      };
      this.publishConnection();
      this.publishAccount();
      return;
    }
    saved.cursor = null;
    this.setConnection('syncing');
    this.publishAccount();
    this.armHandshakeTimeout('同步超时，正在重试连接');
  }

  private onResync(payload: ResyncPayload): void {
    const saved = this.state?.host;
    if (!saved) return;
    this.snapshot = {
      epoch: payload.epoch,
      headSeq: payload.head_seq,
      chunkBytes: LIMITS.snapshotLanChunkBytes,
    };
    this.assembler = new SnapshotAssembler(() => this.now());
    this.deferred = [];
    this.setConnection('syncing');
    this.armHandshakeTimeout('同步超时，正在重试连接');
    const request: SnapshotGetPayload = {
      epoch: payload.epoch,
      chunk_bytes: LIMITS.snapshotLanChunkBytes,
    };
    this.send('snapshot.get', request);
  }

  private onSnapshotBegin(payload: SnapshotBeginPayload): void {
    if (!this.snapshot) return;
    if (payload.epoch !== this.snapshot.epoch || payload.head_seq !== this.snapshot.headSeq) {
      throw new Error('snapshot boundary mismatch');
    }
    this.assembler.begin(payload);
  }

  private async onSnapshotEnd(payload: SnapshotEndPayload): Promise<void> {
    const snapshot = this.snapshot;
    const saved = this.state?.host;
    if (!snapshot || !saved) return;
    const data = await this.assembler.end(payload);
    // Events that arrived while the snapshot was being verified were queued.
    const deferred = this.deferred;
    this.deferred = [];
    this.snapshot = null;
    saved.sessions = [...data.sessions];
    saved.turns = sortTurns(data.turns);
    saved.cursor = { epoch: snapshot.epoch, seq: snapshot.headSeq };
    this.clearHandshakeTimer();
    this.retryIndex = 0;
    this.connection = {
      phase: 'online',
      error: null,
      lastSyncAt: new Date(this.now()).toISOString(),
    };
    this.publishConnection();
    this.publishAccount();
    for (const envelope of deferred) {
      await this.handleEnvelope(envelope);
    }
  }

  private onIncremental(type: string, payload: Record<string, unknown>): void {
    const saved = this.state?.host;
    if (!saved) return;
    if (type === 'session.upsert') {
      const message = payload as unknown as SessionUpsertPayload;
      if (!this.acceptSeq(message)) return;
      saved.sessions = addUnique(saved.sessions, message.session, (session) => session.session_id);
      this.afterIncremental();
      return;
    }
    if (type === 'session.removed') {
      const message = payload as unknown as SessionRemovedPayload;
      if (!this.acceptSeq(message)) return;
      saved.sessions = saved.sessions.filter((session) => session.session_id !== message.session_id);
      this.afterIncremental();
      return;
    }
    if (type === 'policy.updated') {
      const message = payload as unknown as PolicyUpdatedPayload;
      if (!this.acceptSeq(message)) return;
      saved.policy = { ...message.policy };
      this.afterIncremental();
      return;
    }
    if (type === 'turn.ended') {
      const message = payload as unknown as TurnEndedPayload;
      if (!this.acceptSeq(message)) return;
      const existing = saved.turns.some((turn) => turn.event_id === message.record.event_id);
      if (!existing) {
        saved.turns = sortTurns([message.record, ...saved.turns]);
        this.afterIncremental();
        try {
          void Promise.resolve(this.options.onTurnEnded?.(message.record)).catch(() => undefined);
        } catch {
          // A notification error must not corrupt sync state.
        }
      } else {
        this.afterIncremental();
      }
    }
  }

  private acceptSeq(payload: { epoch: number; seq: number }): boolean {
    const cursor = this.state?.host?.cursor;
    if (!cursor || payload.epoch !== cursor.epoch) {
      this.protocolFailure(new Error('epoch mismatch'));
      return false;
    }
    if (payload.seq <= cursor.seq) return false;
    if (payload.seq !== cursor.seq + 1) {
      this.protocolFailure(new Error('sequence gap'));
      return false;
    }
    cursor.seq = payload.seq;
    return true;
  }

  private afterIncremental(): void {
    const cursor = this.state?.host?.cursor;
    if (!cursor) return;
    this.pendingAckEpoch = cursor.epoch;
    this.pendingAckSeq = cursor.seq;
    this.pendingAckCount += 1;
    if (this.pendingAckCount >= 50) {
      this.flushAck();
      return;
    }
    if (!this.ackTimer) {
      this.ackTimer = setTimeout(() => {
        this.ackTimer = null;
        this.flushAck();
      }, this.ackDelayMs);
      unrefTimer(this.ackTimer);
    }
    this.publishAccount();
  }
}
