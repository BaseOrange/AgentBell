import { BLE, LIMITS } from './constants.ts';
import { ProtocolError } from './validation.ts';

export const ABF_HEADER_BYTES = 4;

export interface AbfPacket {
  version: number;
  flags: number;
  index: number;
  payload: Uint8Array;
}

export function maxAbfFragment(mtu: number): number {
  const size = mtu - 3 - ABF_HEADER_BYTES;
  if (!Number.isInteger(mtu) || size < 1) throw new ProtocolError('BAD_FRAGMENT', 'MTU is too small');
  return size;
}

export function encodeAbf(index: number, payload: Uint8Array, flags: number): Uint8Array {
  if (!Number.isInteger(index) || index < 0 || index > 0xffff) throw new ProtocolError('BAD_FRAGMENT', 'fragment index out of range');
  const out = new Uint8Array(ABF_HEADER_BYTES + payload.length);
  out[0] = BLE.abfVersion;
  out[1] = flags;
  out[2] = (index >> 8) & 0xff;
  out[3] = index & 0xff;
  out.set(payload, ABF_HEADER_BYTES);
  return out;
}

export function decodeAbf(packet: Uint8Array): AbfPacket {
  if (packet.length < ABF_HEADER_BYTES) throw new ProtocolError('BAD_FRAGMENT', 'fragment header is too short');
  const version = packet[0]!;
  const flags = packet[1]!;
  if (version !== BLE.abfVersion) throw new ProtocolError('BAD_FRAGMENT', 'unsupported ABF version');
  if ((flags & ~(BLE.flagStart | BLE.flagEnd)) !== 0) throw new ProtocolError('BAD_FRAGMENT', 'unknown ABF flags');
  return {
    version,
    flags,
    index: (packet[2]! << 8) | packet[3]!,
    payload: packet.subarray(ABF_HEADER_BYTES),
  };
}

/** Split one binary message into ABF packets with payload ≤ mtu-3-4 bytes. */
export function encodeAbfFrames(data: Uint8Array, mtu: number): Uint8Array[] {
  const maxPayload = maxAbfFragment(mtu);
  if (data.length > LIMITS.bleMessageBytes) throw new ProtocolError('PAYLOAD_TOO_LARGE', 'BLE message exceeds 16 KiB');
  const frames: Uint8Array[] = [];
  if (data.length === 0) {
    return [encodeAbf(0, new Uint8Array(0), BLE.flagStart | BLE.flagEnd)];
  }
  let index = 0;
  for (let offset = 0; offset < data.length; offset += maxPayload) {
    if (index > 0xffff) throw new ProtocolError('PAYLOAD_TOO_LARGE', 'too many BLE fragments');
    const end = Math.min(data.length, offset + maxPayload);
    let flags = 0;
    if (offset === 0) flags |= BLE.flagStart;
    if (end === data.length) flags |= BLE.flagEnd;
    frames.push(encodeAbf(index, data.subarray(offset, end), flags));
    index += 1;
  }
  return frames;
}

/**
 * Reassembles packets from one BLE transport. Out-of-order, duplicate, missing
 * start, missing end and oversized transfers are rejected with BAD_FRAGMENT or
 * PAYLOAD_TOO_LARGE. A new START discards an incomplete previous transfer only
 * after the caller has been warned by an exception? Here it cleanly restarts.
 */
export class AbfReassembler {
  private chunks: Uint8Array[] = [];
  private expected = 0;
  private startedAt: number | null = null;
  private total = 0;
  private started = false;
  private readonly mtu: number;
  private readonly now: () => number;
  private readonly timeoutMs: number;

  constructor(mtu: number, now: () => number = () => Date.now(), timeoutMs = LIMITS.fragmentTimeoutMs) {
    maxAbfFragment(mtu);
    this.mtu = mtu;
    this.now = now;
    this.timeoutMs = timeoutMs;
  }

  push(packetBytes: Uint8Array): Uint8Array | null {
    const packet = decodeAbf(packetBytes);
    if (packet.payload.length > maxAbfFragment(this.mtu)) {
      this.reset();
      throw new ProtocolError('BAD_FRAGMENT', 'fragment exceeds MTU payload');
    }
    const now = this.now();
    if (this.startedAt !== null && now - this.startedAt > this.timeoutMs) {
      this.reset();
      throw new ProtocolError('BAD_FRAGMENT', 'fragment timeout');
    }
    const isStart = (packet.flags & BLE.flagStart) !== 0;
    const isEnd = (packet.flags & BLE.flagEnd) !== 0;

    if (isStart) {
      // A repeated START always begins a new transfer. Incomplete old data is dropped.
      this.reset();
      this.started = true;
      this.startedAt = now;
    }
    if (!this.started) throw new ProtocolError('BAD_FRAGMENT', 'missing start fragment');
    if (packet.index !== this.expected) {
      this.reset();
      throw new ProtocolError('BAD_FRAGMENT', 'out-of-order fragment');
    }
    this.expected += 1;
    this.chunks.push(packet.payload);
    this.total += packet.payload.length;
    if (this.total > LIMITS.bleMessageBytes) {
      this.reset();
      throw new ProtocolError('PAYLOAD_TOO_LARGE', 'BLE message exceeds 16 KiB');
    }
    if (!isEnd) return null;

    const out = new Uint8Array(this.total);
    let cursor = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, cursor);
      cursor += chunk.length;
    }
    this.reset();
    return out;
  }

  reset(): void {
    this.chunks = [];
    this.expected = 0;
    this.startedAt = null;
    this.total = 0;
    this.started = false;
  }
}
