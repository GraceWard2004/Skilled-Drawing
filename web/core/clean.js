// How clean a picture is as a drawing reference: one subject, near the middle, on a plain ground. Pure arithmetic on
// pixels (no screen, no network), so the browser can judge a small copy of a picture from the internet before showing
// it, and the tests can judge made-up pictures.
//
// It reads three things from a small copy (about 96 pixels on the long side):
//   ground   how plain the edges are: the three plainest of the four edge bands, so a subject may run off one side
//            (a head and shoulders cut at the chest, a hand reaching in from the edge)
//   stands   how much more is going on in the middle than at those edges (a subject standing out from its ground)
//   centre   how far the weight of what is going on lies from the middle
// and puts them into one number, `score`: higher is cleaner. `clean` says whether it is clean enough to show.

/** Lightness 0..255 and colour of each pixel of a small copy, lightly smoothed (JPEG grain and texture are not detail). */
function planes(rgba, w, h) {
  const n = w * h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[4 * i], g = rgba[4 * i + 1], b = rgba[4 * i + 2];
    L[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b; A[i] = r - g; B[i] = (r + g) / 2 - b;
  }
  const smooth = P => {
    const out = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h) { s += P[Y * w + X]; c++; }
      }
      out[y * w + x] = s / c;
    }
    return out;
  };
  return [smooth(L), smooth(A), smooth(B)];
}

/**
 * @param {Uint8ClampedArray|Uint8Array} rgba pixels of a small copy (any size from about 32 pixels; 96 is plenty)
 * @returns {{score:number, clean:boolean, ground:number, stands:number, centre:number}}
 */
export function cleanness(rgba, w, h) {
  const [L, A, B] = planes(rgba, w, h), n = w * h, G = new Float32Array(n);
  // What is going on at each pixel: how much it differs from its neighbours, in lightness and colour.
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x, j = i + 1, k = i + w;
    G[i] = Math.hypot(L[j] - L[i], L[k] - L[i]) + 0.5 * Math.hypot(A[j] - A[i], A[k] - A[i], B[j] - B[i], B[k] - B[i]);
  }
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.12));
  const mean = (x0, y0, x1, y1) => { let s = 0, c = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += G[y * w + x]; c++; } return c ? s / c : 0; };
  // Each edge band also counts how much its colour wanders (a plain ground is one colour, or one soft gradient).
  const spread = (x0, y0, x1, y1) => {
    let s = 0, s2 = 0, c = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = L[y * w + x]; s += v; s2 += v * v; c++; }
    return c ? Math.sqrt(Math.max(0, s2 / c - (s / c) ** 2)) : 0;
  };
  const sides = [[0, 0, w, band], [0, h - band, w, h], [0, band, band, h - band], [w - band, band, w, h - band]]
    .map(r => mean(...r) + 0.08 * spread(...r)).sort((a, b) => a - b);
  const ground = (sides[0] + sides[1] + sides[2]) / 3;
  const mx = Math.round(w * 0.2), my = Math.round(h * 0.2), middle = mean(mx, my, w - mx, h - my);
  const stands = middle / (ground + 1.5);
  // Where the weight of what stands out from the ground lies.
  let sx = 0, sy = 0, sw = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.max(0, G[y * w + x] - ground * 1.5); sx += v * x; sy += v * y; sw += v; }
  const centre = sw ? Math.hypot((sx / sw) / w - 0.5, (sy / sw) / h - 0.5) / 0.7071 : 1;
  const score = Math.log(stands + 0.05) - 0.06 * ground - 2.5 * centre;
  return { score, clean: score > CLEAN_ENOUGH, ground, stands, centre };
}

/** The line between clean enough and not, set by looking at the owner's own pins and at random pictures from the internet. */
export const CLEAN_ENOUGH = 0;
