// The size of a picture is read from the first bytes of its file, for four kinds of file, without any library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageSize } from '../server/image-size.mjs';
import { picture } from '../tools/png.mjs';

const be16 = n => [n >> 8, n & 255];
/** A JPEG's first segments: optional EXIF with an orientation, then a start-of-frame carrying the size. */
function jpeg(width, height, { orientation, marker = 0xc0, padding = 0 } = {}) {
  const parts = [[0xff, 0xd8], [0xff, 0xe0, ...be16(16), ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]];
  if (orientation) {
    // "Exif\0\0", a little-endian TIFF header, one directory entry: tag 0x0112 (orientation), type SHORT, count 1.
    const tiff = [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0, 0, 0, 0, 0];
    const body = [...Buffer.from('Exif\0\0'), ...tiff, ...new Array(padding).fill(0)];
    parts.push([0xff, 0xe1, ...be16(body.length + 2), ...body]);
  }
  parts.push([0xff, marker, ...be16(17), 8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.from(parts.flat());
}

test('PNG: the size written in its header', () => {
  assert.deepEqual(imageSize(picture(37, 21, () => [9, 9, 9])), { width: 37, height: 21, type: 'png' });
});

test('GIF: the logical screen size', () => {
  const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.from([0x40, 0x01, 0xf0, 0x00, 0, 0, 0])]);
  assert.deepEqual(imageSize(gif), { width: 320, height: 240, type: 'gif' });
});

test('JPEG: the size from its start of frame, plain and progressive', () => {
  assert.deepEqual(imageSize(jpeg(1200, 800)), { width: 1200, height: 800, type: 'jpeg' });
  assert.deepEqual(imageSize(jpeg(640, 480, { marker: 0xc2 })), { width: 640, height: 480, type: 'jpeg' });
});

test('JPEG stored sideways by a camera: the two numbers are given as the picture is shown', () => {
  assert.deepEqual(imageSize(jpeg(4000, 3000, { orientation: 6 })), { width: 3000, height: 4000, type: 'jpeg' });
  assert.deepEqual(imageSize(jpeg(4000, 3000, { orientation: 8 })), { width: 3000, height: 4000, type: 'jpeg' });
  assert.deepEqual(imageSize(jpeg(4000, 3000, { orientation: 3 })), { width: 4000, height: 3000, type: 'jpeg' }, 'upside down keeps its shape');
  assert.deepEqual(imageSize(jpeg(4000, 3000, { orientation: 1 })), { width: 4000, height: 3000, type: 'jpeg' });
});

test('JPEG cut off before its size: nothing is guessed', () => {
  const whole = jpeg(900, 600, { orientation: 6, padding: 5000 });
  assert.equal(imageSize(whole.subarray(0, 2000)), null, 'the size lies beyond what was read');
  assert.deepEqual(imageSize(whole), { width: 600, height: 900, type: 'jpeg' });
});

test('WebP: lossy, lossless and extended', () => {
  const riff = (kind, body) => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.from(kind), Buffer.alloc(4), Buffer.from(body)]);
  // lossy: three bytes of frame tag, the start code 9d 01 2a, then 14 bits of width and of height
  assert.deepEqual(imageSize(riff('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 0x20, 0x03, 0x58, 0x02, 0, 0])), { width: 800, height: 600, type: 'webp' });
  // lossless: 0x2f, then width-1 and height-1 packed 14 bits each (799 and 599)
  const packed = Buffer.alloc(4); packed.writeUInt32LE((799) | (599 << 14));
  assert.deepEqual(imageSize(riff('VP8L', [0x2f, ...packed, 0, 0, 0, 0, 0, 0, 0])), { width: 800, height: 600, type: 'webp' });
  // extended: flags, three reserved bytes, then width-1 and height-1 as 24 bits each
  assert.deepEqual(imageSize(riff('VP8X', [0, 0, 0, 0, 0x1f, 0x03, 0, 0x57, 0x02, 0, 0, 0])), { width: 800, height: 600, type: 'webp' });
});

test('what is not a picture this reads gives null, never a guess', () => {
  assert.equal(imageSize(Buffer.from('just some text, long enough to look at')), null);
  assert.equal(imageSize(Buffer.alloc(4)), null);
  assert.equal(imageSize(null), null);
  assert.equal(imageSize(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVEfmt '), Buffer.alloc(20)])), null, 'a sound file is not a picture');
});
