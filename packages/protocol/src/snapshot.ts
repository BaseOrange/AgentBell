import { LIMITS } from './constants.ts';
import {
  base64ToBytes,
  bytesToBase64,
  sha256Hex,
  timingSafeEqual,
  utf8,
} from './ids.ts';
import type { SessionView, SnapshotPayload, TurnRecord } from './types.ts';
import {
  ProtocolError,
  isPlainObject,
  validateSessionView,
  validateTurnRecord,
} from './validation.ts';

export function canonicalSnapshotPayload(sessions: SessionView[], turns: TurnRecord[]): SnapshotPayload {
  const sortedSessions = [...sessions].sort((a, b) => a.session_id.localeCompare(b.session_id)).slice(0, LIMITS.snapshotSessions);
  const limitedTurns = turns.slice(0, LIMITS.snapshotTurns);
  return { sessions: sortedSessions, turns: limitedTurns };
}

export function snapshotJson(snapshot: SnapshotPayload): string {
  return JSON.stringify(snapshot);
}

export interface SnapshotBuildInput {
  snapshotId: string;
  epoch: number;
  headSeq: number;
  generatedAt: string;
  sessions: SessionView[];
  turns: TurnRecord[];
  chunkBytes: number;
  maxMessageBytes: number;
}

export interface BuiltSnapshot {
  snapshot: SnapshotPayload;
  json: string;
  digest: string;
  chunks: Uint8Array[];
  begin: import('./types.ts').SnapshotBeginPayload;
  chunkPayloads: import('./types.ts').SnapshotChunkPayload[];
  end: import('./types.ts').SnapshotEndPayload;
}

/**
 * Serialize a snapshot, hash the exact UTF-8 bytes and split those bytes into
 * base64 chunks that fit the link message ceiling.
 */
export async function buildSnapshot(input: SnapshotBuildInput): Promise<BuiltSnapshot> {
  if (!Number.isInteger(input.chunkBytes) || input.chunkBytes < 256) {
    throw new ProtocolError('BAD_REQUEST', 'chunk_bytes must be an integer >= 256');
  }
  if (!Number.isInteger(input.epoch) || input.epoch < 1 || !Number.isInteger(input.headSeq) || input.headSeq < 0) {
    throw new ProtocolError('BAD_REQUEST', 'invalid epoch or head_seq');
  }
  const snapshot = canonicalSnapshotPayload(input.sessions, input.turns);
  const json = snapshotJson(snapshot);
  const raw = utf8(json);
  const digest = await sha256Hex(raw);

  // Base64 of chunk bytes + the largest possible index is used to prove every
  // `snapshot.chunk` stays inside the link envelope limit.
  const probeData = 'A'.repeat(Math.ceil(input.chunkBytes / 3) * 4);
  const probe = JSON.stringify({
    v: 1,
    type: 'snapshot.chunk',
    payload: { snapshot_id: input.snapshotId, index: 999_999, data: probeData },
  });
  if (utf8(probe).length > input.maxMessageBytes) {
    throw new ProtocolError('PAYLOAD_TOO_LARGE', 'chunk_bytes does not fit the link message limit');
  }

  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < raw.length; offset += input.chunkBytes) {
    chunks.push(raw.subarray(offset, Math.min(raw.length, offset + input.chunkBytes)));
  }
  if (chunks.length === 0) chunks.push(new Uint8Array(0));
  if (chunks.length > 65535) throw new ProtocolError('PAYLOAD_TOO_LARGE', 'snapshot has too many chunks');

  const begin = {
    snapshot_id: input.snapshotId,
    epoch: input.epoch,
    head_seq: input.headSeq,
    chunk_count: chunks.length,
    generated_at: input.generatedAt,
  };
  const chunkPayloads = chunks.map((chunk, index) => ({
    snapshot_id: input.snapshotId,
    index,
    data: bytesToBase64(chunk),
  }));
  const end = { snapshot_id: input.snapshotId, digest };
  return { snapshot, json, digest, chunks, begin, chunkPayloads, end };
}

export function validateSnapshotPayload(value: unknown): asserts value is SnapshotPayload {
  if (!isPlainObject(value)) throw new ProtocolError('BAD_REQUEST', 'snapshot must be an object');
  if (!Array.isArray(value.sessions) || !Array.isArray(value.turns)) {
    throw new ProtocolError('BAD_REQUEST', 'snapshot.sessions and snapshot.turns must be arrays');
  }
  if (value.sessions.length > LIMITS.snapshotSessions) {
    throw new ProtocolError('BAD_REQUEST', 'snapshot.sessions exceeds the limit');
  }
  if (value.turns.length > LIMITS.snapshotTurns) {
    throw new ProtocolError('BAD_REQUEST', 'snapshot.turns exceeds the limit');
  }
  const seen = new Set<string>();
  for (const session of value.sessions) {
    validateSessionView(session);
    if (seen.has(session.session_id)) throw new ProtocolError('BAD_REQUEST', 'duplicate session_id in snapshot');
    seen.add(session.session_id);
  }
  for (const turn of value.turns) validateTurnRecord(turn);
}

interface ReassemblyState {
  snapshotId: string;
  chunkCount: number;
  chunkBytes: number | null;
  nextIndex: number;
  parts: Array<Uint8Array | null>;
  createdAtMs: number;
}

/**
 * Client-side snapshot reassembler: at most three concurrent snapshots, chunks
 * must arrive in order, base64 must be valid and the SHA-256 digest must match.
 */
export class SnapshotAssembler {
  private readonly active = new Map<string, ReassemblyState>();
  private readonly now: () => number;
  private readonly ttlMs: number;

  constructor(now: () => number = () => Date.now(), ttlMs = 30_000) {
    this.now = now;
    this.ttlMs = ttlMs;
  }

  begin(payload: import('./types.ts').SnapshotBeginPayload): void {
    this.expire();
    if (this.active.has(payload.snapshot_id)) {
      throw new ProtocolError('SNAPSHOT_INVALID', 'snapshot_id already active');
    }
    if (this.active.size >= LIMITS.snapshotReassemblies) {
      throw new ProtocolError('SNAPSHOT_INVALID', 'too many concurrent snapshots');
    }
    if (!Number.isInteger(payload.chunk_count) || payload.chunk_count < 1 || payload.chunk_count > 65535) {
      throw new ProtocolError('SNAPSHOT_INVALID', 'invalid chunk_count');
    }
    this.active.set(payload.snapshot_id, {
      snapshotId: payload.snapshot_id,
      chunkCount: payload.chunk_count,
      chunkBytes: null,
      nextIndex: 0,
      parts: new Array<Uint8Array | null>(payload.chunk_count).fill(null),
      createdAtMs: this.now(),
    });
  }

  chunk(payload: import('./types.ts').SnapshotChunkPayload): void {
    this.expire();
    const state = this.active.get(payload.snapshot_id);
    if (!state) throw new ProtocolError('SNAPSHOT_INVALID', 'unknown snapshot_id');
    if (payload.index !== state.nextIndex || payload.index >= state.chunkCount) {
      throw new ProtocolError('SNAPSHOT_INVALID', 'snapshot chunk out of order');
    }
    let bytes: Uint8Array;
    try {
      bytes = base64ToBytes(payload.data);
    } catch {
      throw new ProtocolError('SNAPSHOT_INVALID', 'invalid base64 in snapshot chunk');
    }
    if (state.parts[payload.index]) throw new ProtocolError('SNAPSHOT_INVALID', 'duplicate snapshot chunk');
    if (state.chunkBytes !== null && bytes.length > state.chunkBytes) {
      throw new ProtocolError('SNAPSHOT_INVALID', 'snapshot chunk exceeds chunk_bytes');
    }
    state.parts[payload.index] = bytes;
    state.chunkBytes = bytes.length;
    state.nextIndex += 1;
  }

  async end(payload: import('./types.ts').SnapshotEndPayload): Promise<SnapshotPayload> {
    this.expire();
    const state = this.active.get(payload.snapshot_id);
    if (!state) throw new ProtocolError('SNAPSHOT_INVALID', 'unknown snapshot_id');
    if (state.nextIndex !== state.chunkCount || state.parts.some((p) => p === null)) {
      this.active.delete(payload.snapshot_id);
      throw new ProtocolError('SNAPSHOT_INVALID', 'snapshot ended before all chunks arrived');
    }
    const total = state.parts.reduce((n, p) => n + (p?.length ?? 0), 0);
    const bytes = new Uint8Array(total);
    let cursor = 0;
    for (const part of state.parts) {
      bytes.set(part!, cursor);
      cursor += part!.length;
    }
    this.active.delete(payload.snapshot_id);
    const actual = await sha256Hex(bytes);
    if (!timingSafeEqual(utf8(actual), utf8(payload.digest.toLowerCase()))) {
      throw new ProtocolError('SNAPSHOT_INVALID', 'snapshot digest mismatch');
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new ProtocolError('SNAPSHOT_INVALID', 'snapshot is not valid JSON');
    }
    validateSnapshotPayload(parsed);
    return parsed;
  }

  expire(): void {
    const now = this.now();
    for (const [id, state] of this.active) {
      if (now - state.createdAtMs > this.ttlMs) this.active.delete(id);
    }
  }

  get activeCount(): number {
    return this.active.size;
  }
}
