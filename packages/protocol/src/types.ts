import type { ErrorCode } from './constants.ts';

export type LinkKind = 'lan' | 'ble';
export type SessionResult = 'completed' | 'failed' | 'cancelled' | 'aborted';
export type SessionState = 'running' | 'waiting_input' | 'idle' | 'error';
export type SessionOrigin = 'user' | 'derived';
export type ScreenOrientation = 'system' | 'portrait' | 'landscape';
export type LinkMode = 'auto' | 'lan' | 'ble';

export interface HostInfo {
  host_id: string;
  name: string;
  agent: string;
  app_version: string;
}

export interface HostPolicy {
  notify_on_aborted: boolean;
  share_summary: boolean;
}

export interface Cursor {
  epoch: number;
  seq: number;
}

export interface ActivityView {
  text: string;
  step: number;
  tool_calls: number;
}

/** Session projection pushed by `session.upsert` (docs/05 §5.3). */
export interface SessionView {
  session_id: string;
  title: string;
  agent: string;
  origin: SessionOrigin;
  state: SessionState;
  turn: number;
  started_at: string | null;
  last_activity_at: string;
  activity: ActivityView | null;
  parent_session_id: string | null;
}

/** Immutable end record (docs/05 §5.4). */
export interface TurnRecord {
  event_id: string;
  host_id: string;
  session_id: string;
  session_title: string;
  agent: string;
  turn: number;
  result: SessionResult;
  occurred_at: string;
  duration_ms: number | null;
  summary: string | null;
}

export interface HelloPayload {
  device_id: string;
  token: string;
  link: LinkKind;
  cursor?: Cursor;
  client_nonce?: string;
  app_version: string;
}

export interface HelloOkPayload {
  host: HostInfo;
  device_id: string;
  epoch: number;
  head_seq: number;
  server_time: string;
  server_nonce?: string;
  policy: HostPolicy;
  dedupe_ttl_days: number;
  ble_enabled?: boolean;
}

export interface ResyncPayload {
  epoch: number;
  head_seq: number;
  reason: string;
}

export interface SnapshotBeginPayload {
  snapshot_id: string;
  epoch: number;
  head_seq: number;
  chunk_count: number;
  generated_at: string;
}

export interface SnapshotChunkPayload {
  snapshot_id: string;
  index: number;
  data: string;
}

export interface SnapshotEndPayload {
  snapshot_id: string;
  digest: string;
}

export interface SnapshotPayload {
  sessions: SessionView[];
  turns: TurnRecord[];
}

export interface SessionUpsertPayload {
  seq: number;
  epoch: number;
  session: SessionView;
}

export interface SessionRemovedPayload {
  seq: number;
  epoch: number;
  session_id: string;
  reason: string;
}

export interface TurnEndedPayload {
  seq: number;
  epoch: number;
  record: TurnRecord;
}

export interface PolicyUpdatedPayload {
  seq: number;
  epoch: number;
  policy: HostPolicy;
}

export interface SnapshotGetPayload {
  epoch: number;
  chunk_bytes: number;
}

export interface AckPayload {
  epoch: number;
  seq: number;
}

export interface PairDeviceInfo {
  name: string;
  platform: 'android' | 'ios';
  app_version: string;
}

export interface PairRequestPayload {
  pairing_id: string;
  method: 'qr';
  secret: string;
  device: PairDeviceInfo;
}

export interface PairPakePayload {
  pairing_id: string;
  step: 'start' | 'reply' | 'confirm';
  msg?: string;
  salt?: string;
  confirm?: string;
  proof?: string;
  device?: PairDeviceInfo;
}

export interface PairCompletePayload {
  pairing_id: string;
  device_id: string;
  proof: string;
}

export interface PairOkPayload {
  device_id: string;
  token: string;
  host: HostInfo;
  epoch: number;
  head_seq: number;
  policy: HostPolicy;
  ble_enabled: boolean;
}

export interface ErrorPayload {
  code: ErrorCode;
  message: string;
  retry_after_ms?: number;
}

/** Generic JSON envelope. Unknown payload fields are ignored by receivers. */
export interface Envelope<T = unknown> {
  v: 1;
  type: string;
  req_id?: string;
  payload: T;
}

/** Discriminated union for the messages a linkd <-> phone link may carry. */
export type ServerMessage =
  | Envelope<HelloOkPayload> & { type: 'hello.ok' }
  | Envelope<ResyncPayload> & { type: 'resync' }
  | Envelope<SnapshotBeginPayload> & { type: 'snapshot.begin' }
  | Envelope<SnapshotChunkPayload> & { type: 'snapshot.chunk' }
  | Envelope<SnapshotEndPayload> & { type: 'snapshot.end' }
  | Envelope<SessionUpsertPayload> & { type: 'session.upsert' }
  | Envelope<SessionRemovedPayload> & { type: 'session.removed' }
  | Envelope<TurnEndedPayload> & { type: 'turn.ended' }
  | Envelope<PolicyUpdatedPayload> & { type: 'policy.updated' }
  | Envelope<{ host_time: string }> & { type: 'pong' }
  | Envelope<Record<string, never>> & { type: 'unpair.ok' }
  | Envelope<PairOkPayload> & { type: 'pair.ok' }
  | Envelope<PairPakePayload> & { type: 'pair.pake' }
  | Envelope<ErrorPayload> & { type: 'error' };

export type ClientMessage =
  | Envelope<HelloPayload> & { type: 'hello' }
  | Envelope<SnapshotGetPayload> & { type: 'snapshot.get' }
  | Envelope<AckPayload> & { type: 'ack' }
  | Envelope<{ host_time?: string }> & { type: 'ping' }
  | Envelope<{ device_id: string }> & { type: 'unpair' }
  | Envelope<PairRequestPayload> & { type: 'pair.request' }
  | Envelope<PairPakePayload> & { type: 'pair.pake' }
  | Envelope<PairCompletePayload> & { type: 'pair.complete' };

export interface RejectInfo {
  code: ErrorCode;
  message: string;
  retryable: boolean;
}
