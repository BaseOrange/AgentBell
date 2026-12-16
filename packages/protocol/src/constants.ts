/** Shared constants for AgentBell protocol v1 (docs/05-protocol-api.md). */

export const PROTOCOL_VERSION = 1 as const;
export const WS_PATH = '/agentbell/v1';
export const WS_SUBPROTOCOL = 'agentbell.v1';
export const DEFAULT_LAN_PORT = 47820;

export const LIMITS = {
  reqId: 32,
  lanMessageBytes: 64 * 1024,
  bleMessageBytes: 16 * 1024,
  bleDefaultMtu: 247,
  bleMinMtu: 23,
  title: 120,
  activityText: 80,
  toolName: 48,
  summary: 160,
  hostName: 32,
  connectorName: 48,
  deviceName: 40,
  snapshotSessions: 100,
  snapshotTurns: 200,
  // Base64 expands bytes by 4/3. These leave room for the JSON envelope inside
  // the 64 KiB LAN / 16 KiB BLE message ceiling (docs/05 §5.2).
  snapshotLanChunkBytes: 45 * 1024,
  snapshotBleChunkBytes: 10 * 1024,
  eventLogEntries: 2000,
  eventLogDays: 7,
  snapshotReassemblies: 3,
  replayCacheEntries: 200,
  notifiedEntries: 200,
  freshnessMs: 120_000,
  futureSkewMs: 5 * 60_000,
  pastSkewMs: 24 * 60 * 60_000,
  lanHeartbeatMs: 30_000,
  bleHeartbeatMs: 60_000,
  lanIdleTimeoutMs: 90_000,
  bleIdleTimeoutMs: 180_000,
  lanHandshakeTimeoutMs: 10_000,
  fragmentTimeoutMs: 10_000,
  pairWindowMs: 5 * 60_000,
  pairMaxAttempts: 5,
  defaultDedupeTtlDays: 7,
} as const;

export const BLE = {
  serviceUuid: 'a9e0b001-7c3d-4f6e-9b1a-2d5c8e7f4a10',
  rxUuid: 'a9e0b002-7c3d-4f6e-9b1a-2d5c8e7f4a10',
  txUuid: 'a9e0b003-7c3d-4f6e-9b1a-2d5c8e7f4a10',
  infoUuid: 'a9e0b004-7c3d-4f6e-9b1a-2d5c8e7f4a10',
  abfVersion: 0x01,
  flagStart: 0x01,
  flagEnd: 0x02,
  infoValue: 'agentbell/1',
} as const;

export const MDNS = {
  serviceType: '_agentbell._tcp.local',
  txtKeys: ['host_id', 'name', 'agent', 'v', 'port', 'pairing'],
} as const;

export const ACTION_NEEDED = '需要你处理';

/** All protocol error codes, docs/05 §9. */
export const ERROR_CODES = [
  'BAD_REQUEST',
  'UNSUPPORTED_VERSION',
  'NOT_AUTHENTICATED',
  'TOKEN_REVOKED',
  'PAIRING_REQUIRED',
  'PAIR_WINDOW_CLOSED',
  'PAIR_FAILED',
  'PAIR_LOCKED',
  'CURSOR_TOO_OLD',
  'CURSOR_EPOCH_MISMATCH',
  'SNAPSHOT_INVALID',
  'PAYLOAD_TOO_LARGE',
  'BAD_FRAGMENT',
  'BAD_HMAC',
  'RATE_LIMITED',
  'PAIR_TIMEOUT',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** WebSocket close codes defined by docs/05. */
export const CLOSE_CODES = {
  normal: 1000,
  replaced: 4001,
  revoked: 4003,
} as const;

export const HOST_ID_RE = /^host_[0-9a-f]{16}$/;
export const DEVICE_ID_RE = /^dev_[0-9a-f]{16}$/;
export const PAIRING_ID_RE = /^pair_[0-9a-f]{16}$/;
export const SESSION_ID_RE = /^ses_[A-Za-z0-9_-]{1,60}$/;
export const EVENT_ID_RE = /^[0-9a-f]{32}$/;
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const CLAIM_SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
export const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
