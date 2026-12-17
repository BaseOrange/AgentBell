import { deflateSync } from 'node:zlib';
import qrcodeFactory from 'qrcode-generator';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

export interface QrPngOptions {
  /** Pixels per QR module. Defaults to 6 (plus a 4-module quiet zone). */
  scale?: number;
  margin?: number;
}

/**
 * Render the AgentBell invite link as a plain black-on-white 8-bit grayscale
 * PNG. Phones scan light-background codes more reliably than an inverted dark
 * UI image, and the PNG stays self-contained in the MCP tool result.
 */
export function renderQrPng(payload: string, options: QrPngOptions = {}): Buffer {
  if (typeof payload !== 'string' || payload.length === 0 || payload.length > 2048) {
    throw new Error('QR payload must be a non-empty string of at most 2048 characters');
  }
  const qr = qrcodeFactory(0, 'M');
  qr.addData(payload, 'Byte');
  qr.make();
  const count = qr.getModuleCount();
  const scale = Math.max(2, Math.min(16, Math.floor(options.scale ?? 6)));
  const margin = Math.max(2, Math.min(12, Math.floor(options.margin ?? 4)));
  const side = (count + margin * 2) * scale;
  if (side > 1400) throw new Error('QR code is too large to render');

  const raw = Buffer.alloc((side + 1) * side, 255);
  for (let y = 0; y < side; y += 1) {
    raw[y * (side + 1)] = 0; // PNG filter: None
  }
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.isDark(row, col)) continue;
      const x0 = (margin + col) * scale;
      const y0 = (margin + row) * scale;
      for (let dy = 0; dy < scale; dy += 1) {
        const lineStart = (y0 + dy) * (side + 1) + 1 + x0;
        raw.fill(0, lineStart, lineStart + scale);
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(side, 0);
  ihdr.writeUInt32BE(side, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
