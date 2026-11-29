// Writes a PNG file from plain red-green-blue pixels. No libraries.
// Used by the starter-picture maker and by the checks (which need small real pictures to put in a test library).
import { deflateSync } from 'node:zlib';

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = bytes => { let x = ~0; for (const v of bytes) x = TABLE[(x ^ v) & 255] ^ (x >>> 8); return (~x) >>> 0; };
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]), length = Buffer.alloc(4), sum = Buffer.alloc(4);
  length.writeUInt32BE(data.length); sum.writeUInt32BE(crc(body));
  return Buffer.concat([length, body, sum]);
};

/**
 * @param {number} width  @param {number} height
 * @param {Uint8Array} rgb three bytes for each pixel, row by row from the top
 * @returns {Buffer} the bytes of a PNG file
 */
export function png(width, height, rgb) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2; // 8 bits, red-green-blue
  // Each row is stored as its difference from the pixel to the left: smooth shading then packs far smaller.
  const stride = width * 3, raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + stride);
    raw[row] = 1;
    for (let x = 0; x < stride; x++) raw[row + 1 + x] = (rgb[y * stride + x] - (x >= 3 ? rgb[y * stride + x - 3] : 0)) & 255;
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** A small picture for the checks: `paint(x, y)` gives [red, green, blue] for each pixel. */
export function picture(width, height, paint) {
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgb.set(paint(x, y), (y * width + x) * 3);
  return png(width, height, rgb);
}
