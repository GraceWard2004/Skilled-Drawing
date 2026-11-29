// The arithmetic behind the study tools, apart from the two carried-over engines (form-engine.js for value groups
// and lines, pigments.js for paint mixing). Pure functions on plain pixel arrays, so they can be tested with numbers.

const toLinear = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toScreen = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const hexOf = rgb => '#' + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');

/** The working size for analysis: the long side at most `max` pixels, which keeps every tool quick. */
export function analysisSize(width, height, max = 640) {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(16, Math.round(width * k)), height: Math.max(16, Math.round(height * k)) };
}

/**
 * The colour at a point: the average of a small round patch, so that one odd pixel (grain, a JPEG speck) does not
 * decide. Averaged in linear light, as light itself adds up.
 * @param {Uint8ClampedArray|Uint8Array} rgba  @param {number} x,y in pixels  @param {number} radius in pixels
 */
export function sampleColour(rgba, width, height, x, y, radius = 3) {
  const cx = clamp(Math.round(x), 0, width - 1), cy = clamp(Math.round(y), 0, height - 1), r = Math.max(0, Math.round(radius));
  let red = 0, green = 0, blue = 0, n = 0;
  for (let py = Math.max(0, cy - r); py <= Math.min(height - 1, cy + r); py++) {
    for (let px = Math.max(0, cx - r); px <= Math.min(width - 1, cx + r); px++) {
      if ((px - cx) ** 2 + (py - cy) ** 2 > r * r + 0.5) continue;
      const i = (py * width + px) * 4;
      red += toLinear(rgba[i]); green += toLinear(rgba[i + 1]); blue += toLinear(rgba[i + 2]); n++;
    }
  }
  const rgb = [red, green, blue].map(v => Math.round(clamp(toScreen(v / n), 0, 255)));
  return { rgb, hex: hexOf(rgb) };
}

/** How light a colour is, as painters count it: 0 is black, 10 is white (CIE lightness divided by ten). */
export function valueOf(rgb) {
  const y = 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
  const lightness = y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
  return { lightness, step: clamp(Math.round(lightness / 10), 0, 10), grey: greyOf(lightness / 100) };
}

/** The neutral grey of a given lightness (0 to 1), as a hex colour. */
export function greyOf(lightness) {
  const l = clamp(lightness, 0, 1) * 100, y = l > 8 ? ((l + 16) / 116) ** 3 : l / 903.3, v = Math.round(clamp(toScreen(y), 0, 255));
  return hexOf([v, v, v]);
}

/** Warm, cool or neutral, and how strong: a rough word for the colour, from its hue and how far it is from grey. */
export function describeColour(rgb) {
  const [r, g, b] = rgb.map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), spread = max - min;
  if (spread < 0.06) return 'near neutral';
  let hue = max === r ? ((g - b) / spread) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  hue = (hue * 60 + 360) % 360;
  const name = hue < 20 || hue >= 340 ? 'red' : hue < 45 ? 'orange' : hue < 70 ? 'yellow' : hue < 160 ? 'green' : hue < 200 ? 'blue-green' : hue < 255 ? 'blue' : hue < 290 ? 'violet' : 'red-violet';
  const strength = spread / (max || 1);
  return `${strength < 0.25 ? 'greyed ' : strength < 0.55 ? 'muted ' : ''}${name}`;
}

/**
 * The main colours of a picture: a handful of colours that between them stand for most of it, with each one's share.
 * Pixels are gathered into `count` groups (k-means on a thinned sample, started from an even spread through the
 * picture's range of lightness, so the same picture always gives the same answer).
 * @returns {{rgb:number[], hex:string, share:number}[]} largest share first
 */
export function mainColours(rgba, width, height, count = 6) {
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 4000))), points = [];
  for (let y = Math.floor(stride / 2); y < height; y += stride) {
    for (let x = Math.floor(stride / 2); x < width; x += stride) {
      const i = (y * width + x) * 4;
      if (rgba[i + 3] < 128) continue;
      points.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
    }
  }
  if (!points.length) return [];
  const light = p => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2], sorted = points.slice().sort((a, b) => light(a) - light(b));
  const k = Math.max(1, Math.min(count, points.length));
  let centres = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) / k) * sorted.length)].slice());
  const owner = new Int32Array(points.length);
  for (let round = 0; round < 12; round++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (let p = 0; p < points.length; p++) {
      let best = 0, nearest = Infinity;
      for (let c = 0; c < centres.length; c++) {
        const d = (points[p][0] - centres[c][0]) ** 2 + (points[p][1] - centres[c][1]) ** 2 + (points[p][2] - centres[c][2]) ** 2;
        if (d < nearest) { nearest = d; best = c; }
      }
      owner[p] = best; const s = sums[best]; s[0] += points[p][0]; s[1] += points[p][1]; s[2] += points[p][2]; s[3]++;
    }
    centres = centres.map((c, i) => (sums[i][3] ? [sums[i][0] / sums[i][3], sums[i][1] / sums[i][3], sums[i][2] / sums[i][3]] : c));
  }
  const counts = new Array(centres.length).fill(0);
  for (const o of owner) counts[o]++;
  // Two groups that came out as nearly the same colour are one colour.
  const out = [];
  centres.map((c, i) => ({ rgb: c.map(Math.round), n: counts[i] })).filter(c => c.n > 0).sort((a, b) => b.n - a.n).forEach(c => {
    const twin = out.find(o => Math.hypot(o.rgb[0] - c.rgb[0], o.rgb[1] - c.rgb[1], o.rgb[2] - c.rgb[2]) < 18);
    if (twin) twin.n += c.n; else out.push(c);
  });
  return out.sort((a, b) => b.n - a.n).map(c => ({ rgb: c.rgb, hex: hexOf(c.rgb), share: c.n / points.length }));
}

/**
 * A mixing recipe in the words a painter uses: whole "parts", smallest first settled as one part, and anything
 * too small to measure called "a touch". `recipe` is [{id, parts}] with parts as fractions that add up to one.
 * @returns {{id:string, parts:number|null, touch:boolean}[]} largest amount first
 */
export function wholeParts(recipe, { touchBelow = 0.04, most = 12 } = {}) {
  const sorted = recipe.filter(r => r.parts > 0).sort((a, b) => b.parts - a.parts);
  const measured = sorted.filter(r => r.parts >= touchBelow), touches = sorted.filter(r => r.parts < touchBelow);
  if (!measured.length) return sorted.map(r => ({ id: r.id, parts: 1, touch: false }));
  const smallest = measured[measured.length - 1].parts;
  // The scale that makes the smallest measured amount one part, unless that needs more parts than anyone would count out.
  let scale = 1 / smallest;
  if (measured[0].parts * scale > most) scale = most / measured[0].parts;
  return [
    ...measured.map(r => ({ id: r.id, parts: Math.max(1, Math.round(r.parts * scale)), touch: false })),
    ...touches.map(r => ({ id: r.id, parts: null, touch: true })),
  ];
}

/** Value groups as pixels: each group painted in its own flat grey. `tones` are lightness 0 to 1, one for each group. */
export function paintGroups(labels, groups, tones, width, height) {
  const greys = tones.map(t => { const l = clamp(t, 0, 1) * 100, y = l > 8 ? ((l + 16) / 116) ** 3 : l / 903.3; return Math.round(clamp(toScreen(y), 0, 255)); });
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const g = labels[i];
    if (g >= groups) continue; // outside the study: left clear
    const v = greys[g];
    out[i * 4] = v; out[i * 4 + 1] = v; out[i * 4 + 2] = v; out[i * 4 + 3] = 255;
  }
  return out;
}

/** Evenly spread tones from dark to light, for a study that shows the pattern rather than the picture's own tones. */
export const spreadTones = groups => Array.from({ length: groups }, (_, i) => (groups > 1 ? 0.08 + (0.9 * i) / (groups - 1) : 0.5));

/** The share of the picture each value group covers (0 to 1), darkest group first. */
export function groupShares(labels, groups) {
  const counts = new Array(groups).fill(0); let total = 0;
  for (let i = 0; i < labels.length; i++) if (labels[i] < groups) { counts[labels[i]]++; total++; }
  return counts.map(n => (total ? n / total : 0));
}
