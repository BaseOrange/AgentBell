import {
  CLAIM_SECRET_RE,
  DEVICE_ID_RE,
  ERROR_CODES,
  EVENT_ID_RE,
  HOST_ID_RE,
  LIMITS,
  PAIRING_ID_RE,
  PROTOCOL_VERSION,
  SESSION_ID_RE,
  TOKEN_RE,
  type ErrorCode,
} from './constants.ts';
import type {
  ActivityView,
  Cursor,
  Envelope,
  HostInfo,
  HostPolicy,
  PairDeviceInfo,
  SnapshotBeginPayload,
  SnapshotChunkPayload,
  SnapshotEndPayload,
  TurnRecord,
} from './types.ts';

const encoder = new TextEncoder();
const ISO_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]*$/;

export class ProtocolError extends Error {
  readonly code: ErrorCode;
  readonly retryAfterMs: number | undefined;

  constructor(code: ErrorCode, message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'ProtocolError';
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

export function isProtocolError(value: unknown): value is ProtocolError {
  return value instanceof ProtocolError;
}

export function isKnownErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function unicodeLength(value: string): number {
  return Array.from(value).length;
}

export function isIsoUtc(value: unknown): value is string {
  return typeof value === 'string' && ISO_UTC_RE.test(value) && Number.isFinite(Date.parse(value));
}

export function isEpoch(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

export function isSeq(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function fail(message: string): never {
  throw new ProtocolError('BAD_REQUEST', message);
}

function need(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message);
}

function isString(value: unknown, max: number, min = 0): value is string {
  return typeof value === 'string' && value.length >= min && unicodeLength(value) <= max;
}

function isInt(value: unknown, min = 0): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
}

function asObject(value: unknown, what: string): Record<string, unknown> {
  need(isPlainObject(value), `${what} must be an object`);
  return value;
}

function validateCursor(value: unknown): asserts value is Cursor {
  const c = asObject(value, 'cursor');
  need(isEpoch(c.epoch), 'cursor.epoch must be a positive integer');
  need(isSeq(c.seq), 'cursor.seq must be a non-negative integer');
}

export function validateHostInfo(value: unknown): asserts value is HostInfo {
  const h = asObject(value, 'host');
  need(isString(h.host_id, 32) && HOST_ID_RE.test(h.host_id), 'host.host_id is invalid');
  need(isString(h.name, LIMITS.hostName), 'host.name is invalid');
  need(isString(h.agent, 32, 1), 'host.agent is invalid');
  need(isString(h.app_version, 32, 1), 'host.app_version is invalid');
}

export function validatePolicy(value: unknown): asserts value is HostPolicy {
  const p = asObject(value, 'policy');
  need(typeof p.notify_on_aborted === 'boolean', 'policy.notify_on_aborted must be boolean');
  need(typeof p.share_summary === 'boolean', 'policy.share_summary must be boolean');
}

function validateActivity(value: unknown): asserts value is ActivityView {
  const a = asObject(value, 'session.activity');
  need(isString(a.text, LIMITS.activityText), 'activity.text is invalid');
  need(isInt(a.step), 'activity.step is invalid');
  need(isInt(a.tool_calls), 'activity.tool_calls is invalid');
}

export function validateSessionView(value: unknown): asserts value is import('./types.ts').SessionView {
  const s = asObject(value, 'session');
  need(isString(s.session_id, 64) && SESSION_ID_RE.test(s.session_id), 'session.session_id is invalid');
  need(isString(s.title, LIMITS.title), 'session.title is invalid');
  need(isString(s.agent, 32, 1), 'session.agent is invalid');
  need(s.origin === 'user' || s.origin === 'derived', 'session.origin is invalid');
  need(s.state === 'running' || s.state === 'waiting_input' || s.state === 'idle' || s.state === 'error', 'session.state is invalid');
  need(isSeq(s.turn), 'session.turn is invalid');
  need(s.started_at === null || isIsoUtc(s.started_at), 'session.started_at is invalid');
  need(isIsoUtc(s.last_activity_at), 'session.last_activity_at is invalid');
  need(s.activity === null || isPlainObject(s.activity), 'session.activity is invalid');
  if (s.activity !== null) validateActivity(s.activity);
  need(
    s.parent_session_id === null || (isString(s.parent_session_id, 64) && SESSION_ID_RE.test(s.parent_session_id)),
    'session.parent_session_id is invalid',
  );
}

export function validateTurnRecord(value: unknown): asserts value is TurnRecord {
  const r = asObject(value, 'record');
  need(isString(r.event_id, 32) && EVENT_ID_RE.test(r.event_id), 'record.event_id is invalid');
  need(isString(r.host_id, 32) && HOST_ID_RE.test(r.host_id), 'record.host_id is invalid');
  need(isString(r.session_id, 64) && SESSION_ID_RE.test(r.session_id), 'record.session_id is invalid');
  need(isString(r.session_title, LIMITS.title), 'record.session_title is invalid');
  need(isString(r.agent, 32, 1), 'record.agent is invalid');
  need(isSeq(r.turn), 'record.turn is invalid');
  need(
    r.result === 'completed' || r.result === 'failed' || r.result === 'cancelled' || r.result === 'aborted',
    'record.result is invalid',
  );
  need(isIsoUtc(r.occurred_at), 'record.occurred_at is invalid');
  need(r.duration_ms === null || isInt(r.duration_ms), 'record.duration_ms is invalid');
  need(r.summary === null || isString(r.summary, LIMITS.summary), 'record.summary is invalid');
}

function validateDeviceInfo(value: unknown): asserts value is PairDeviceInfo {
  const d = asObject(value, 'device');
  need(isString(d.name, LIMITS.deviceName, 1), 'device.name is invalid');
  need(d.platform === 'android' || d.platform === 'ios', 'device.platform is invalid');
  need(isString(d.app_version, 32, 1), 'device.app_version is invalid');
}

function validateBase64(value: unknown, what: string, maxChars = 65536): asserts value is string {
  need(typeof value === 'string' && value.length % 4 === 0 && BASE64_RE.test(value), `${what} must be standard base64`);
  need(value.length <= maxChars, `${what} is too large`);
}

function validateBase64Url(value: unknown, what: string): asserts value is string {
  need(typeof value === 'string' && BASE64URL_RE.test(value), `${what} must be base64url`);
}

/** Validate the payload for a known message type; unknown types pass (forward compatibility). */
export function validatePayload(type: string, value: unknown): void {
  switch (type) {
    case 'hello': {
      const p = asObject(value, 'payload');
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), 'device_id is invalid');
      need(typeof p.token === 'string' && TOKEN_RE.test(p.token), 'token must be 43 base64url characters');
      need(p.link === 'lan' || p.link === 'ble', 'link is invalid');
      need(isString(p.app_version, 32, 1), 'app_version is invalid');
      if (p.cursor !== undefined) validateCursor(p.cursor);
      if (p.client_nonce !== undefined) {
        validateBase64(p.client_nonce, 'client_nonce', 64);
        need(p.client_nonce.length === 24, 'client_nonce must be 16 bytes');
      }
      if (p.link === 'ble') need(p.client_nonce !== undefined, 'client_nonce is required for BLE');
      return;
    }
    case 'hello.ok': {
      const p = asObject(value, 'payload');
      validateHostInfo(p.host);
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), 'device_id is invalid');
      need(isEpoch(p.epoch), 'epoch is invalid');
      need(isSeq(p.head_seq), 'head_seq is invalid');
      need(isIsoUtc(p.server_time), 'server_time is invalid');
      if (p.server_nonce !== undefined) {
        validateBase64(p.server_nonce, 'server_nonce', 64);
        need(p.server_nonce.length === 24, 'server_nonce must be 16 bytes');
      }
      validatePolicy(p.policy);
      need(isInt(p.dedupe_ttl_days, 1), 'dedupe_ttl_days is invalid');
      if (p.ble_enabled !== undefined) need(typeof p.ble_enabled === 'boolean', 'ble_enabled must be boolean');
      return;
    }
    case 'resync': {
      const p = asObject(value, 'payload');
      need(isEpoch(p.epoch), 'epoch is invalid');
      need(isSeq(p.head_seq), 'head_seq is invalid');
      need(isString(p.reason, 64), 'reason is invalid');
      return;
    }
    case 'snapshot.get': {
      const p = asObject(value, 'payload');
      need(isEpoch(p.epoch), 'epoch is invalid');
      need(isInt(p.chunk_bytes, 1) && p.chunk_bytes <= LIMITS.snapshotLanChunkBytes, 'chunk_bytes is invalid');
      return;
    }
    case 'snapshot.begin': {
      const p = asObject(value, 'payload') as unknown as SnapshotBeginPayload;
      need(isString(p.snapshot_id, 64, 1) && p.snapshot_id.startsWith('snap_'), 'snapshot_id is invalid');
      need(isEpoch(p.epoch), 'epoch is invalid');
      need(isSeq(p.head_seq), 'head_seq is invalid');
      need(isInt(p.chunk_count, 1) && p.chunk_count <= 100_000, 'chunk_count is invalid');
      need(isIsoUtc(p.generated_at), 'generated_at is invalid');
      return;
    }
    case 'snapshot.chunk': {
      const p = asObject(value, 'payload') as unknown as SnapshotChunkPayload;
      need(isString(p.snapshot_id, 64, 1), 'snapshot_id is invalid');
      need(isInt(p.index) && p.index <= 99_999, 'index is invalid');
      validateBase64(p.data, 'data');
      return;
    }
    case 'snapshot.end': {
      const p = asObject(value, 'payload') as unknown as SnapshotEndPayload;
      need(isString(p.snapshot_id, 64, 1), 'snapshot_id is invalid');
      need(typeof p.digest === 'string' && /^[0-9a-f]{64}$/.test(p.digest), 'digest must be 64 lowercase hex');
      return;
    }
    case 'ack': {
      const p = asObject(value, 'payload');
      need(isEpoch(p.epoch), 'epoch is invalid');
      need(isSeq(p.seq), 'seq is invalid');
      return;
    }
    case 'ping': {
      const p = asObject(value, 'payload');
      if (p.host_time !== undefined) need(isIsoUtc(p.host_time), 'host_time is invalid');
      return;
    }
    case 'pong': {
      const p = asObject(value, 'payload');
      need(isIsoUtc(p.host_time), 'host_time is invalid');
      return;
    }
    case 'unpair': {
      const p = asObject(value, 'payload');
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), 'device_id is invalid');
      return;
    }
    case 'unpair.ok':
      asObject(value, 'payload');
      return;
    case 'session.upsert': {
      const p = asObject(value, 'payload');
      need(isSeq(p.seq) && p.seq > 0, 'seq must be a positive integer');
      need(isEpoch(p.epoch), 'epoch is invalid');
      validateSessionView(p.session);
      return;
    }
    case 'session.removed': {
      const p = asObject(value, 'payload');
      need(isSeq(p.seq) && p.seq > 0, 'seq must be a positive integer');
      need(isEpoch(p.epoch), 'epoch is invalid');
      need(isString(p.session_id, 64) && SESSION_ID_RE.test(p.session_id), 'session_id is invalid');
      need(isString(p.reason, 64, 1), 'reason is invalid');
      return;
    }
    case 'turn.ended': {
      const p = asObject(value, 'payload');
      need(isSeq(p.seq) && p.seq > 0, 'seq must be a positive integer');
      need(isEpoch(p.epoch), 'epoch is invalid');
      validateTurnRecord(p.record);
      return;
    }
    case 'policy.updated': {
      const p = asObject(value, 'payload');
      need(isSeq(p.seq) && p.seq > 0, 'seq must be a positive integer');
      need(isEpoch(p.epoch), 'epoch is invalid');
      validatePolicy(p.policy);
      return;
    }
    case 'pair.request': {
      const p = asObject(value, 'payload');
      need(isString(p.pairing_id, 32) && PAIRING_ID_RE.test(p.pairing_id), 'pairing_id is invalid');
      need(p.method === 'qr', 'method is invalid');
      need(typeof p.secret === 'string' && CLAIM_SECRET_RE.test(p.secret), 'secret must be 43 base64url characters');
      validateDeviceInfo(p.device);
      return;
    }
    case 'pair.pake': {
      const p = asObject(value, 'payload');
      need(isString(p.pairing_id, 32) && PAIRING_ID_RE.test(p.pairing_id), 'pairing_id is invalid');
      need(p.step === 'start' || p.step === 'reply' || p.step === 'confirm', 'step is invalid');
      for (const key of ['msg', 'salt', 'confirm', 'proof'] as const) {
        if (p[key] !== undefined) validateBase64(p[key], key, 4096);
      }
      if (p.device !== undefined) validateDeviceInfo(p.device);
      return;
    }
    case 'pair.complete': {
      const p = asObject(value, 'payload');
      need(isString(p.pairing_id, 32) && PAIRING_ID_RE.test(p.pairing_id), 'pairing_id is invalid');
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), 'device_id is invalid');
      need(typeof p.proof === 'string' && p.proof.length > 0 && p.proof.length <= 4096, 'proof is invalid');
      return;
    }
    case 'pair.ok': {
      const p = asObject(value, 'payload');
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), 'device_id is invalid');
      need(typeof p.token === 'string' && TOKEN_RE.test(p.token), 'token must be 43 base64url characters');
      validateHostInfo(p.host);
      need(isEpoch(p.epoch), 'epoch is invalid');
      need(isSeq(p.head_seq), 'head_seq is invalid');
      validatePolicy(p.policy);
      need(typeof p.ble_enabled === 'boolean', 'ble_enabled must be boolean');
      return;
    }
    case 'error': {
      const p = asObject(value, 'payload');
      need(typeof p.code === 'string' && isKnownErrorCode(p.code), 'error code is invalid');
      need(isString(p.message, 512), 'error message is invalid');
      if (p.retry_after_ms !== undefined) need(isInt(p.retry_after_ms), 'retry_after_ms is invalid');
      return;
    }
    default:
      return;
  }
}

export interface ParseOptions {
  maxBytes?: number;
}

/** Decode, size-check and validate a JSON protocol envelope. */
export function parseEnvelope(input: string | Uint8Array | unknown, options: ParseOptions = {}): Envelope {
  let parsed: unknown;
  if (typeof input === 'string') {
    const bytes = encoder.encode(input);
    if (options.maxBytes !== undefined && bytes.byteLength > options.maxBytes) {
      throw new ProtocolError('PAYLOAD_TOO_LARGE', 'message exceeds transport limit');
    }
    try {
      parsed = JSON.parse(input);
    } catch {
      throw new ProtocolError('BAD_REQUEST', 'invalid JSON');
    }
  } else if (input instanceof Uint8Array) {
    if (options.maxBytes !== undefined && input.byteLength > options.maxBytes) {
      throw new ProtocolError('PAYLOAD_TOO_LARGE', 'message exceeds transport limit');
    }
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(input);
      parsed = JSON.parse(text);
    } catch {
      throw new ProtocolError('BAD_REQUEST', 'invalid JSON');
    }
  } else {
    parsed = input;
  }
  need(isPlainObject(parsed), 'envelope must be an object');
  if (parsed.v !== PROTOCOL_VERSION) {
    throw new ProtocolError('UNSUPPORTED_VERSION', 'unsupported protocol version');
  }
  need(isString(parsed.type, 64, 1), 'type is invalid');
  need(parsed.req_id === undefined || isString(parsed.req_id, LIMITS.reqId), 'req_id is invalid');
  need(isPlainObject(parsed.payload), 'payload must be an object');
  validatePayload(parsed.type, parsed.payload);
  return parsed as unknown as Envelope;
}

export function encodeEnvelope<T>(type: string, payload: T, reqId?: string): string {
  const env: Envelope<T> = { v: 1, type, payload };
  if (reqId !== undefined) env.req_id = reqId;
  return JSON.stringify(env);
}

export function errorEnvelope(code: ErrorCode, message: string, reqId?: string, retryAfterMs?: number): string {
  const payload: { code: ErrorCode; message: string; retry_after_ms?: number } = { code, message };
  if (retryAfterMs !== undefined) payload.retry_after_ms = retryAfterMs;
  return encodeEnvelope('error', payload, reqId);
}
