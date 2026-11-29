// Makes the starter pictures: plain forms (sphere, cube, cylinder, cone, egg) on a table under one light.
//
//   node tools/make-starter-forms.mjs [folder]      default: library/Basic forms
//
// Why they are made by code: the app needs something to draw from on its first start, and nobody else's
// photograph may be put in this repository. These belong to the project. They are also the classic first
// exercise: light, half-tone, core shadow, reflected light, cast shadow.
//
// A small ray tracer, no libraries: one soft light, light from the sky and the table, written out as PNG.
// The same numbers always give the same pictures.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { png } from './png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(ROOT, 'library', 'Basic forms'));

/* ------------------------------------------------------------------ shapes */
// Each shape answers: where along this ray is it met (or Infinity), and which way does its surface face there.
const PLASTER = [0.86, 0.84, 0.8];
const sphere = (x, y, z, r, color = PLASTER) => ({ kind: 'sphere', x, y, z, r, color });
const egg = (x, y, z, rx, ry, rz, color = PLASTER) => ({ kind: 'egg', x, y, z, rx, ry, rz, color });
const box = (x, y, z, hx, hy, hz, turn = 0, color = PLASTER) => ({ kind: 'box', x, y, z, hx, hy, hz, cos: Math.cos(turn), sin: Math.sin(turn), color });
const cylinder = (x, z, y0, y1, r, color = PLASTER) => ({ kind: 'cylinder', x, z, y0, y1, r, color });
const cone = (x, z, y0, height, r, color = PLASTER) => ({ kind: 'cone', x, z, y0, height, r, color });
const TABLE = { kind: 'table', color: [0.6, 0.58, 0.55] }, WALL = { kind: 'wall', z: -3.2, color: [0.4, 0.4, 0.41] };

const hit = { t: Infinity, nx: 0, ny: 0, nz: 0, shape: null };

function meet(s, ox, oy, oz, dx, dy, dz, limit) {
  let t = Infinity, nx = 0, ny = 1, nz = 0;
  if (s.kind === 'table') {
    if (dy < -1e-9) { t = -oy / dy; }
  } else if (s.kind === 'wall') {
    if (dz < -1e-9) { t = (s.z - oz) / dz; nx = 0; ny = 0; nz = 1; }
  } else if (s.kind === 'sphere' || s.kind === 'egg') {
    // An egg is a sphere seen through a stretch: squeeze the ray, meet the unit sphere, stretch the answer back.
    const rx = s.kind === 'egg' ? s.rx : s.r, ry = s.kind === 'egg' ? s.ry : s.r, rz = s.kind === 'egg' ? s.rz : s.r;
    const px = (ox - s.x) / rx, py = (oy - s.y) / ry, pz = (oz - s.z) / rz, qx = dx / rx, qy = dy / ry, qz = dz / rz;
    const a = qx * qx + qy * qy + qz * qz, b = px * qx + py * qy + pz * qz, c = px * px + py * py + pz * pz - 1, disc = b * b - a * c;
    if (disc > 0) {
      const root = Math.sqrt(disc); let u = (-b - root) / a; if (u < 1e-4) u = (-b + root) / a;
      if (u > 1e-4) { t = u; nx = (px + u * qx) / rx; ny = (py + u * qy) / ry; nz = (pz + u * qz) / rz; }
    }
  } else if (s.kind === 'box') {
    // Turn the ray into the box's own directions, where the box is three pairs of flat sides.
    const lx = ox - s.x, lz = oz - s.z, px = lx * s.cos - lz * s.sin, pz = lx * s.sin + lz * s.cos, py = oy - s.y;
    const qx = dx * s.cos - dz * s.sin, qz = dx * s.sin + dz * s.cos, qy = dy;
    let near = -Infinity, far = Infinity, axis = 0, sign = 0;
    const sides = [[px, qx, s.hx], [py, qy, s.hy], [pz, qz, s.hz]];
    for (let i = 0; i < 3; i++) {
      const [p, q, h] = sides[i];
      if (Math.abs(q) < 1e-12) { if (p < -h || p > h) { near = Infinity; break; } continue; }
      let t0 = (-h - p) / q, t1 = (h - p) / q, sg = -1;
      if (t0 > t1) { const swap = t0; t0 = t1; t1 = swap; sg = 1; }
      if (t0 > near) { near = t0; axis = i; sign = sg; }
      if (t1 < far) far = t1;
    }
    if (near < far && near > 1e-4) {
      t = near;
      const ax = axis === 0 ? sign : 0, ay = axis === 1 ? sign : 0, az = axis === 2 ? sign : 0;
      nx = ax * s.cos + az * s.sin; ny = ay; nz = -ax * s.sin + az * s.cos;
    }
  } else if (s.kind === 'cylinder') {
    const px = ox - s.x, pz = oz - s.z, a = dx * dx + dz * dz, b = px * dx + pz * dz, c = px * px + pz * pz - s.r * s.r, disc = b * b - a * c;
    if (a > 1e-12 && disc > 0) {
      const u = (-b - Math.sqrt(disc)) / a, y = oy + u * dy;
      if (u > 1e-4 && y >= s.y0 && y <= s.y1) { t = u; nx = px + u * dx; ny = 0; nz = pz + u * dz; }
    }
    if (dy < -1e-9) { // the top
      const u = (s.y1 - oy) / dy, x = px + u * dx, z = pz + u * dz;
      if (u > 1e-4 && u < t && x * x + z * z <= s.r * s.r) { t = u; nx = 0; ny = 1; nz = 0; }
    }
  } else if (s.kind === 'cone') {
    // Radius shrinks evenly from r at the base to nothing at the tip.
    const k = s.r / s.height, px = ox - s.x, pz = oz - s.z, py = s.y0 + s.height - oy; // py: distance below the tip
    const a = dx * dx + dz * dz - k * k * dy * dy, b = px * dx + pz * dz + k * k * py * dy, c = px * px + pz * pz - k * k * py * py, disc = b * b - a * c;
    if (Math.abs(a) > 1e-12 && disc > 0) {
      const root = Math.sqrt(disc);
      for (const u of [(-b - root) / a, (-b + root) / a]) {
        const y = oy + u * dy;
        if (u > 1e-4 && u < t && y >= s.y0 && y <= s.y0 + s.height) { t = u; const x = px + u * dx, z = pz + u * dz, len = Math.hypot(x, z) || 1; nx = x / len; ny = k; nz = z / len; }
      }
    }
  }
  if (!(t < limit)) return false;
  const len = Math.hypot(nx, ny, nz) || 1;
  hit.t = t; hit.nx = nx / len; hit.ny = ny / len; hit.nz = nz / len; hit.shape = s;
  return true;
}

function nearest(shapes, ox, oy, oz, dx, dy, dz) {
  let best = Infinity, found = null, nx = 0, ny = 0, nz = 0;
  for (const s of shapes) if (meet(s, ox, oy, oz, dx, dy, dz, best)) { best = hit.t; found = s; nx = hit.nx; ny = hit.ny; nz = hit.nz; }
  if (!found) return false;
  hit.t = best; hit.shape = found; hit.nx = nx; hit.ny = ny; hit.nz = nz;
  return true;
}
const blocked = (shapes, ox, oy, oz, dx, dy, dz, limit) => { for (const s of shapes) if (s.kind !== 'table' && s.kind !== 'wall' && meet(s, ox, oy, oz, dx, dy, dz, limit)) return true; return false; };

/* ------------------------------------------------------------------ light and camera */
const noise = (x, y, i) => { const v = Math.sin(x * 12.9898 + y * 78.233 + i * 37.719) * 43758.5453; return v - Math.floor(v); };

function render({ width, height, shapes, light, eye = [0, 2.05, 4.9], target = [0, 0.6, 0], zoom = 3.0 }) {
  const all = [TABLE, WALL, ...shapes], rgb = Buffer.alloc(width * height * 3);
  // Camera axes.
  let fx = target[0] - eye[0], fy = target[1] - eye[1], fz = target[2] - eye[2]; const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx; const ry = 0, rl = Math.hypot(rx, rz); rx /= rl; rz /= rl;   // to the right: forward × straight up
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;       // the camera's own up: right × forward
  const [lx, ly, lz] = light.from, lightRadius = light.size ?? 0.8, warm = light.color ?? [1, 0.95, 0.88], power = light.power ?? 1.6;
  const sky = [0.2, 0.23, 0.29], bounce = [0.17, 0.155, 0.135];
  const AA = 2, SHADOW = 16, AMBIENT = 10, scale = 1 / (zoom * Math.min(width, height) / 2);

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let r = 0, g = 0, b = 0;
      for (let s = 0; s < AA * AA; s++) {
        const sx = (px + ((s % AA) + 0.5) / AA - width / 2) * scale, sy = (height / 2 - py - (Math.floor(s / AA) + 0.5) / AA) * scale;
        let dx = fx + sx * rx + sy * ux, dy = fy + sy * uy, dz = fz + sx * rz + sy * uz; const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
        if (!nearest(all, eye[0], eye[1], eye[2], dx, dy, dz)) { r += 0.5; g += 0.5; b += 0.5; continue; }
        const hx = eye[0] + hit.t * dx, hy = eye[1] + hit.t * dy, hz = eye[2] + hit.t * dz, nx = hit.nx, ny = hit.ny, nz = hit.nz, color = hit.shape.color;
        const ox = hx + nx * 1e-3, oy = hy + ny * 1e-3, oz = hz + nz * 1e-3;
        // The light: a disc, so the edge of a cast shadow is soft. A share of it is hidden where something stands in the way.
        let lit = 0;
        for (let k = 0; k < SHADOW; k++) {
          // Points spread evenly over the disc (a sunflower pattern), turned differently for every pixel.
          const turn = k * 2.39996 + 6.2832 * noise(px, py, s), reach = lightRadius * Math.sqrt((k + 0.5) / SHADOW);
          let tx = lx + Math.cos(turn) * reach - hx, ty = ly - hy, tz = lz + Math.sin(turn) * reach - hz; const far = Math.hypot(tx, ty, tz); tx /= far; ty /= far; tz /= far;
          const facing = nx * tx + ny * ty + nz * tz;
          if (facing > 0 && !blocked(all, ox, oy, oz, tx, ty, tz, far)) lit += facing;
        }
        lit = (lit / SHADOW) * power;
        // Light from everywhere else: cooler from above, warmer off the table; less of it in corners and under things.
        let open = 0;
        for (let k = 0; k < AMBIENT; k++) {
          const v = (k + noise(py + 5, px + 11, s * 13)) / AMBIENT, around = k * 2.39996 + 6.2832 * noise(px + 31, py + 17, s * 9), lift = Math.sqrt(1 - v), flat = Math.sqrt(v);
          // A direction around the surface's own "up".
          const ax = Math.abs(nx) > 0.9 ? 0 : 1, ay = Math.abs(nx) > 0.9 ? 1 : 0; let bx = ay * nz, by = -ax * nz, bz = ax * ny - ay * nx; const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
          const cx = ny * bz - nz * by, cy = nz * bx - nx * bz, cz = nx * by - ny * bx;
          const wx = Math.cos(around) * flat * bx + Math.sin(around) * flat * cx + lift * nx, wy = Math.cos(around) * flat * by + Math.sin(around) * flat * cy + lift * ny, wz = Math.cos(around) * flat * bz + Math.sin(around) * flat * cz + lift * nz;
          if (!blocked(all, ox, oy, oz, wx, wy, wz, 1.6)) open += 1;
        }
        open /= AMBIENT;
        const up = 0.5 + 0.5 * ny;
        r += color[0] * (lit * warm[0] + open * (sky[0] * up + bounce[0] * (1 - up)));
        g += color[1] * (lit * warm[1] + open * (sky[1] * up + bounce[1] * (1 - up)));
        b += color[2] * (lit * warm[2] + open * (sky[2] * up + bounce[2] * (1 - up)));
      }
      const i = (py * width + px) * 3, n = AA * AA;
      rgb[i] = tone(r / n); rgb[i + 1] = tone(g / n); rgb[i + 2] = tone(b / n);
    }
  }
  return rgb;
}
// A gentle shoulder so bright planes do not burn out, then the usual screen curve.
const tone = v => { const s = v / (1 + 0.18 * v * v); return Math.max(0, Math.min(255, Math.round(255 * Math.pow(Math.max(0, s), 1 / 2.2)))); };

/* ------------------------------------------------------------------ the pictures */
const LEFT = { from: [-3.4, 4.0, 2.2] }, RIGHT = { from: [3.6, 3.6, 1.8] }, LOW_RIGHT = { from: [4.4, 1.7, 1.2], power: 1.75 }, FRONT_LEFT = { from: [-2.2, 3.4, 3.8] }, HIGH = { from: [0.8, 5.6, 0.8], size: 1.2 };
const RED = [0.78, 0.2, 0.16], BLUE = [0.2, 0.34, 0.66], YELLOW = [0.86, 0.68, 0.18], GREEN = [0.3, 0.52, 0.28], ORANGE = [0.86, 0.46, 0.16];

const PICTURES = [
  ['Single forms/01 sphere, light from the left', { width: 760, height: 760, light: LEFT, shapes: [sphere(0, 0.8, 0, 0.8)] }],
  ['Single forms/02 sphere, low light from the right', { width: 760, height: 760, light: LOW_RIGHT, shapes: [sphere(0, 0.8, 0, 0.8)] }],
  ['Single forms/03 cube, light from the left', { width: 760, height: 760, light: LEFT, shapes: [box(0, 0.65, 0, 0.65, 0.65, 0.65, 0.62)] }],
  ['Single forms/04 cube, light from the right', { width: 760, height: 760, light: RIGHT, shapes: [box(0, 0.65, 0, 0.65, 0.65, 0.65, 0.3)] }],
  ['Single forms/05 cylinder', { width: 680, height: 850, light: LEFT, zoom: 2.7, shapes: [cylinder(0, 0, 0, 1.5, 0.55)] }],
  ['Single forms/06 cone', { width: 680, height: 850, light: RIGHT, zoom: 2.7, shapes: [cone(0, 0, 0, 1.6, 0.7)] }],
  ['Single forms/07 egg', { width: 900, height: 720, light: FRONT_LEFT, shapes: [egg(0, 0.52, 0, 0.82, 0.52, 0.56)] }],
  ['Groups/08 sphere and cube', { width: 960, height: 700, light: LEFT, zoom: 2.65, shapes: [box(-0.75, 0.6, -0.2, 0.6, 0.6, 0.6, 0.5), sphere(0.75, 0.55, 0.35, 0.55)] }],
  ['Groups/09 cylinder, cone and sphere', { width: 960, height: 700, light: RIGHT, zoom: 2.5, shapes: [cylinder(-0.95, -0.25, 0, 1.3, 0.48), cone(0.25, -0.45, 0, 1.45, 0.6), sphere(0.85, 0.42, 0.55, 0.42)] }],
  ['Groups/10 sphere on a cube', { width: 680, height: 850, light: FRONT_LEFT, zoom: 2.5, target: [0, 0.95, 0], shapes: [box(0, 0.6, 0, 0.6, 0.6, 0.6, 0.45), sphere(0, 1.7, 0, 0.5)] }],
  ['Groups/11 three spheres', { width: 960, height: 700, light: HIGH, zoom: 2.65, shapes: [sphere(-0.9, 0.7, -0.2, 0.7), sphere(0.35, 0.48, 0.3, 0.48), sphere(1.2, 0.3, 0.75, 0.3)] }],
  ['Groups/12 four forms', { width: 1020, height: 680, light: LEFT, zoom: 2.35, shapes: [box(-1.35, 0.5, -0.35, 0.5, 0.5, 0.5, 0.7), cylinder(-0.25, -0.55, 0, 1.35, 0.42), cone(0.75, -0.1, 0, 1.2, 0.5), egg(0.25, 0.3, 0.75, 0.48, 0.3, 0.33)] }],
  ['Colour/13 red sphere', { width: 760, height: 760, light: LEFT, shapes: [sphere(0, 0.8, 0, 0.8, RED)] }],
  ['Colour/14 blue cube and yellow cylinder', { width: 960, height: 700, light: RIGHT, zoom: 2.65, shapes: [box(-0.7, 0.6, 0, 0.6, 0.6, 0.6, 0.55, BLUE), cylinder(0.8, 0.2, 0, 1.25, 0.45, YELLOW)] }],
  ['Colour/15 green cone and orange sphere', { width: 960, height: 700, light: FRONT_LEFT, zoom: 2.65, shapes: [cone(-0.6, -0.2, 0, 1.5, 0.65, GREEN), sphere(0.75, 0.5, 0.4, 0.5, ORANGE)] }],
];

const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
for (const [name, scene] of PICTURES) {
  if (only && !only.test(name)) continue;
  const started = Date.now(), file = path.join(out, ...name.split('/')) + '.png';
  mkdirSync(path.dirname(file), { recursive: true });
  const bytes = png(scene.width, scene.height, render(scene));
  writeFileSync(file, bytes);
  console.log(`${name}.png  ${scene.width}×${scene.height}  ${Math.round(bytes.length / 1024)} KB  ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
