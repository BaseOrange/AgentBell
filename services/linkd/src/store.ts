import { DatabaseSync } from 'node:sqlite';
import { hostname } from 'node:os';
import {
  HOST_ID_RE,
  LIMITS,
  buildSnapshot,
  canonicalSnapshotPayload,
  newHostId,
  validateSessionView,
  validateTurnRecord,
} from '@agentbell/protocol';
import type {
  AckPayload,
  Cursor,
  HostInfo,
  HostPolicy,
  PolicyUpdatedPayload,
  SessionRemovedPayload,
  SessionUpsertPayload,
  SessionView,
  SnapshotPayload,
  TurnEndedPayload,
  TurnRecord,
} from '@agentbell/protocol';
import type { BuiltSnapshot } from '@agentbell/protocol';

const SCHEMA_VERSION = 1;
const DEFAULT_POLICY: HostPolicy = { notify_on_aborted: false, share_summary: false };
const EVENT_TYPES = ['session.upsert', 'session.removed', 'turn.ended', 'policy.updated'] as const;

export type StoreEventType = (typeof EVENT_TYPES)[number];

export type ProjectionOp =
  | { kind: 'session.upsert'; session: SessionView }
  | { kind: 'session.removed'; session_id: string; reason: string }
  | { kind: 'turn.ended'; record: TurnRecord };

export interface LoggedEvent {
  seq: number;
  type: StoreEventType;
  /** Payload only (without the v/type envelope); it already carries seq/epoch. */
  payload: unknown;
  createdAt: string;
}

export interface ApplyResult {
  applied: LoggedEvent[];
  skipped: number;
  headSeq: number;
}

export interface SyncPlan {
  epoch: number;
  headSeq: number;
  mode: 'incremental' | 'resync';
  resyncReason?: 'CURSOR_TOO_OLD' | 'CURSOR_EPOCH_MISMATCH';
  events: LoggedEvent[];
}

export interface LinkdStoreOptions {
  hostId?: string;
  hostName?: string;
  epoch?: number;
  agentVersion?: string;
  now?: () => number;
}

export interface DeviceRecordInput {
  device_id: string;
  name: string;
  platform: 'android' | 'ios';
  app_version: string;
  token_hash: string;
  token_salt: string;
  ble_root: string;
}

export interface DeviceRow {
  device_id: string;
  name: string;
  platform: 'android' | 'ios';
  app_version: string;
  created_at: string;
  last_cursor_epoch: number | null;
  last_cursor_seq: number;
  last_seen_at: string | null;
  revoked_at: string | null;
}

function cleanHostName(value: string): string {
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return Array.from(cleaned).slice(0, LIMITS.hostName).join('') || 'AgentBell Host';
}

/** Key-order-independent JSON used for "identical projection" checks. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(obj[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function isPolicy(value: unknown): value is HostPolicy {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as HostPolicy).notify_on_aborted === 'boolean' &&
    typeof (value as HostPolicy).share_summary === 'boolean'
  );
}

/**
 * AgentBell host-side SQLite store. Every host_seq is allocated inside the same
 * synchronous SQLite transaction as the projection change and event log row.
 * This is the persistence authority for snapshots, replay and device cursors.
 */
export class LinkdStore {
  private readonly db: DatabaseSync;
  private readonly nowMs: () => number;
  private closed = false;

  constructor(path: string, options: LinkdStoreOptions = {}) {
    if (options.hostId !== undefined && !HOST_ID_RE.test(options.hostId)) {
      throw new Error('hostId must match host_[0-9a-f]{16}');
    }
    if (options.epoch !== undefined && (!Number.isInteger(options.epoch) || options.epoch < 1)) {
      throw new Error('epoch must be a positive integer');
    }
    this.nowMs = options.now ?? (() => Date.now());
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA foreign_keys = ON');
    this.db.exec('PRAGMA busy_timeout = 3000');
    if (path !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
    this.migrate();
    this.bootstrap(options);
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        session_id TEXT PRIMARY KEY,
        view_json TEXT NOT NULL,
        updated_seq INTEGER NOT NULL,
        last_activity_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS turns (
        event_id TEXT PRIMARY KEY,
        host_seq INTEGER NOT NULL UNIQUE,
        record_json TEXT NOT NULL,
        occurred_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        created_ms INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS devices (
        device_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        platform TEXT NOT NULL,
        app_version TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        token_salt TEXT NOT NULL,
        ble_root TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_cursor_epoch INTEGER,
        last_cursor_seq INTEGER NOT NULL DEFAULT 0,
        last_seen_at TEXT,
        revoked_at TEXT
      );
      CREATE TABLE IF NOT EXISTS pairings (
        pairing_id TEXT PRIMARY KEY,
        secret_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at_ms INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        used_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_activity ON sessions(last_activity_at DESC);
      CREATE INDEX IF NOT EXISTS idx_turns_seq ON turns(host_seq DESC);
      CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_ms);
    `);
    if (this.getMeta('schema_version') === undefined) this.setMeta('schema_version', String(SCHEMA_VERSION));
  }

  private bootstrap(options: LinkdStoreOptions): void {
    const existingHostId = this.getMeta('host_id');
    if (existingHostId !== undefined) {
      if (!HOST_ID_RE.test(existingHostId)) throw new Error('stored host_id is invalid');
      if (options.hostId !== undefined && options.hostId !== existingHostId) {
        throw new Error('host_id mismatch: a data reset requires a new database');
      }
    } else {
      this.setMeta('host_id', options.hostId ?? newHostId());
    }
    if (this.getMeta('epoch') === undefined) this.setMeta('epoch', String(options.epoch ?? 1));
    if (this.getMeta('host_seq') === undefined) this.setMeta('host_seq', '0');
    if (this.getMeta('host_name') === undefined) {
      this.setMeta('host_name', cleanHostName(options.hostName ?? hostname()));
    }
    if (this.getMeta('policy_json') === undefined) this.setMeta('policy_json', JSON.stringify(DEFAULT_POLICY));
    if (this.getMeta('agent_version') === undefined) this.setMeta('agent_version', options.agentVersion ?? '0.2.0');
    if (this.getMeta('created_at') === undefined) this.setMeta('created_at', this.isoNow());
  }

  private isoNow(): string {
    return new Date(this.nowMs()).toISOString();
  }

  private getMeta(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined;
    return row?.value;
  }

  private setMeta(key: string, value: string): void {
    this.db
      .prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value);
  }

  private transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = fn();
      this.db.exec('COMMIT');
      return value;
    } catch (error) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Keep the original failure.
      }
      throw error;
    }
  }

  private assertOpen(): void {
    if (this.closed) throw new Error('store is closed');
  }

  get hostId(): string {
    return this.getMeta('host_id')!;
  }

  epoch(): number {
    return Number(this.getMeta('epoch'));
  }

  headSeq(): number {
    return Number(this.getMeta('host_seq'));
  }

  hostName(): string {
    return this.getMeta('host_name')!;
  }

  /** Rename the computer shown on paired phones. Persisted in the same meta table. */
  setHostName(value: string): string {
    const next = cleanHostName(value);
    this.setMeta('host_name', next);
    return next;
  }

  policy(): HostPolicy {
    const parsed: unknown = JSON.parse(this.getMeta('policy_json')!);
    if (!isPolicy(parsed)) throw new Error('stored policy is invalid');
    return { notify_on_aborted: parsed.notify_on_aborted, share_summary: parsed.share_summary };
  }

  hostInfo(): HostInfo {
    return {
      host_id: this.hostId,
      name: this.hostName(),
      agent: 'dsh',
      app_version: this.getMeta('agent_version')!,
    };
  }

  /** Allocate the next host_seq. Callers must hold a write transaction. */
  private nextSeq(): number {
    const seq = this.headSeq() + 1;
    this.setMeta('host_seq', String(seq));
    return seq;
  }

  private appendEvent(seq: number, type: StoreEventType, payload: unknown): LoggedEvent {
    const createdAt = this.isoNow();
    this.db
      .prepare('INSERT INTO events (seq, type, payload_json, created_at, created_ms) VALUES (?, ?, ?, ?, ?)')
      .run(seq, type, JSON.stringify(payload), createdAt, this.nowMs());
    return { seq, type, payload, createdAt };
  }

  private pruneTurns(): void {
    this.db
      .prepare(
        'DELETE FROM turns WHERE host_seq NOT IN (SELECT host_seq FROM turns ORDER BY host_seq DESC LIMIT ?)',
      )
      .run(LIMITS.snapshotTurns);
  }

  private currentSession(sessionId: string): SessionView | undefined {
    const row = this.db.prepare('SELECT view_json FROM sessions WHERE session_id = ?').get(sessionId) as
      | { view_json: string }
      | undefined;
    return row ? (JSON.parse(row.view_json) as SessionView) : undefined;
  }

  private rememberSession(view: SessionView, seq: number): void {
    this.db
      .prepare(
        `INSERT INTO sessions (session_id, view_json, updated_seq, last_activity_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET
           view_json = excluded.view_json,
           updated_seq = excluded.updated_seq,
           last_activity_at = excluded.last_activity_at`,
      )
      .run(view.session_id, JSON.stringify(view), seq, view.last_activity_at);
  }

  /**
   * Apply one reducer transaction's operations. All ops either commit together
   * or roll back together; identical session projections and duplicate end
   * records consume no seq.
   */
  applyOps(ops: ProjectionOp[]): ApplyResult {
    this.assertOpen();
    const applied: LoggedEvent[] = [];
    let skipped = 0;
    const epoch = this.epoch();
    this.transaction(() => {
      for (const op of ops) {
        if (op.kind === 'session.upsert') {
          validateSessionView(op.session);
          const view = op.session;
          const existing = this.currentSession(view.session_id);
          if (existing && canonicalJson(existing) === canonicalJson(view)) {
            skipped += 1;
            continue;
          }
          const seq = this.nextSeq();
          const payload: SessionUpsertPayload = { seq, epoch, session: view };
          this.rememberSession(view, seq);
          applied.push(this.appendEvent(seq, 'session.upsert', payload));
        } else if (op.kind === 'session.removed') {
          if (!this.currentSession(op.session_id)) {
            skipped += 1;
            continue;
          }
          this.db.prepare('DELETE FROM sessions WHERE session_id = ?').run(op.session_id);
          const seq = this.nextSeq();
          const payload: SessionRemovedPayload = {
            seq,
            epoch,
            session_id: op.session_id,
            reason: op.reason,
          };
          applied.push(this.appendEvent(seq, 'session.removed', payload));
        } else if (op.kind === 'turn.ended') {
          validateTurnRecord(op.record);
          const duplicate = this.db.prepare('SELECT 1 AS present FROM turns WHERE event_id = ?').get(op.record.event_id);
          if (duplicate) {
            skipped += 1;
            continue;
          }
          const record: TurnRecord =
            this.policy().share_summary === false ? { ...op.record, summary: null } : { ...op.record };
          const seq = this.nextSeq();
          this.db
            .prepare('INSERT INTO turns (event_id, host_seq, record_json, occurred_at) VALUES (?, ?, ?, ?)')
            .run(record.event_id, seq, JSON.stringify(record), record.occurred_at);
          this.pruneTurns();
          const payload: TurnEndedPayload = { seq, epoch, record };
          applied.push(this.appendEvent(seq, 'turn.ended', payload));
        } else {
          throw new Error('unknown projection operation');
        }
      }
    });
    return { applied, skipped, headSeq: this.headSeq() };
  }

  /**
   * Change host policy atomically. Ending-summary payloads already in the
   * snapshot or still unsent in the event log are redacted when summaries are
   * switched off; no old turn.ended message is rewritten or resent.
   */
  setPolicy(patch: Partial<HostPolicy>): { changed: boolean; policy: HostPolicy; event?: LoggedEvent } {
    this.assertOpen();
    const current = this.policy();
    const next: HostPolicy = {
      notify_on_aborted: patch.notify_on_aborted ?? current.notify_on_aborted,
      share_summary: patch.share_summary ?? current.share_summary,
    };
    if (typeof next.notify_on_aborted !== 'boolean' || typeof next.share_summary !== 'boolean') {
      throw new Error('policy flags must be booleans');
    }
    if (next.notify_on_aborted === current.notify_on_aborted && next.share_summary === current.share_summary) {
      return { changed: false, policy: current };
    }
    let event: LoggedEvent | undefined;
    const epoch = this.epoch();
    this.transaction(() => {
      if (next.share_summary === false) {
        const turnRows = this.db.prepare('SELECT event_id, record_json FROM turns').all() as Array<{
          event_id: string;
          record_json: string;
        }>;
        const updateTurn = this.db.prepare('UPDATE turns SET record_json = ? WHERE event_id = ?');
        for (const row of turnRows) {
          const record = JSON.parse(row.record_json) as TurnRecord;
          if (record.summary !== null) {
            record.summary = null;
            updateTurn.run(JSON.stringify(record), row.event_id);
          }
        }
        const eventRows = this.db
          .prepare("SELECT seq, payload_json FROM events WHERE type = 'turn.ended'")
          .all() as Array<{ seq: number; payload_json: string }>;
        const updateEvent = this.db.prepare('UPDATE events SET payload_json = ? WHERE seq = ?');
        for (const row of eventRows) {
          const payload = JSON.parse(row.payload_json) as TurnEndedPayload;
          if (payload.record.summary !== null) {
            payload.record.summary = null;
            updateEvent.run(JSON.stringify(payload), row.seq);
          }
        }
      }
      this.setMeta('policy_json', JSON.stringify(next));
      const seq = this.nextSeq();
      const payload: PolicyUpdatedPayload = { seq, epoch, policy: next };
      event = this.appendEvent(seq, 'policy.updated', payload);
    });
    return { changed: true, policy: next, event };
  }

  eventsAfter(afterSeq: number): LoggedEvent[] {
    const rows = this.db
      .prepare('SELECT seq, type, payload_json, created_at FROM events WHERE seq > ? ORDER BY seq ASC')
      .all(afterSeq) as Array<{ seq: number; type: StoreEventType; payload_json: string; created_at: string }>;
    return rows.map((row) => ({
      seq: row.seq,
      type: row.type,
      payload: JSON.parse(row.payload_json) as unknown,
      createdAt: row.created_at,
    }));
  }

  eventCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM events').get() as { count: number };
    return Number(row.count);
  }

  /**
   * Decide whether the phone's cursor can resume incrementally, and return the
   * exact replay (ordered by host_seq) when it can. Callers send a `resync`
   * message and wait for `snapshot.get` otherwise.
   */
  planSync(cursor?: Cursor | null): SyncPlan {
    const epoch = this.epoch();
    const headSeq = this.headSeq();
    if (!cursor) return { epoch, headSeq, mode: 'resync', resyncReason: 'CURSOR_TOO_OLD', events: [] };
    if (cursor.epoch !== epoch) {
      return { epoch, headSeq, mode: 'resync', resyncReason: 'CURSOR_EPOCH_MISMATCH', events: [] };
    }
    const minRow = this.db.prepare('SELECT MIN(seq) AS min_seq FROM events').get() as { min_seq: number | null };
    const floor = minRow.min_seq === null ? headSeq : Number(minRow.min_seq) - 1;
    if (!Number.isInteger(cursor.seq) || cursor.seq < floor || cursor.seq > headSeq) {
      return { epoch, headSeq, mode: 'resync', resyncReason: 'CURSOR_TOO_OLD', events: [] };
    }
    return { epoch, headSeq, mode: 'incremental', events: this.eventsAfter(cursor.seq) };
  }

  /**
   * Retention: keep the latest 2,000 events, and only those younger than 7
   * days. The projection is unaffected; cursors older than the floor resync.
   */
  prune(nowMs: number = this.nowMs()): { deleted: number; headSeq: number; minRetainedCursor: number } {
    this.assertOpen();
    const head = this.headSeq();
    const cutoffMs = nowMs - LIMITS.eventLogDays * 24 * 60 * 60 * 1000;
    let deleted = 0;
    this.transaction(() => {
      const old = this.db.prepare('DELETE FROM events WHERE created_ms < ?').run(cutoffMs);
      deleted += Number(old.changes);
      const over = this.db.prepare('DELETE FROM events WHERE seq <= ?').run(head - LIMITS.eventLogEntries);
      deleted += Number(over.changes);
    });
    const minRow = this.db.prepare('SELECT MIN(seq) AS min_seq FROM events').get() as { min_seq: number | null };
    return {
      deleted,
      headSeq: head,
      minRetainedCursor: minRow.min_seq === null ? head : Number(minRow.min_seq) - 1,
    };
  }

  /** Current projection capped to the snapshot rules (active sessions first). */
  snapshotPayload(): SnapshotPayload {
    const rows = this.db.prepare('SELECT view_json FROM sessions').all() as Array<{ view_json: string }>;
    const sessions = rows.map((row) => JSON.parse(row.view_json) as SessionView);
    sessions.sort((a, b) => {
      const aActive = a.state === 'running' || a.state === 'waiting_input' ? 0 : 1;
      const bActive = b.state === 'running' || b.state === 'waiting_input' ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      const byTime = b.last_activity_at.localeCompare(a.last_activity_at);
      return byTime !== 0 ? byTime : a.session_id.localeCompare(b.session_id);
    });
    const turnRows = this.db
      .prepare('SELECT record_json FROM turns ORDER BY host_seq DESC LIMIT ?')
      .all(LIMITS.snapshotTurns) as Array<{ record_json: string }>;
    const turns = turnRows.map((row) => JSON.parse(row.record_json) as TurnRecord).reverse();
    return canonicalSnapshotPayload(sessions.slice(0, LIMITS.snapshotSessions), turns);
  }

  /**
   * Build the begin/chunk/end sequence for a fresh snapshot. LAN uses 45 KiB
   * raw JSON chunks and BLE 10 KiB so the base64 JSON envelope fits 64 KiB /
   * 16 KiB respectively (docs/05 §5.2; docs/04 chunk_bytes note).
   */
  async buildSnapshotFor(
    link: 'lan' | 'ble',
    snapshotId: string,
    generatedAt: string = this.isoNow(),
    requestedChunkBytes?: number,
  ): Promise<BuiltSnapshot> {
    const snapshot = this.snapshotPayload();
    const ceiling = link === 'lan' ? LIMITS.snapshotLanChunkBytes : LIMITS.snapshotBleChunkBytes;
    const chunkBytes =
      requestedChunkBytes === undefined ? ceiling : Math.min(ceiling, Math.max(256, Math.floor(requestedChunkBytes)));
    const maxMessageBytes = link === 'lan' ? LIMITS.lanMessageBytes : LIMITS.bleMessageBytes;
    return buildSnapshot({
      snapshotId,
      epoch: this.epoch(),
      headSeq: this.headSeq(),
      generatedAt,
      sessions: snapshot.sessions,
      turns: snapshot.turns,
      chunkBytes,
      maxMessageBytes,
    });
  }

  upsertDevice(device: DeviceRecordInput): void {
    this.assertOpen();
    if (!/^dev_[0-9a-f]{16}$/.test(device.device_id)) throw new Error('invalid device_id');
    if (device.platform !== 'android' && device.platform !== 'ios') throw new Error('invalid platform');
    const now = this.isoNow();
    this.db
      .prepare(
        `INSERT INTO devices (device_id, name, platform, app_version, token_hash, token_salt, ble_root, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(device_id) DO UPDATE SET
           name = excluded.name,
           platform = excluded.platform,
           app_version = excluded.app_version,
           token_hash = excluded.token_hash,
           token_salt = excluded.token_salt,
           ble_root = excluded.ble_root,
           revoked_at = NULL`,
      )
      .run(
        device.device_id,
        device.name,
        device.platform,
        device.app_version,
        device.token_hash,
        device.token_salt,
        device.ble_root,
        now,
      );
  }

  listDevices(): DeviceRow[] {
    const rows = this.db
      .prepare(
        `SELECT device_id, name, platform, app_version, created_at,
                last_cursor_epoch, last_cursor_seq, last_seen_at, revoked_at
         FROM devices ORDER BY created_at ASC, device_id ASC`,
      )
      .all() as unknown as DeviceRow[];
    return rows.map((row) => ({ ...row }));
  }

  revokeDevice(deviceId: string): boolean {
    const result = this.db
      .prepare('UPDATE devices SET revoked_at = ? WHERE device_id = ? AND revoked_at IS NULL')
      .run(this.isoNow(), deviceId);
    return Number(result.changes) > 0;
  }

  deviceAuth(deviceId: string): (DeviceRecordInput & { revoked_at: string | null; created_at: string }) | undefined {
    const row = this.db
      .prepare(
        `SELECT device_id, name, platform, app_version, token_hash, token_salt, ble_root, created_at, revoked_at
         FROM devices WHERE device_id = ?`,
      )
      .get(deviceId) as
      | (DeviceRecordInput & { revoked_at: string | null; created_at: string })
      | undefined;
    return row ? { ...row } : undefined;
  }

  /** Update last_seen without changing the acknowledged cursor. */
  touchDevice(deviceId: string): void {
    this.db
      .prepare('UPDATE devices SET last_seen_at = ? WHERE device_id = ? AND revoked_at IS NULL')
      .run(this.isoNow(), deviceId);
  }

  createPairing(pairingId: string, secretHash: string, expiresAtMs: number): void {
    this.db
      .prepare(
        `INSERT INTO pairings (pairing_id, secret_hash, created_at, expires_at_ms)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(pairing_id) DO UPDATE SET
           secret_hash = excluded.secret_hash,
           created_at = excluded.created_at,
           expires_at_ms = excluded.expires_at_ms,
           attempts = 0,
           used_at = NULL`,
      )
      .run(pairingId, secretHash, this.isoNow(), expiresAtMs);
  }

  getPairing(pairingId: string):
    | { pairing_id: string; secret_hash: string; created_at: string; expires_at_ms: number; attempts: number; used_at: string | null }
    | undefined {
    const row = this.db
      .prepare('SELECT pairing_id, secret_hash, created_at, expires_at_ms, attempts, used_at FROM pairings WHERE pairing_id = ?')
      .get(pairingId) as
      | { pairing_id: string; secret_hash: string; created_at: string; expires_at_ms: number; attempts: number; used_at: string | null }
      | undefined;
    return row ? { ...row } : undefined;
  }

  /** Increment attempts atomically and return the new counter. */
  registerPairingFailure(pairingId: string): number {
    this.db.prepare('UPDATE pairings SET attempts = attempts + 1 WHERE pairing_id = ?').run(pairingId);
    return this.getPairing(pairingId)?.attempts ?? LIMITS.pairMaxAttempts;
  }

  /** Atomically mark a pairing as used if it is unused and not expired. */
  consumePairing(pairingId: string, nowMs: number): boolean {
    const result = this.db
      .prepare('UPDATE pairings SET used_at = ? WHERE pairing_id = ? AND used_at IS NULL AND expires_at_ms > ?')
      .run(new Date(nowMs).toISOString(), pairingId, nowMs);
    return Number(result.changes) > 0;
  }

  /** Invalidate every pending pairing record (used when a window closes). */
  closePendingPairings(): void {
    this.db.prepare('UPDATE pairings SET used_at = ? WHERE used_at IS NULL').run(this.isoNow());
  }

  /** Record an applied incremental cursor. Invalid or backwards ACKs are ignored. */
  ackDevice(deviceId: string, ack: AckPayload): boolean {
    const epoch = this.epoch();
    const headSeq = this.headSeq();
    if (ack.epoch !== epoch || !Number.isInteger(ack.seq) || ack.seq < 0 || ack.seq > headSeq) return false;
    const result = this.db
      .prepare(
        `UPDATE devices SET
           last_cursor_epoch = ?, last_cursor_seq = ?, last_seen_at = ?
         WHERE device_id = ?
           AND revoked_at IS NULL
           AND (last_cursor_epoch IS NULL OR last_cursor_epoch != ? OR last_cursor_seq < ?)`,
      )
      .run(ack.epoch, ack.seq, this.isoNow(), deviceId, ack.epoch, ack.seq);
    if (Number(result.changes) > 0) return true;
    // A lower/equal cursor is a valid no-op; an unknown or revoked device is not.
    const present = this.db
      .prepare('SELECT 1 AS present FROM devices WHERE device_id = ? AND revoked_at IS NULL')
      .get(deviceId);
    return Boolean(present);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.db.close();
  }
}

export { EVENT_TYPES, DEFAULT_POLICY };
