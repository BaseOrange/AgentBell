import {
  appendFileSync,
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  emptyQoderState,
  normalizeQoderState,
  type QoderState,
} from './reducer.ts';

export const QODER_STATE_FILE = 'qoder-state.json';
export const QODER_LOG_FILE = 'qoder-plugin.log';
const LOCK_FILE = 'qoder-state.lock';
const LOCK_STALE_MS = 20_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function qoderStatePath(dataDir: string): string {
  return join(dataDir, QODER_STATE_FILE);
}

export function qoderLogPath(dataDir: string): string {
  return join(dataDir, QODER_LOG_FILE);
}

/** Append a small diagnostic line without ever receiving message or tool payloads. */
export function logQoder(dataDir: string, message: string): void {
  try {
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    const path = qoderLogPath(dataDir);
    if (existsSync(path)) {
      const stat = statSync(path);
      if (stat.size > 512 * 1024) {
        try {
          renameSync(path, `${path}.1`);
        } catch {
          // Another hook may be rotating at the same instant.
        }
      }
    }
    appendFileSync(path, `${new Date().toISOString()} ${message.replace(/\s+/g, ' ').slice(0, 500)}\n`, {
      mode: 0o600,
    });
  } catch {
    // Diagnostics are best effort and never break a hook.
  }
}

export function loadQoderState(dataDir: string): QoderState {
  const path = qoderStatePath(dataDir);
  if (!existsSync(path)) return emptyQoderState();
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return normalizeQoderState(parsed);
  } catch (error) {
    logQoder(dataDir, `state read failed: ${error instanceof Error ? error.message : 'invalid JSON'}`);
    return emptyQoderState();
  }
}

/** Atomic state replacement (same-directory temp file + rename). */
export function saveQoderState(dataDir: string, state: QoderState): void {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const path = qoderStatePath(dataDir);
  const temp = join(dataDir, `.${QODER_STATE_FILE}.${process.pid}.tmp`);
  writeFileSync(temp, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  try {
    renameSync(temp, path);
  } catch (error) {
    try {
      unlinkSync(temp);
    } catch {
      // Ignore cleanup failure.
    }
    throw error;
  }
  if (process.platform !== 'win32') {
    try {
      chmodSync(path, 0o600);
    } catch {
      // Existing files can have stricter ownership.
    }
  }
}

/**
 * Serialize read-modify-ingest-write across short-lived hook processes. A lock
 * older than 20 seconds is assumed abandoned (for example after a crash).
 */
export async function withQoderStateLock<T>(
  dataDir: string,
  task: () => Promise<T>,
  timeoutMs = 9_000,
): Promise<T> {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const lockPath = join(dataDir, LOCK_FILE);
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const fd = openSync(lockPath, 'wx', 0o600);
      try {
        writeSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
      } finally {
        closeSync(fd);
      }
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      try {
        if (Date.now() - statSync(lockPath).mtimeMs > LOCK_STALE_MS) {
          unlinkSync(lockPath);
          continue;
        }
      } catch {
        continue;
      }
      if (Date.now() >= deadline) throw new Error('qoder state lock timed out');
      await sleep(25);
    }
  }
  try {
    return await task();
  } finally {
    try {
      unlinkSync(lockPath);
    } catch {
      // Lock may already have been cleared after a crash.
    }
  }
}
