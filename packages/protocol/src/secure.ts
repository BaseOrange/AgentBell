import { hmacSha256, utf8, verifyHmacSha256 } from './ids.ts';
import { ProtocolError } from './validation.ts';

const MAC_BYTES = 32;
const HEADER_BYTES = 4;

/**
 * BLE secure frame: t (u32 big-endian) || JSON UTF-8 || HMAC-SHA256(k_ble, t || JSON).
 * `t` starts at 0 for every direction and increases by exactly 1 per frame.
 */
export async function sealSecureFrame(t: number, json: string, key: Uint8Array): Promise<Uint8Array> {
  if (!Number.isInteger(t) || t < 0 || t > 0xffffffff) throw new ProtocolError('BAD_HMAC', 'frame counter out of range');
  if (key.length !== 32) throw new ProtocolError('BAD_HMAC', 'secure frame key must be 32 bytes');
  const body = utf8(json);
  const header = new Uint8Array(HEADER_BYTES);
  header[0] = (t >>> 24) & 0xff;
  header[1] = (t >>> 16) & 0xff;
  header[2] = (t >>> 8) & 0xff;
  header[3] = t & 0xff;
  const signed = new Uint8Array(HEADER_BYTES + body.length);
  signed.set(header, 0);
  signed.set(body, HEADER_BYTES);
  const mac = await hmacSha256(key, signed);
  const frame = new Uint8Array(signed.length + MAC_BYTES);
  frame.set(signed, 0);
  frame.set(mac, signed.length);
  return frame;
}

export interface OpenedSecureFrame {
  t: number;
  json: string;
}

export async function openSecureFrame(frame: Uint8Array, key: Uint8Array): Promise<OpenedSecureFrame> {
  if (key.length !== 32) throw new ProtocolError('BAD_HMAC', 'secure frame key must be 32 bytes');
  if (frame.length < HEADER_BYTES + MAC_BYTES) throw new ProtocolError('BAD_HMAC', 'secure frame is too short');
  const signed = frame.subarray(0, frame.length - MAC_BYTES);
  const mac = frame.subarray(frame.length - MAC_BYTES);
  if (!(await verifyHmacSha256(key, signed, mac))) throw new ProtocolError('BAD_HMAC', 'secure frame MAC mismatch');
  const t = ((signed[0]! << 24) | (signed[1]! << 16) | (signed[2]! << 8) | signed[3]!) >>> 0;
  let json: string;
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(signed.subarray(HEADER_BYTES));
  } catch {
    throw new ProtocolError('BAD_HMAC', 'secure frame payload is not UTF-8');
  }
  return { t, json };
}

/** One direction pair for a BLE connection after hello/hello.ok. */
export class SecureFrameChannel {
  private txCounter = 0;
  private expectedRx = 0;
  private readonly key: Uint8Array;

  constructor(key: Uint8Array) {
    if (key.length !== 32) throw new ProtocolError('BAD_HMAC', 'secure frame key must be 32 bytes');
    this.key = key;
  }

  async seal(json: string): Promise<Uint8Array> {
    const t = this.txCounter;
    if (t > 0xffffffff) throw new ProtocolError('BAD_HMAC', 'secure frame counter exhausted');
    const frame = await sealSecureFrame(t, json, this.key);
    this.txCounter += 1;
    return frame;
  }

  async open(frame: Uint8Array): Promise<string> {
    const opened = await openSecureFrame(frame, this.key);
    if (opened.t !== this.expectedRx) throw new ProtocolError('BAD_HMAC', 'secure frame counter mismatch');
    this.expectedRx += 1;
    return opened.json;
  }

  get sent(): number {
    return this.txCounter;
  }

  get received(): number {
    return this.expectedRx;
  }
}
