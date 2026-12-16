import { existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { ipcCall } from './ipc.ts';
import { resolveDataDir, socketPath } from './config.ts';
import { tryDaemonStatus, type LinkdStatus } from './daemon.ts';

export interface EnsureDaemonOptions {
  dataDir?: string;
  /** Override for tests or when the CLI lives elsewhere. */
  cliEntry?: string;
  timeoutMs?: number;
}

function cliEntryCandidates(): string[] {
  const candidates: string[] = [];
  if (process.env.AGENTBELL_CLI_ENTRY) candidates.push(process.env.AGENTBELL_CLI_ENTRY);
  try {
    candidates.push(fileURLToPath(new URL('./bin/agentbell-dsh.mjs', import.meta.url)));
  } catch {
    // import.meta.url may be unavailable in a CJS bundle.
  }
  try {
    candidates.push(fileURLToPath(new URL('../bin/agentbell-dsh.mjs', import.meta.url)));
  } catch {
    // import.meta.url may be unavailable in a CJS bundle.
  }
  try {
    candidates.push(fileURLToPath(new URL('./cli.ts', import.meta.url)));
  } catch {
    // Same fallback.
  }
  return candidates;
}

function resolveCliEntry(override?: string): string {
  const candidates = override ? [override, ...cliEntryCandidates()] : cliEntryCandidates();
  for (const candidate of candidates) {
    if (existsSync(candidate)) return resolve(candidate);
  }
  throw new Error(
    `agentbell CLI entry not found (tried ${candidates.join(', ')}); set AGENTBELL_CLI_ENTRY`,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolveTimer) => {
    // Keep the event loop alive while a caller is awaiting a readiness poll;
    // an unref'd timer here lets a short-lived CLI process exit mid-await.
    setTimeout(resolveTimer, ms);
  });
}

/** Return the running daemon status, or null when this data directory has no live linkd. */
export async function daemonStatus(dataDir = resolveDataDir()): Promise<LinkdStatus | null> {
  return tryDaemonStatus(socketPath(dataDir));
}

/**
 * Connect to linkd, auto-starting it as a detached user process when needed
 * (docs/04 §7.1). The daemon keeps running after the DSH plugin exits so a
 * later CLI invocation or phone reconnect still sees the committed log.
 */
export async function ensureDaemon(options: EnsureDaemonOptions = {}): Promise<LinkdStatus> {
  const dataDir = resolve(options.dataDir ?? resolveDataDir());
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const current = await daemonStatus(dataDir);
  if (current) return current;

  const cliEntry = resolveCliEntry(options.cliEntry);
  const args = cliEntry.endsWith('.ts') ? ['--experimental-strip-types', cliEntry, 'serve'] : [cliEntry, 'serve'];
  const child = spawn(process.execPath, args, {
    env: { ...process.env, AGENTBELL_HOME: dataDir },
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  let exited: number | null = null;
  let spawnError: Error | null = null;
  child.once('error', (error) => {
    spawnError = error;
  });
  child.once('exit', (code) => {
    exited = code;
  });
  child.unref();

  const deadline = Date.now() + (options.timeoutMs ?? 12_000);
  while (Date.now() < deadline) {
    if (spawnError) throw spawnError;
    const status = await daemonStatus(dataDir);
    if (status) return status;
    if (exited !== null) {
      throw new Error(`linkd exited before becoming ready (entry ${cliEntry}, code ${exited})`);
    }
    await sleep(150);
  }
  throw new Error(`linkd did not become ready within ${options.timeoutMs ?? 12_000}ms (entry ${cliEntry})`);
}

export async function stopDaemon(dataDir = resolveDataDir()): Promise<boolean> {
  const sock = socketPath(dataDir);
  if (!(await daemonStatus(dataDir))) return false;
  try {
    await ipcCall(sock, { op: 'shutdown' }, 1500);
  } catch {
    // The daemon may close the socket before replying.
  }
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    if (!(await daemonStatus(dataDir))) return true;
    await sleep(100);
  }
  return false;
}
