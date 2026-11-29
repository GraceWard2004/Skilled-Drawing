// The study tools on pictures whose right answer is known: a colour picked from a flat field, the main colours of a
// two-colour picture, value groups of a picture that has exactly two values, lines around a square, and the
// paint-mixing model's own promises.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../web/core/form-engine.js';
import { PIGMENTS, mixPigments, suggestMix, colorDistance, parseHex } from '../web/core/pigments.js';
import { analysisSize, sampleColour, valueOf, greyOf, describeColour, mainColours, wholeParts, paintGroups, spreadTones, groupShares, hexOf } from '../web/core/study.js';

/** An RGBA picture from a rule for each pixel. */
function rgba(width, height, paint) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const [r, g, b] = paint(x, y); out.set([r, g, b, 255], (y * width + x) * 4); }
  return out;
}

test('the working size keeps the proportions and never enlarges', () => {
  assert.deepEqual(analysisSize(4000, 3000), { width: 640, height: 480 });
  assert.deepEqual(analysisSize(3000, 4000), { width: 480, height: 640 });
  assert.deepEqual(analysisSize(300, 200), { width: 300, height: 200 });
  assert.deepEqual(analysisSize(2000, 1000, 1600), { width: 1600, height: 800 });
});

test('a picked colour is the average of a small patch, in the way light adds up', () => {
  const flat = rgba(40, 40, () => [200, 120, 40]);
  assert.deepEqual(sampleColour(flat, 40, 40, 20, 20, 3), { rgb: [200, 120, 40], hex: '#c87828' });
  assert.deepEqual(sampleColour(flat, 40, 40, -50, 900, 3).rgb, [200, 120, 40], 'a point outside is taken at the nearest edge');
  // Half black, half white: the average of the light is a light grey (188), not the middle number 128.
  const split = rgba(40, 40, x => (x < 20 ? [0, 0, 0] : [255, 255, 255]));
  const edge = sampleColour(split, 40, 40, 19.5, 20, 6).rgb;
  assert.ok(edge[0] > 170 && edge[0] < 200, `linear average, got ${edge[0]}`);
  assert.deepEqual(sampleColour(split, 40, 40, 5, 5, 0).rgb, [0, 0, 0], 'a radius of nothing is the one pixel');
});

test('value: ten steps from black to white, with the grey of equal lightness', () => {
  assert.equal(valueOf([0, 0, 0]).step, 0); assert.equal(valueOf([255, 255, 255]).step, 10);
  assert.equal(valueOf([119, 119, 119]).step, 5, 'middle grey is the middle of the scale');
  // Pure yellow is far lighter than pure blue, though both are "full" colours.
  assert.ok(valueOf([255, 255, 0]).step >= 9); assert.ok(valueOf([0, 0, 255]).step <= 4);
  assert.equal(greyOf(0), '#000000'); assert.equal(greyOf(1), '#ffffff');
  const grey = valueOf([200, 60, 60]).grey, v = parseInt(grey.slice(1, 3), 16);
  assert.ok(Math.abs(valueOf([v, v, v]).lightness - valueOf([200, 60, 60]).lightness) < 1.5, 'the grey swatch is as light as the colour');
  assert.equal(hexOf([300, -4, 15.6]), '#ff0010');
});

test('a colour gets a plain name', () => {
  assert.equal(describeColour([128, 128, 128]), 'near neutral');
  assert.equal(describeColour([220, 30, 30]), 'red'); assert.equal(describeColour([30, 60, 200]), 'blue'); assert.equal(describeColour([240, 220, 40]), 'yellow');
  assert.equal(describeColour([120, 90, 60]), 'muted orange', 'a brown is an orange turned down');
  assert.equal(describeColour([90, 140, 90]), 'muted green');
  assert.match(describeColour([140, 130, 120]), /^greyed /);
});

test('the main colours of a picture: its colours and how much of it each covers', () => {
  const two = rgba(60, 40, x => (x < 45 ? [200, 30, 30] : [20, 40, 160]));
  const found = mainColours(two, 60, 40, 6);
  assert.equal(found.length, 2, 'six were asked for, the picture has two');
  assert.deepEqual(found[0].rgb, [200, 30, 30]); assert.ok(Math.abs(found[0].share - 0.75) < 0.03);
  assert.deepEqual(found[1].rgb, [20, 40, 160]); assert.equal(found[1].hex, '#1428a0');
  assert.ok(Math.abs(found.reduce((sum, c) => sum + c.share, 0) - 1) < 1e-9);
  assert.deepEqual(mainColours(two, 60, 40, 6), found, 'the same picture always gives the same answer');
  assert.deepEqual(mainColours(new Uint8ClampedArray(16), 2, 2), [], 'a wholly transparent picture has none');
});

test('a recipe in whole parts, with “a touch” for what is too little to measure', () => {
  assert.deepEqual(wholeParts([{ id: 'a', parts: 0.6 }, { id: 'b', parts: 0.3 }, { id: 'c', parts: 0.1 }]), [{ id: 'a', parts: 6, touch: false }, { id: 'b', parts: 3, touch: false }, { id: 'c', parts: 1, touch: false }]);
  assert.deepEqual(wholeParts([{ id: 'b', parts: 0.02 }, { id: 'a', parts: 0.98 }]), [{ id: 'a', parts: 1, touch: false }, { id: 'b', parts: null, touch: true }]);
  // 0.94 to 0.06 would be "16 parts to 1": nobody counts out sixteen, so the larger amount is capped.
  const capped = wholeParts([{ id: 'a', parts: 0.94 }, { id: 'b', parts: 0.06 }]);
  assert.equal(capped[0].parts, 12); assert.equal(capped[1].parts, 1);
  assert.deepEqual(wholeParts([{ id: 'a', parts: 1 }]), [{ id: 'a', parts: 1, touch: false }]);
  assert.deepEqual(wholeParts([{ id: 'a', parts: 0 }, { id: 'b', parts: 0.5 }, { id: 'c', parts: 0.5 }]).map(p => p.id), ['b', 'c']);
});

test('value groups: a picture of two values comes back as two groups, each where it belongs', () => {
  const W = 120, H = 80, picture = rgba(W, H, x => (x < 48 ? [40, 40, 40] : [210, 210, 210]));
  const L = F.lightness(picture, W, H), found = F.valueGroups(L, W, H, { groups: 2, smoothing: 2 });
  assert.equal(found.groups, 2);
  assert.equal(found.labels[40 * W + 10], 0, 'the dark side is the darker group'); assert.equal(found.labels[40 * W + 100], 1);
  assert.ok(found.tones[0] < 0.3 && found.tones[1] > 0.7);
  const shares = groupShares(found.labels, found.groups);
  assert.ok(Math.abs(shares[0] - 0.4) < 0.03 && Math.abs(shares[1] - 0.6) < 0.03, shares.join(' '));
  // Asked for five, a two-value picture still has two: nothing is invented.
  assert.equal(F.valueGroups(L, W, H, { groups: 5, smoothing: 2 }).groups, 2);
  // A flat picture has one.
  assert.equal(F.valueGroups(F.lightness(rgba(40, 40, () => [128, 128, 128]), 40, 40), 40, 40, { groups: 3 }).groups, 1);

  const pixels = paintGroups(found.labels, found.groups, found.tones, W, H);
  assert.equal(pixels[3], 255); assert.ok(pixels[(40 * W + 10) * 4] < pixels[(40 * W + 100) * 4], 'painted dark where it is dark');
  assert.deepEqual([...new Set(Array.from({ length: W * H }, (_, i) => pixels[i * 4]))].length, 2, 'two flat greys and nothing between');
  assert.deepEqual(spreadTones(3).map(t => Number(t.toFixed(2))), [0.08, 0.53, 0.98]);
  const outside = paintGroups(Int32Array.from([0, 2]), 2, [0.2, 0.8], 2, 1);
  assert.equal(outside[3], 255); assert.equal(outside[7], 0, 'what lies outside the study is left clear');
});

test('lines: a light square on a dark ground gives lines along its edge and none elsewhere', () => {
  const W = 120, H = 120, picture = rgba(W, H, (x, y) => (x >= 35 && x < 85 && y >= 35 && y < 85 ? [230, 230, 230] : [30, 30, 30]));
  const lines = F.cannyLines(F.lightness(picture, W, H), W, H, { sigma: 1.4, low: 0.04, high: 0.1 });
  assert.ok(lines.length >= 1);
  const points = lines.flat(), near = ([x, y]) => Math.min(Math.abs(x - 35), Math.abs(x - 85), Math.abs(y - 35), Math.abs(y - 85)) < 4 && x > 28 && x < 92 && y > 28 && y < 92;
  assert.ok(points.every(near), 'every point lies along the square’s edge');
  assert.ok(F.lineLength(points) > 150, 'and together they go most of the way round');
  assert.match(F.pathData(lines), /^M[\d.]+ [\d.]+L/);
  assert.deepEqual(F.cannyLines(F.lightness(rgba(60, 60, () => [128, 128, 128]), 60, 60), 60, 60), [], 'a flat picture has no edges');
});

test('the subject of a picture with a plain background is found; a busy picture has none', () => {
  const W = 160, H = 120, disc = rgba(W, H, (x, y) => (Math.hypot(x - 80, y - 60) < 32 ? [60, 40, 30] : [225, 222, 216]));
  const found = F.subjectMask(disc, W, H);
  assert.equal(found.ground, true);
  assert.equal(found.mask[60 * W + 80], 1, 'the middle of the disc is subject'); assert.equal(found.mask[5 * W + 5], 0, 'the corner is background');
  const outline = F.silhouette(found.mask, W, H);
  assert.equal(outline.length, 1); assert.ok(outline[0].every(([x, y]) => Math.abs(Math.hypot(x - 80, y - 60) - 32) < 4), 'the outline follows the disc');

  let seed = 5; const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const busy = rgba(W, H, (x, y) => { const v = Math.floor(60 + 140 * ((Math.sin(x / 7) + Math.cos(y / 5) + 2) / 4) + 40 * random()); return [v, 255 - v, (x * 3 + y * 2) % 255]; });
  const none = F.subjectMask(busy, W, H);
  assert.equal(none.ground, false); assert.ok(!none.mask, 'nothing is invented where there is no plain background');
});

test('the paint-mixing model keeps its own promises', () => {
  assert.equal(PIGMENTS.length, 9);
  for (const p of PIGMENTS) assert.equal(mixPigments([{ id: p.id, parts: 1 }]).hex, p.hex, 'one paint alone is its own swatch');
  const blue = mixPigments([{ id: 'PB29', parts: 1 }]), sum = c => c.rgb.reduce((a, b) => a + b);
  assert.ok(sum(mixPigments([{ id: 'PB29', parts: 1 }, { id: 'PW6', parts: 1 }])) > sum(blue), 'white lightens');
  assert.ok(sum(mixPigments([{ id: 'PB29', parts: 1 }, { id: 'PBk9', parts: 1 }])) < sum(blue), 'black darkens');
  assert.equal(mixPigments([{ id: 'PY74', parts: 2 }, { id: 'PB29', parts: 1 }]).hex, mixPigments([{ id: 'PY74', parts: 200 }, { id: 'PB29', parts: 100 }]).hex, 'only the proportions matter');
  for (const bad of [[], [{ id: 'not-a-paint', parts: 1 }], [{ id: 'PW6', parts: -1 }], [{ id: 'PW6', parts: NaN }], [{ id: 'PW6', parts: 0 }]]) assert.throws(() => mixPigments(bad));

  // A colour that is a mix of two of the paints is found again, and the same way every time.
  const target = mixPigments([{ id: 'PY74', parts: 0.4 }, { id: 'PB29', parts: 0.6 }]).hex, found = suggestMix(target);
  assert.ok(colorDistance(found.hex, target) < 2); assert.ok(found.recipe.length <= 3); assert.ok(found.recipe.every(r => r.parts > 0));
  assert.deepEqual(found, suggestMix(target));
  assert.ok(Math.abs(found.recipe.reduce((s, r) => s + r.parts, 0) - 1) < 1e-9, 'the parts are fractions of the whole');
  // It says so when a colour is out of reach, and never claims a measured match.
  assert.ok(suggestMix('#00ff00').advice[0].includes('outside the useful range'));
  assert.ok(found.advice.some(a => a.includes('not a measured')));
  assert.throws(() => suggestMix('red')); assert.throws(() => parseHex('#ff0000bad'));
  assert.equal(colorDistance('#ff0000', '#00ff00'), colorDistance('#00ff00', '#ff0000'));
});
