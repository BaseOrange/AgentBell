import { createServer, type Server as HttpsServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import {
  CLOSE_CODES,
  DEFAULT_LAN_PORT,
  LIMITS,
  WS_PATH,
  WS_SUBPROTOCOL,
  ProtocolError,
  deriveBleRoot,
  encodeEnvelope,
  errorEnvelope,
  hexEncode,
  isProtocolError,
  newClaimSecret,
  newDeviceId,
  newDeviceToken,
  newPairingId,
  newSnapshotId,
  parseEnvelope,
  randomHex,
  sha256HexOfText,
  timingSafeEqual,
  utf8,
} from '@agentbell/protocol';
import type {
  AckPayload,
  Envelope,
  HelloPayload,
  PairRequestPayload,
  SnapshotGetPayload,
  SnapshotPayload,
} from '@agentbell/protocol';
import { WebSocketServer, WebSocket } from 'ws';
import { ensureHostCertificate, type HostCertificate } from './cert.ts';
import type { LinkdStore, LoggedEvent } from './store.ts';

export interface PairingWindow {
  pairing_id: string;
  secret: string;
  host_id: string;
  host_name: string;
  expires_at: string;
  lan_host: string;
  lan_port: number;
  fingerprint: string;
  qr_payload: string;
}

export interface LinkdServerOptions {
  store: LinkdStore;
  dataDir: string;
  /** Interface to bind. Defaults to 127.0.0.1; pass a private LAN address in production. */
  host?: string;
  /** Default 47820; 0 lets the OS choose (tests). */
  port?: number;
  now?: () => number;
  enableBle?: boolean;
  /** Optional host or IP advertised in pairing QR codes. */
  advertiseHost?: string;
  logger?: (line: string) => void;
}

interface Connection {
  ws: WebSocket;
  remote: string;
  authenticated: boolean;
  deviceId: string | null;
  sentSeq: number;
  handshakeTimer: NodeJS.Timeout | null;
  queue: Promise<void>;
}

interface ActivePairing {
  window: PairingWindow;
  expiresAtMs: number;
  timer: NodeJS.Timeout;
}

function isPrivateIpv4(address: string): boolean {
  if (address.startsWith('10.') || address.startsWith('192.168.')) return true;
  const second = Number(address.split('.')[1]);
  return address.startsWith('172.') && second >= 16 && second <= 31;
}

/** Pick the first private IPv4 LAN address for pairing advertisements. */
export function pickLanAddress(): string | undefined {
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (!entry.internal && entry.family === 'IPv4' && isPrivateIpv4(entry.address)) return entry.address;
    }
  }
  return undefined;
}

function formatHostForUrl(host: string): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

function toUint8Array(data: unknown): Uint8Array {
  if (Buffer.isBuffer(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Array.isArray(data)) {
    const buffer = Buffer.concat(data as Buffer[]);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }
  return new Uint8Array(0);
}

function cleanDeviceName(value: string): string {
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return Array.from(cleaned).slice(0, LIMITS.deviceName).join('') || 'AgentBell Phone';
}

/**
 * LAN pairing + session server (docs/05 §2, §4, §5). One `agentbell-linkd`
 * instance owns one host identity; the phone verifies the TLS certificate
 * fingerprint out of band before sending any pairing material.
 */
export class LinkdServer {
  private readonly store: LinkdStore;
  private readonly dataDir: string;
  private readonly nowMs: () => number;
  private readonly enableBle: boolean;
  private readonly advertiseHost: string | undefined;
  private readonly logger: (line: string) => void;
  private readonly hostBind: string;
  private readonly portRequested: number;
  private certificate!: HostCertificate;
  private server: HttpsServer | null = null;
  private wss: WebSocketServer | null = null;
  private readonly connections = new Set<Connection>();
  private readonly byDevice = new Map<string, Connection>();
  private activePairing: ActivePairing | null = null;
  private boundPort = 0;

  constructor(options: LinkdServerOptions) {
    this.store = options.store;
    this.dataDir = options.dataDir;
    this.nowMs = options.now ?? (() => Date.now());
    this.enableBle = options.enableBle ?? false;
    this.advertiseHost = options.advertiseHost;
    this.logger = options.logger ?? (() => {});
    this.hostBind = options.host ?? '127.0.0.1';
    this.portRequested = options.port ?? DEFAULT_LAN_PORT;
  }

  get fingerprint(): string {
    return this.certificate.fingerprint;
  }

  get port(): number {
    return this.boundPort;
  }

  get lanHost(): string {
    if (this.advertiseHost) return this.advertiseHost;
    if (this.hostBind === '0.0.0.0' || this.hostBind === '::') return pickLanAddress() ?? '127.0.0.1';
    return this.hostBind;
  }

  get wssUrl(): string {
    return `wss://${formatHostForUrl(this.lanHost)}:${this.boundPort}${WS_PATH}`;
  }

  get pairing(): PairingWindow | null {
    return this.activePairing?.window ?? null;
  }

  onlineDeviceIds(): string[] {
    return [...this.byDevice.keys()];
  }

  async start(): Promise<{ host: string; port: number }> {
    if (this.server) return { host: this.lanHost, port: this.boundPort };
    this.certificate = ensureHostCertificate(this.dataDir, this.store.hostId);
    const httpsServer = createServer({ key: this.certificate.keyPem, cert: this.certificate.certPem }, (_req, res) => {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end('{"error":"not_found"}');
    });
    const wss = new WebSocketServer({
      noServer: true,
      maxPayload: LIMITS.lanMessageBytes,
      handleProtocols: (protocols) => (protocols.has(WS_SUBPROTOCOL) ? WS_SUBPROTOCOL : false),
    });
    httpsServer.on('upgrade', (req, socket, head) => {
      let pathname = '';
      try {
        pathname = new URL(req.url ?? '/', 'https://agentbell.invalid').pathname;
      } catch {
        pathname = '';
      }
      const offered = (req.headers['sec-websocket-protocol'] ?? '').split(',').map((item) => item.trim());
      if (pathname !== WS_PATH || !offered.includes(WS_SUBPROTOCOL)) {
        socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => this.attach(ws, req.socket.remoteAddress ?? 'unknown'));
    });
    this.server = httpsServer;
    this.wss = wss;
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => reject(error);
      httpsServer.once('error', onError);
      httpsServer.listen(this.portRequested, this.hostBind, () => {
        httpsServer.off('error', onError);
        resolve();
      });
    });
    const address = httpsServer.address();
    this.boundPort = typeof address === 'object' && address ? address.port : this.portRequested;
    this.logger(`linkd listening on ${this.hostBind}:${this.boundPort} (WSS ${WS_PATH})`);
    return { host: this.lanHost, port: this.boundPort };
  }

  async stop(): Promise<void> {
    this.closePairing();
    for (const conn of [...this.connections]) conn.ws.terminate();
    this.connections.clear();
    this.byDevice.clear();
    const wss = this.wss;
    this.wss = null;
    const server = this.server;
    this.server = null;
    if (wss) await new Promise<void>((resolve) => wss.close(() => resolve()));
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  /**
   * Open a fresh pairing window. Only the QR claim secret is exposed; the
   * manual-code PAKE suite is a separate follow-up in docs/04 and docs/05.
   */
  async openPairing(options: { ttlMs?: number } = {}): Promise<PairingWindow> {
    this.closePairing();
    const ttlMs = Math.max(50, Math.floor(options.ttlMs ?? LIMITS.pairWindowMs));
    const pairingId = newPairingId();
    const secret = newClaimSecret();
    const expiresAtMs = this.nowMs() + ttlMs;
    this.store.closePendingPairings();
    this.store.createPairing(pairingId, await sha256HexOfText(secret), expiresAtMs);
    const host = this.store.hostInfo();
    const lanHost = this.lanHost;
    const port = this.boundPort || this.portRequested;
    const params = new URLSearchParams({
      v: '1',
      host_id: host.host_id,
      name: host.name,
      pairing_id: pairingId,
      secret,
      lan: `${lanHost}:${port}`,
      fp: this.certificate.fingerprint,
      ble: this.enableBle ? '1' : '0',
    });
    const window: PairingWindow = {
      pairing_id: pairingId,
      secret,
      host_id: host.host_id,
      host_name: host.name,
      expires_at: new Date(expiresAtMs).toISOString(),
      lan_host: lanHost,
      lan_port: port,
      fingerprint: this.certificate.fingerprint,
      qr_payload: `agentbell://pair?${params.toString()}`,
    };
    const timer = setTimeout(() => {
      if (this.activePairing?.window.pairing_id === pairingId) this.closePairing();
    }, ttlMs);
    timer.unref();
    this.activePairing = { window, expiresAtMs, timer };
    return window;
  }

  closePairing(): void {
    const active = this.activePairing;
    this.activePairing = null;
    if (active) clearTimeout(active.timer);
    this.store.closePendingPairings();
  }

  /** Push newly committed host events to every authenticated LAN connection. */
  publish(events: LoggedEvent[]): void {
    if (events.length === 0) return;
    for (const conn of this.connections) {
      if (!conn.authenticated) continue;
      const fresh = events.filter((event) => event.seq > conn.sentSeq);
      for (const event of fresh) this.sendEvent(conn, event);
      if (fresh.length > 0) conn.sentSeq = fresh[fresh.length - 1]!.seq;
    }
  }

  /** Revoke a device and close its active connection (CLI unpair). */
  revokeDevice(deviceId: string): boolean {
    const revoked = this.store.revokeDevice(deviceId);
    const conn = this.byDevice.get(deviceId);
    if (conn) {
      this.byDevice.delete(deviceId);
      this.closeWithCode(conn, CLOSE_CODES.revoked);
    }
    return revoked;
  }

  private closeWithCode(conn: Connection, code: number): void {
    if (conn.ws.readyState === WebSocket.OPEN || conn.ws.readyState === WebSocket.CONNECTING) {
      conn.ws.close(code);
    }
  }

  private attach(ws: WebSocket, remote: string): void {
    const conn: Connection = {
      ws,
      remote,
      authenticated: false,
      deviceId: null,
      sentSeq: 0,
      handshakeTimer: null,
      queue: Promise.resolve(),
    };
    this.connections.add(conn);
    conn.handshakeTimer = setTimeout(() => {
      if (!conn.authenticated) ws.close(1008, 'handshake timeout');
    }, LIMITS.lanHandshakeTimeoutMs);
    conn.handshakeTimer.unref();
    ws.on('message', (data) => {
      conn.queue = conn.queue.then(() => this.onRawMessage(conn, toUint8Array(data))).catch((error) => {
        this.logger(`message handling failed: ${isProtocolError(error) ? error.code : 'INTERNAL'}`);
      });
    });
    const cleanup = (): void => {
      if (conn.handshakeTimer) clearTimeout(conn.handshakeTimer);
      conn.handshakeTimer = null;
      this.connections.delete(conn);
      if (conn.deviceId && this.byDevice.get(conn.deviceId) === conn) this.byDevice.delete(conn.deviceId);
    };
    ws.on('close', cleanup);
    ws.on('error', cleanup);
  }

  private async onRawMessage(conn: Connection, bytes: Uint8Array): Promise<void> {
    let envelope: Envelope;
    try {
      envelope = parseEnvelope(bytes, { maxBytes: LIMITS.lanMessageBytes });
    } catch (error) {
      if (isProtocolError(error)) {
        this.sendError(conn, error);
        if (error.code === 'UNSUPPORTED_VERSION' || error.code === 'PAYLOAD_TOO_LARGE') this.closeWithCode(conn, 1008);
      } else {
        this.sendError(conn, new ProtocolError('BAD_REQUEST', 'invalid message'));
      }
      return;
    }
    try {
      await this.route(conn, envelope);
    } catch (error) {
      if (isProtocolError(error)) {
        this.sendError(conn, error, envelope.req_id);
      } else {
        this.logger(`internal message error: ${error instanceof Error ? error.name : 'unknown'}`);
        this.sendError(conn, new ProtocolError('INTERNAL', 'internal error'), envelope.req_id);
      }
    }
  }

  private async route(conn: Connection, env: Envelope): Promise<void> {
    const type = env.type;
    if (type === 'hello') {
      await this.handleHello(conn, env);
      return;
    }
    if (!conn.authenticated) {
      if (type === 'pair.request') {
        await this.handlePairRequest(conn, env);
        return;
      }
      if (type === 'pair.pake' || type === 'pair.complete') {
        throw new ProtocolError('PAIR_FAILED', 'manual-code pairing is not enabled on this host');
      }
      if (type.startsWith('pair.')) throw new ProtocolError('PAIR_FAILED', 'unsupported pairing method');
      if (type === 'ping') {
        this.sendPong(conn, env);
        return;
      }
      if (this.activePairing) throw new ProtocolError('PAIRING_REQUIRED', 'pairing or hello is required');
      throw new ProtocolError('NOT_AUTHENTICATED', 'hello is required before using this connection');
    }
    switch (type) {
      case 'snapshot.get':
        await this.handleSnapshotGet(conn, env);
        break;
      case 'ack': {
        const payload = env.payload as unknown as AckPayload;
        if (conn.deviceId) this.store.ackDevice(conn.deviceId, payload);
        break;
      }
      case 'ping':
        this.sendPong(conn, env);
        break;
      case 'unpair':
        this.handleUnpair(conn, env);
        break;
      default:
        if (type.startsWith('pair.')) throw new ProtocolError('PAIRING_REQUIRED', 'pairing is already complete');
        throw new ProtocolError('BAD_REQUEST', `unexpected message type: ${type}`);
    }
  }

  private async handleHello(conn: Connection, env: Envelope): Promise<void> {
    const payload = env.payload as unknown as HelloPayload;
    if (payload.link !== 'lan') throw new ProtocolError('BAD_REQUEST', 'link must be lan on this transport');
    const auth = this.store.deviceAuth(payload.device_id);
    if (!auth || auth.revoked_at !== null) {
      const code = auth ? 'TOKEN_REVOKED' : 'NOT_AUTHENTICATED';
      this.sendError(conn, new ProtocolError(code, auth ? 'device token was revoked' : 'unknown device'), env.req_id);
      this.closeWithCode(conn, CLOSE_CODES.revoked);
      return;
    }
    const presented = await sha256HexOfText(auth.token_salt + payload.token);
    if (!timingSafeEqual(utf8(presented), utf8(auth.token_hash))) {
      this.sendError(conn, new ProtocolError('NOT_AUTHENTICATED', 'invalid device token'), env.req_id);
      this.closeWithCode(conn, CLOSE_CODES.revoked);
      return;
    }

    const existing = this.byDevice.get(payload.device_id);
    if (existing && existing !== conn) {
      existing.authenticated = false;
      this.closeWithCode(existing, CLOSE_CODES.replaced);
    }
    conn.authenticated = true;
    conn.deviceId = payload.device_id;
    if (conn.handshakeTimer) clearTimeout(conn.handshakeTimer);
    conn.handshakeTimer = null;
    this.byDevice.set(payload.device_id, conn);
    this.store.touchDevice(payload.device_id);

    const epoch = this.store.epoch();
    const headSeq = this.store.headSeq();
    this.send(conn, 'hello.ok', {
      host: this.store.hostInfo(),
      device_id: payload.device_id,
      epoch,
      head_seq: headSeq,
      server_time: new Date(this.nowMs()).toISOString(),
      policy: this.store.policy(),
      dedupe_ttl_days: LIMITS.defaultDedupeTtlDays,
      ble_enabled: this.enableBle,
    }, env.req_id);

    const plan = payload.cursor === undefined ? null : this.store.planSync(payload.cursor);
    if (plan === null || plan.mode === 'resync') {
      this.send(conn, 'resync', {
        epoch,
        head_seq: headSeq,
        reason: plan?.resyncReason ?? 'CURSOR_TOO_OLD',
      }, env.req_id);
      conn.sentSeq = headSeq;
      return;
    }
    for (const event of plan.events) this.sendEvent(conn, event);
    conn.sentSeq = plan.events.length > 0 ? plan.events[plan.events.length - 1]!.seq : (payload.cursor?.seq ?? headSeq);
  }

  private async handlePairRequest(conn: Connection, env: Envelope): Promise<void> {
    const payload = env.payload as unknown as PairRequestPayload;
    const active = this.activePairing;
    if (!active || this.nowMs() >= active.expiresAtMs) {
      if (active) this.closePairing();
      throw new ProtocolError('PAIR_WINDOW_CLOSED', 'pairing window is closed');
    }
    if (payload.pairing_id !== active.window.pairing_id) {
      throw new ProtocolError('PAIR_FAILED', 'pairing request is not valid');
    }
    const record = this.store.getPairing(payload.pairing_id);
    if (!record || record.used_at !== null) throw new ProtocolError('PAIR_FAILED', 'pairing request is not valid');
    if (record.attempts >= LIMITS.pairMaxAttempts) {
      this.closePairing();
      throw new ProtocolError('PAIR_LOCKED', 'pairing window is locked after too many attempts');
    }
    if (record.expires_at_ms <= this.nowMs()) {
      this.closePairing();
      throw new ProtocolError('PAIR_WINDOW_CLOSED', 'pairing window is closed');
    }
    const presented = await sha256HexOfText(payload.secret);
    if (!timingSafeEqual(utf8(presented), utf8(record.secret_hash))) {
      const attempts = this.store.registerPairingFailure(payload.pairing_id);
      if (attempts >= LIMITS.pairMaxAttempts) {
        this.closePairing();
        throw new ProtocolError('PAIR_LOCKED', 'pairing window is locked after too many attempts');
      }
      throw new ProtocolError('PAIR_FAILED', 'pairing request is not valid');
    }
    if (!this.store.consumePairing(payload.pairing_id, this.nowMs())) {
      throw new ProtocolError('PAIR_FAILED', 'pairing request is not valid');
    }

    const deviceId = newDeviceId();
    const token = newDeviceToken();
    const salt = randomHex(16);
    const tokenHash = await sha256HexOfText(salt + token);
    const bleRoot = hexEncode(await deriveBleRoot(token, this.store.hostId, deviceId));
    const device = payload.device;
    this.store.upsertDevice({
      device_id: deviceId,
      name: cleanDeviceName(device.name),
      platform: device.platform,
      app_version: device.app_version,
      token_hash: tokenHash,
      token_salt: salt,
      ble_root: bleRoot,
    });
    this.closePairing();
    this.logger(`paired device ${deviceId} (${device.platform})`);
    this.send(conn, 'pair.ok', {
      device_id: deviceId,
      token,
      host: this.store.hostInfo(),
      epoch: this.store.epoch(),
      head_seq: this.store.headSeq(),
      policy: this.store.policy(),
      ble_enabled: this.enableBle,
    }, env.req_id);
  }

  private async handleSnapshotGet(conn: Connection, env: Envelope): Promise<void> {
    const payload = env.payload as unknown as SnapshotGetPayload;
    if (payload.epoch !== this.store.epoch()) {
      throw new ProtocolError('CURSOR_EPOCH_MISMATCH', 'snapshot epoch does not match the host');
    }
    if (!Number.isInteger(payload.chunk_bytes) || payload.chunk_bytes < 256) {
      throw new ProtocolError('BAD_REQUEST', 'chunk_bytes must be an integer >= 256');
    }
    const built = await this.store.buildSnapshotFor(
      'lan',
      newSnapshotId(),
      new Date(this.nowMs()).toISOString(),
      payload.chunk_bytes,
    );
    this.send(conn, 'snapshot.begin', built.begin, env.req_id);
    for (const chunk of built.chunkPayloads) this.send(conn, 'snapshot.chunk', chunk);
    this.send(conn, 'snapshot.end', built.end, env.req_id);
  }

  private sendPong(conn: Connection, env: Envelope): void {
    this.send(conn, 'pong', { host_time: new Date(this.nowMs()).toISOString() }, env.req_id);
  }

  private handleUnpair(conn: Connection, env: Envelope): void {
    const payload = env.payload as unknown as { device_id: string };
    if (!conn.deviceId || payload.device_id !== conn.deviceId) {
      throw new ProtocolError('BAD_REQUEST', 'device_id must match the authenticated device');
    }
    this.store.revokeDevice(conn.deviceId);
    this.send(conn, 'unpair.ok', {}, env.req_id);
    conn.authenticated = false;
    this.closeWithCode(conn, CLOSE_CODES.normal);
  }

  private sendEvent(conn: Connection, event: LoggedEvent): void {
    this.send(conn, event.type, event.payload);
  }

  private send(conn: Connection, type: string, payload: unknown, reqId?: string): void {
    if (conn.ws.readyState !== WebSocket.OPEN) return;
    conn.ws.send(encodeEnvelope(type, payload, reqId));
  }

  private sendError(conn: Connection, error: ProtocolError, reqId?: string): void {
    if (conn.ws.readyState !== WebSocket.OPEN) return;
    conn.ws.send(errorEnvelope(error.code, error.message, reqId, error.retryAfterMs));
  }
}
