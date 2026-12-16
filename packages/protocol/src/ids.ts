import {
  CROCKFORD,
  DEVICE_ID_RE,
  HOST_ID_RE,
  PAIRING_ID_RE,
  PROTOCOL_VERSION,
} from './constants.ts';

const encoder = new TextEncoder();
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function utf8(value: string): Uint8Array {
  return encoder.encode(value);
}

export function hexEncode(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

export function hexDecode(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) throw new Error('invalid hex');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function encodeBytes(bytes: Uint8Array, alphabet: string, padded: boolean): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    out += alphabet[b0 >> 2];
    out += alphabet[((b0 & 0x03) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? alphabet[((b1 & 0x0f) << 2) | (b2 >> 6)] : padded ? '=' : '';
    out += i + 2 < bytes.length ? alphabet[b2 & 0x3f] : padded ? '=' : '';
  }
  return out;
}

function decodeBytes(text: string, alphabet: string): Uint8Array {
  let clean = text;
  if (clean.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) throw new Error('invalid base64');
  const padded = clean.endsWith('=') || clean.length % 4 === 0 ? clean : clean + '='.repeat(4 - (clean.length % 4));
  const out: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c0 = alphabet.indexOf(padded[i]!);
    const c1 = alphabet.indexOf(padded[i + 1]!);
    if (c0 < 0 || c1 < 0) throw new Error('invalid base64');
    const eq2 = padded[i + 2] === '=';
    const eq3 = padded[i + 3] === '=';
    const c2 = eq2 ? 0 : alphabet.indexOf(padded[i + 2]!);
    const c3 = eq3 ? 0 : alphabet.indexOf(padded[i + 3]!);
    if (c2 < 0 || c3 < 0) throw new Error('invalid base64');
    out.push((c0 << 2) | (c1 >> 4));
    if (!eq2) out.push(((c1 & 0x0f) << 4) | (c2 >> 2));
    if (!eq3) {
      if (eq2) throw new Error('invalid base64 padding');
      out.push(((c2 & 0x03) << 6) | c3);
    }
  }
  return new Uint8Array(out);
}

export function bytesToBase64(bytes: Uint8Array): string {
  return encodeBytes(bytes, B64, true);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return encodeBytes(bytes, B64URL, false);
}

export function base64ToBytes(text: string): Uint8Array {
  return decodeBytes(text, B64);
}

export function base64UrlToBytes(text: string): Uint8Array {
  return decodeBytes(text.replace(/-/g, '+').replace(/_/g, '/'), B64);
}

const webCrypto = (): Crypto => {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c?.subtle) throw new Error('Web Crypto API is required');
  return c;
};

export function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  webCrypto().getRandomValues(out);
  return out;
}

export function randomHex(bytes: number): string {
  return hexEncode(randomBytes(bytes));
}

export function newHostId(): string {
  return `host_${randomHex(8)}`;
}

export function newDeviceId(): string {
  return `dev_${randomHex(8)}`;
}

export function newPairingId(): string {
  return `pair_${randomHex(8)}`;
}

/** 256-bit device token, 43 chars base64url without padding. */
export function newDeviceToken(): string {
  return bytesToBase64Url(randomBytes(32));
}

/** 256-bit QR claim secret, 43 chars base64url without padding. */
export function newClaimSecret(): string {
  return bytesToBase64Url(randomBytes(32));
}

export function newSnapshotId(): string {
  return `snap_${randomHex(8)}`;
}

export function newNonce16(): string {
  return bytesToBase64(randomBytes(16));
}

/** 40-bit manual code rendered as 8 Crockford Base32 characters. */
export function newManualCode(): string {
  const bytes = randomBytes(5);
  let value = 0n;
  for (const b of bytes) value = (value << 8n) | BigInt(b);
  let out = '';
  for (let i = 7; i >= 0; i--) out += CROCKFORD[Number((value >> BigInt(i * 5)) & 31n)];
  return out;
}

/** Normalize user input: uppercase, strip separators, map ambiguous O→0, I/L→1. */
export function normalizeManualCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

export function isValidManualCode(input: string): boolean {
  const n = normalizeManualCode(input);
  return n.length === 8 && [...n].every((ch) => CROCKFORD.includes(ch));
}

export function formatManualCode(code: string): string {
  const n = normalizeManualCode(code);
  return n.length === 8 ? `${n.slice(0, 4)}-${n.slice(4)}` : n;
}

export function isValidHostId(value: unknown): value is string {
  return typeof value === 'string' && HOST_ID_RE.test(value);
}

export function isValidDeviceId(value: unknown): value is string {
  return typeof value === 'string' && DEVICE_ID_RE.test(value);
}

export function isValidPairingId(value: unknown): value is string {
  return typeof value === 'string' && PAIRING_ID_RE.test(value);
}

/** SHA-256 digest bytes (Web Crypto; works on Node 20+ and modern WebViews). */
export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await webCrypto().subtle.digest('SHA-256', bytes));
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  return hexEncode(await sha256(bytes));
}

export async function sha256HexOfText(text: string): Promise<string> {
  return sha256Hex(utf8(text));
}

export function eventIdMaterial(hostId: string, sessionId: string, turn: number): string {
  return `agb:v1:${hostId}:${sessionId}:${turn}`;
}

/**
 * event_id = notification_id = first 32 lowercase hex chars of
 * sha256("agb:v1:" + host_id + ":" + session_id + ":" + turn).
 */
export async function computeEventId(hostId: string, sessionId: string, turn: number): Promise<string> {
  return (await sha256HexOfText(eventIdMaterial(hostId, sessionId, turn))).slice(0, 32);
}

export async function hkdfSha256(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  lengthBytes: number,
): Promise<Uint8Array> {
  const subtle = webCrypto().subtle;
  const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource },
    key,
    lengthBytes * 8,
  );
  return new Uint8Array(bits);
}

/** ble_root = HKDF-SHA256(ikm=token_bytes, salt="agb:v1:ble-root", info=host_id+":"+device_id, 32). */
export async function deriveBleRoot(tokenBase64Url: string, hostId: string, deviceId: string): Promise<Uint8Array> {
  return hkdfSha256(
    base64UrlToBytes(tokenBase64Url),
    utf8('agb:v1:ble-root'),
    utf8(`${hostId}:${deviceId}`),
    32,
  );
}

/** k_ble = HKDF-SHA256(ikm=ble_root, salt=client_nonce||server_nonce, info="agb:v1:ble-session:"+host_id+":"+device_id, 32). */
export async function deriveBleSessionKey(
  bleRoot: Uint8Array,
  clientNonce: Uint8Array,
  serverNonce: Uint8Array,
  hostId: string,
  deviceId: string,
): Promise<Uint8Array> {
  if (clientNonce.length !== 16 || serverNonce.length !== 16) throw new Error('BLE nonces must be 16 bytes');
  const salt = new Uint8Array(32);
  salt.set(clientNonce, 0);
  salt.set(serverNonce, 16);
  return hkdfSha256(
    bleRoot,
    salt,
    utf8(`agb:v1:ble-session:${hostId}:${deviceId}`),
    32,
  );
}

export async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const subtle = webCrypto().subtle;
  const cryptoKey = await subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle.sign('HMAC', cryptoKey, data as BufferSource));
}

export async function verifyHmacSha256(key: Uint8Array, data: Uint8Array, mac: Uint8Array): Promise<boolean> {
  const expected = await hmacSha256(key, data);
  return timingSafeEqual(expected, mac);
}

/** Constant-time comparison for equal-length byte arrays. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** Display certificate fingerprint as 8 groups of 4 lowercase hex chars. */
export function formatFingerprint(rawHex: string): string {
  const lower = rawHex.toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(lower)) return lower;
  return lower.match(/.{4}/g)!.join(' ');
}

export { PROTOCOL_VERSION };
