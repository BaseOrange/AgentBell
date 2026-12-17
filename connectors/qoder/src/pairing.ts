import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PairingWindow } from '@agentbell/linkd';
import { ensureDaemon } from '../../dsh/src/host.ts';
import { resolveDataDir, socketPath } from '../../dsh/src/config.ts';
import { ipcCall } from '../../dsh/src/ipc.ts';
import { tryDaemonStatus, type LinkdStatus } from '../../dsh/src/daemon.ts';

/** Resolve the single bundled CLI entry that can run `serve`, hooks and MCP. */
export function qoderCliEntry(): string {
  const override = process.env.AGENTBELL_QODER_CLI_ENTRY;
  if (override && override.trim()) {
    const path = resolve(override);
    if (existsSync(path)) return path;
  }
  const self = fileURLToPath(import.meta.url);
  if (self.endsWith('.ts')) return fileURLToPath(new URL('./cli.ts', import.meta.url));
  return self;
}

export async function ensureSharedHost(
  dataDir = resolveDataDir(),
  options: { cliEntry?: string; timeoutMs?: number } = {},
): Promise<LinkdStatus> {
  return ensureDaemon({
    dataDir,
    cliEntry: options.cliEntry ?? qoderCliEntry(),
    timeoutMs: options.timeoutMs ?? 5_000,
  });
}

export async function currentHostStatus(dataDir = resolveDataDir()): Promise<LinkdStatus | null> {
  return tryDaemonStatus(socketPath(dataDir));
}

export interface CreatePairingOptions {
  dataDir?: string;
  ttlSeconds?: number;
  cliEntry?: string;
}

/** Open a new one-time QR pairing window on the shared linkd. */
export async function createPairingWindow(options: CreatePairingOptions = {}): Promise<PairingWindow> {
  const dataDir = options.dataDir ?? resolveDataDir();
  const status = await ensureSharedHost(dataDir, options.cliEntry ? { cliEntry: options.cliEntry } : {});
  if (!status.lan.enabled || !status.lan.wss_url) {
    throw new Error('LAN 监听未启用；请检查 ~/.agentbell/config.json 中的 lanEnabled');
  }
  const request: Record<string, unknown> = { op: 'pair.create' };
  if (options.ttlSeconds !== undefined) {
    const ttl = Math.floor(options.ttlSeconds);
    if (!Number.isFinite(ttl)) throw new Error('ttlSeconds must be a finite number');
    request.ttl_seconds = Math.max(10, Math.min(3600, ttl));
  }
  const window = await ipcCall<PairingWindow | null>(socketPath(dataDir), request, 5_000);
  if (!window) throw new Error('linkd 未返回配对窗口');
  return window;
}

export function statusSummary(status: LinkdStatus): string {
  const lines = [
    `主机：${status.host.name}（${status.host.host_id}）`,
    `linkd：运行中，pid ${status.pid}`,
    `LAN：${status.lan.enabled ? status.lan.wss_url : '未启用'}`,
    `已配对设备：${status.devices.paired} 台，在线 ${status.devices.online.length} 台`,
    `事件日志：${status.event_count} 条，游标 ${status.head_seq}`,
    `配对窗口：${status.pending_pairing ? `有效至 ${new Date(status.pending_pairing.expires_at).toLocaleString()}` : '未打开'}`,
    `数据目录：${status.data_dir}`,
  ];
  return lines.join('\n');
}
