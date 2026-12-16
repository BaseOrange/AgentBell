import { appendFileSync, chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HostPolicy } from '@agentbell/protocol';
import {
  LinkdServer,
  LinkdStore,
  pickLanAddress,
  type LinkdServerOptions,
  type PairingWindow,
  type ProjectionOp,
} from '@agentbell/linkd';
import {
  configPath,
  dbPath,
  ensureDataDir,
  loadConfig,
  logPath,
  runtimePath,
  saveConfig,
  socketPath,
  type AgentBellConfig,
} from './config.ts';
import { ipcCall, startIpcServer, type IpcRequest, type IpcServerHandle } from './ipc.ts';

export interface LinkdStatus {
  pid: number;
  started_at: string;
  data_dir: string;
  socket_path: string;
  host: { host_id: string; name: string };
  epoch: number;
  head_seq: number;
  event_count: number;
  policy: HostPolicy;
  lan: {
    enabled: boolean;
    host: string;
    port: number;
    wss_url: string;
    fingerprint: string;
  };
  ble_enabled: boolean;
  devices: { paired: number; online: string[] };
  pending_pairing: { pairing_id: string; expires_at: string } | null;
  last_event_at: string | null;
  config_path: string;
}

export interface DevicesResult {
  devices: ReturnType<LinkdStore['listDevices']>;
}

export interface IngestResult {
  applied: { seq: number; type: string }[];
  head_seq: number;
}

function safeLog(dataDir: string): (line: string) => void {
  const path = logPath(dataDir);
  return (line: string) => {
    try {
      appendFileSync(path, `${new Date().toISOString()} ${line}\n`, { mode: 0o600 });
    } catch {
      // Logging must never take down the service.
    }
  };
}

function runtimeFile(dataDir: string): string {
  return runtimePath(dataDir);
}

export class LinkdDaemon {
  readonly dataDir: string;
  readonly config: AgentBellConfig;
  readonly store: LinkdStore;
  readonly server: LinkdServer;
  readonly startedAt: string;
  private readonly log: (line: string) => void;
  private readonly ipcHandle: IpcServerHandle;
  private closed = false;

  private constructor(args: {
    dataDir: string;
    config: AgentBellConfig;
    store: LinkdStore;
    server: LinkdServer;
    ipcHandle: IpcServerHandle;
    log: (line: string) => void;
    startedAt: string;
  }) {
    this.dataDir = args.dataDir;
    this.config = args.config;
    this.store = args.store;
    this.server = args.server;
    this.ipcHandle = args.ipcHandle;
    this.log = args.log;
    this.startedAt = args.startedAt;
  }

  static async start(options: { dataDir: string; portOverride?: number } ): Promise<LinkdDaemon> {
    const dataDir = options.dataDir;
    ensureDataDir(dataDir);
    const { config } = loadConfig(dataDir);
    if (options.portOverride !== undefined) config.listenPort = options.portOverride;
    const log = safeLog(dataDir);
    const store = new LinkdStore(dbPath(dataDir), { hostName: config.connectorName, agentVersion: '0.2.0' });
    try {
      store.setHostName(config.connectorName);
      const policyUpdate = store.setPolicy({
        share_summary: config.shareSummary,
        notify_on_aborted: config.notifyOnAborted,
      });
      const bindHost = config.bindHost ?? pickLanAddress() ?? '127.0.0.1';
      let server: LinkdServer | null = null;
      let lastError: unknown = null;
      const attempts = 20;
      for (let offset = 0; offset < attempts; offset++) {
        const candidatePort = config.lanEnabled ? Math.min(65535, config.listenPort + offset) : 0;
        const serverOptions: LinkdServerOptions = {
          store,
          dataDir,
          host: config.lanEnabled ? bindHost : '127.0.0.1',
          port: config.lanEnabled ? candidatePort : 0,
          enableBle: false,
          logger: log,
        };
        const candidate = new LinkdServer(serverOptions);
        try {
          await candidate.start();
          server = candidate;
          break;
        } catch (error) {
          lastError = error;
          await candidate.stop().catch(() => {});
          if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') break;
        }
      }
      if (!server) throw lastError instanceof Error ? lastError : new Error('unable to bind linkd LAN port');
      if (config.lanEnabled && server.port !== config.listenPort) log(`preferred port busy, using ${server.port}`);
      if (policyUpdate.event) server.publish([policyUpdate.event]);

      const sock = socketPath(dataDir);
      if (process.platform !== 'win32' && existsSync(sock)) {
        try {
          await ipcCall(sock, { op: 'ping' }, 300);
          throw new Error('another linkd instance is already serving this data directory');
        } catch (error) {
          if (error instanceof Error && error.message.includes('already serving')) throw error;
          // No live daemon answered: startIpcServer removes the stale socket.
        }
      }

      let daemonRef: LinkdDaemon | null = null;
      const ipcHandle = await startIpcServer(sock, async (request) => {
        if (!daemonRef) throw new Error('linkd is still starting');
        return daemonRef.handleIpc(request);
      });
      const startedAt = new Date().toISOString();
      const daemon = new LinkdDaemon({
        dataDir,
        config,
        store,
        server,
        ipcHandle,
        log,
        startedAt,
      });
      daemonRef = daemon;
      daemon.writeRuntime();
      log(`linkd ready pid=${process.pid} url=${server.wssUrl}`);
      return daemon;
    } catch (error) {
      store.close();
      throw error;
    }
  }

  private writeRuntime(): void {
    const path = runtimeFile(this.dataDir);
    const data = {
      pid: process.pid,
      started_at: this.startedAt,
      socket_path: socketPath(this.dataDir),
      wss_url: this.config.lanEnabled ? this.server.wssUrl : null,
      host_id: this.store.hostId,
      port: this.server.port,
      fingerprint: this.server.fingerprint,
    };
    writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
    if (process.platform !== 'win32') {
      try {
        chmodSync(path, 0o600);
      } catch {
        // Best effort.
      }
    }
  }

  private async handleIpc(request: IpcRequest): Promise<unknown> {
    switch (request.op) {
      case 'ping':
        return { pong: true, pid: process.pid };
      case 'status':
        return this.status();
      case 'devices':
        return { devices: this.store.listDevices() } satisfies DevicesResult;
      case 'pair.create': {
        const ttlSeconds = typeof request.ttl_seconds === 'number' ? request.ttl_seconds : undefined;
        const window = await this.server.openPairing({
          ttlMs: ttlSeconds !== undefined ? Math.max(10, Math.min(3600, ttlSeconds)) * 1000 : undefined,
        });
        return window;
      }
      case 'ingest': {
        const ops = request.ops;
        if (!Array.isArray(ops) || ops.length === 0) throw new Error('ingest requires a non-empty ops array');
        if (ops.length > 500) throw new Error('ingest accepts at most 500 operations');
        const result = this.store.applyOps(ops as ProjectionOp[]);
        if (result.applied.length > 0) this.server.publish(result.applied);
        return {
          applied: result.applied.map((event) => ({ seq: event.seq, type: event.type })),
          head_seq: this.store.headSeq(),
        } satisfies IngestResult;
      }
      case 'unpair': {
        const all = request.all === true;
        const deviceId = typeof request.device_id === 'string' ? request.device_id : '';
        const targets = all
          ? this.store.listDevices().filter((device) => device.revoked_at === null).map((device) => device.device_id)
          : [deviceId];
        if (!all && !deviceId) throw new Error('unpair requires device_id or all=true');
        const removed: string[] = [];
        for (const id of targets) {
          if (this.server.revokeDevice(id)) removed.push(id);
        }
        return { removed };
      }
      case 'policy.update': {
        const patch: Partial<AgentBellConfig> = {};
        if (typeof request.shareSummary === 'boolean') patch.shareSummary = request.shareSummary;
        if (typeof request.notifyOnAborted === 'boolean') patch.notifyOnAborted = request.notifyOnAborted;
        if (typeof request.connectorName === 'string') patch.connectorName = request.connectorName;
        const next = { ...this.config, ...patch };
        const policy = this.store.setPolicy({
          share_summary: next.shareSummary,
          notify_on_aborted: next.notifyOnAborted,
        });
        if (patch.connectorName !== undefined) this.store.setHostName(next.connectorName);
        saveConfig(this.dataDir, next);
        if (policy.event) this.server.publish([policy.event]);
        return { config: next, policy: this.store.policy(), changed: policy.changed };
      }
      case 'shutdown': {
        setTimeout(() => {
          void this.stop();
        }, 25);
        return { stopping: true };
      }
      default:
        throw new Error(`unknown linkd IPC op: ${request.op}`);
    }
  }

  status(): LinkdStatus {
    const devices = this.store.listDevices();
    const policyEvent = this.store.eventsAfter(Math.max(0, this.store.headSeq() - 20)).filter((e) => e.type === 'policy.updated');
    const lastEvent = this.store.eventsAfter(Math.max(0, this.store.headSeq() - 1))[0] ?? null;
    const pairing = this.server.pairing;
    return {
      pid: process.pid,
      started_at: this.startedAt,
      data_dir: this.dataDir,
      socket_path: socketPath(this.dataDir),
      host: { host_id: this.store.hostId, name: this.store.hostName() },
      epoch: this.store.epoch(),
      head_seq: this.store.headSeq(),
      event_count: this.store.eventCount(),
      policy: this.store.policy(),
      lan: {
        enabled: this.config.lanEnabled,
        host: this.config.lanEnabled ? this.server.lanHost : '127.0.0.1',
        port: this.server.port,
        wss_url: this.config.lanEnabled ? this.server.wssUrl : '',
        fingerprint: this.server.fingerprint,
      },
      ble_enabled: false,
      devices: {
        paired: devices.filter((device) => device.revoked_at === null).length,
        online: this.server.onlineDeviceIds(),
      },
      pending_pairing: pairing ? { pairing_id: pairing.pairing_id, expires_at: pairing.expires_at } : null,
      last_event_at: lastEvent ? lastEvent.createdAt : null,
      config_path: configPath(this.dataDir),
    };
  }

  async stop(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.log('linkd stopping');
    await this.ipcHandle.close().catch(() => {});
    await this.server.stop().catch(() => {});
    this.store.close();
    if (existsSync(runtimePath(this.dataDir))) {
      try {
        const { unlinkSync } = await import('node:fs');
        unlinkSync(runtimePath(this.dataDir));
      } catch {
        // Another process may have replaced the runtime file.
      }
    }
  }
}

export async function tryDaemonStatus(socketFile: string): Promise<LinkdStatus | null> {
  try {
    return await ipcCall<LinkdStatus>(socketFile, { op: 'status' }, 800);
  } catch {
    return null;
  }
}
