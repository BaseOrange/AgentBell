import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir, hostname } from 'node:os';
import { join, resolve } from 'node:path';

export interface AgentBellConfig {
  connectorName: string;
  lanEnabled: boolean;
  bleEnabled: boolean;
  listenPort: number;
  shareSummary: boolean;
  notifyOnAborted: boolean;
  includeDerivedSessions: boolean;
  /** Optional private IPv4 to bind. Defaults to the first private LAN address (127.0.0.1 when absent). */
  bindHost?: string;
}

export const DEFAULT_CONFIG: AgentBellConfig = {
  connectorName: hostname().slice(0, 48) || 'AgentBell Host',
  lanEnabled: true,
  // BLE advertising is not part of the LAN-first M1 runtime.
  bleEnabled: false,
  listenPort: 47820,
  shareSummary: false,
  notifyOnAborted: false,
  includeDerivedSessions: false,
};

export function resolveDataDir(): string {
  const fromEnv = process.env.AGENTBELL_HOME;
  if (fromEnv && fromEnv.trim()) return resolve(fromEnv);
  return join(homedir(), '.agentbell');
}

export function configPath(dataDir: string): string {
  return join(dataDir, 'config.json');
}

export function dbPath(dataDir: string): string {
  return join(dataDir, 'host.sqlite');
}

export function runtimePath(dataDir: string): string {
  return join(dataDir, 'runtime.json');
}

export function logPath(dataDir: string): string {
  return join(dataDir, 'linkd.log');
}

export function socketPath(dataDir: string): string {
  if (process.platform === 'win32') {
    const digest = createHash('sha256').update(resolve(dataDir)).digest('hex').slice(0, 16);
    return `\\\\.\\pipe\\agentbell-linkd-${digest}`;
  }
  return join(dataDir, 'linkd.sock');
}

function cleanName(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return Array.from(clean).slice(0, 48).join('') || fallback;
}

function cleanPort(value: unknown, fallback: number): number {
  const port = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : fallback;
}

export function normalizeConfig(input: unknown): AgentBellConfig {
  const raw = input !== null && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const config: AgentBellConfig = {
    connectorName: cleanName(raw.connectorName, DEFAULT_CONFIG.connectorName),
    lanEnabled: typeof raw.lanEnabled === 'boolean' ? raw.lanEnabled : DEFAULT_CONFIG.lanEnabled,
    bleEnabled: typeof raw.bleEnabled === 'boolean' ? raw.bleEnabled : DEFAULT_CONFIG.bleEnabled,
    listenPort: cleanPort(raw.listenPort, DEFAULT_CONFIG.listenPort),
    shareSummary: typeof raw.shareSummary === 'boolean' ? raw.shareSummary : DEFAULT_CONFIG.shareSummary,
    notifyOnAborted: typeof raw.notifyOnAborted === 'boolean' ? raw.notifyOnAborted : DEFAULT_CONFIG.notifyOnAborted,
    includeDerivedSessions:
      typeof raw.includeDerivedSessions === 'boolean' ? raw.includeDerivedSessions : DEFAULT_CONFIG.includeDerivedSessions,
  };
  if (typeof raw.bindHost === 'string' && raw.bindHost.trim()) config.bindHost = raw.bindHost.trim();
  return config;
}

export function ensureDataDir(dataDir: string): void {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') {
    try {
      chmodSync(dataDir, 0o700);
    } catch {
      // A pre-existing directory owned by another user is reported when files are opened.
    }
  }
}

export function loadConfig(dataDir: string): { config: AgentBellConfig; created: boolean } {
  ensureDataDir(dataDir);
  const path = configPath(dataDir);
  if (!existsSync(path)) {
    const config = normalizeConfig({});
    saveConfig(dataDir, config);
    return { config, created: true };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error(`config file is not valid JSON: ${path}`);
  }
  return { config: normalizeConfig(parsed), created: false };
}

export function saveConfig(dataDir: string, config: AgentBellConfig): void {
  ensureDataDir(dataDir);
  const path = configPath(dataDir);
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  if (process.platform !== 'win32') {
    try {
      chmodSync(path, 0o600);
    } catch {
      // Best effort: existing files may have stricter ownership.
    }
  }
}
