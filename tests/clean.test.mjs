// "Clean" as a drawing reference: one subject, near the middle, on a plain ground. Made-up pictures only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanness, CLEAN_ENOUGH } from '../web/core/clean.js';

const W = 72, H = 96;
const rgba = (w, h, paint) => { const out = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = paint(x, y); out.set([r, g, b, 255], 4 * (y * w + x)); } return out; };
let seed = 7;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const judge = paint => cleanness(rgba(W, H, paint), W, H);

test('one subject in the middle of a plain ground is clean, on a light ground or a dark one', () => {
  const light = judge((x, y) => (Math.hypot(x - 36, y - 48) < 20 ? [150, 60, 40] : [228, 224, 218]));
  const dark = judge((x, y) => (Math.hypot(x - 36, y - 46) < 18 ? [210, 190, 170] : [18, 18, 20]));
  assert.ok(light.clean, JSON.stringify(light)); assert.ok(dark.clean, JSON.stringify(dark));
  assert.ok(light.centre < 0.1, 'its weight is in the middle');
});

test('a head and shoulders running off the bottom of the frame is still clean (three plain sides are enough)', () => {
  const bust = judge((x, y) => (Math.hypot(x - 36, y - 38) < 15 || (y > 62 && Math.abs(x - 36) < 26 - (96 - y) * 0.2) ? [120, 85, 70] : [40, 42, 46]));
  assert.ok(bust.clean, JSON.stringify(bust));
});

test('a busy picture, an empty one and a whole scene are not clean', () => {
  const busy = judge(() => { const v = Math.floor(255 * random()); return [v, (v * 7) % 255, 255 - v]; });
  const empty = judge(() => [30, 30, 30]);
  const scene = judge((x, y) => (y < 40 ? [150 + y, 180 + y, 220] : [60 + ((x * 13 + y * 7) % 50), 90 + ((x * 5 + y * 11) % 60), 40]));
  for (const [name, v] of [['busy', busy], ['empty', empty], ['scene', scene]]) assert.ok(!v.clean && v.score < CLEAN_ENOUGH, `${name}: ${JSON.stringify(v)}`);
});

test('the same subject in a corner scores lower than in the middle', () => {
  const middle = judge((x, y) => (Math.hypot(x - 36, y - 48) < 14 ? [40, 40, 40] : [230, 230, 230]));
  const corner = judge((x, y) => (Math.hypot(x - 14, y - 16) < 14 ? [40, 40, 40] : [230, 230, 230]));
  assert.ok(middle.score > corner.score + 0.5, `${middle.score} > ${corner.score}`);
  assert.ok(corner.centre > 0.4);
});

test('it needs only a small copy, and does not choke on a tiny or odd-shaped one', () => {
  for (const [w, h] of [[8, 8], [96, 20], [20, 96]]) {
    const v = cleanness(rgba(w, h, (x, y) => (Math.abs(x - w / 2) < w / 5 && Math.abs(y - h / 2) < h / 5 ? [0, 0, 0] : [255, 255, 255])), w, h);
    assert.ok(Number.isFinite(v.score), `${w}×${h}`);
  }
});
