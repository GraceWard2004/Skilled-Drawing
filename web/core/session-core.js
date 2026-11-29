// The parts of a drawing session that are pure arithmetic: rhythms, choosing pictures, clock text, the practice
// log, grids. No screen, no network, no clock of its own (callers pass the date), so everything here can be tested
// with plain numbers. The browser loads this file directly; the server and the tests import the same file.

/* ------------------------------------------------------------------ choosing pictures */

/** A small repeatable generator: the same seed gives the same order, so a session can be drawn again. */
export function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const c of String(seed)) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, seed) {
  const random = rng(seed), out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Chooses the pictures for one session.
 *
 * - Pictures not drawn lately come first. `avoid` is the list of ids drawn before, oldest first; when there are not
 *   enough fresh pictures the ones drawn longest ago fill the rest.
 * - When pictures come from several sets, the sets take turns, so a set of 500 does not crowd out a set of 40.
 *
 * @param {{id:string,set:string}[]} pool
 * @returns {{pictures:object[], repeated:number}} `repeated` counts pictures that had been drawn before.
 */
export function pickPictures(pool, { count = 10, seed = 1, avoid = [] } = {}) {
  const wanted = Math.max(1, Math.min(Math.round(Number(count)) || 1, pool.length));
  const lastDrawn = new Map(avoid.map((id, i) => [id, i]));
  const fresh = pool.filter(p => !lastDrawn.has(p.id));
  const stale = pool.filter(p => lastDrawn.has(p.id)).sort((a, b) => lastDrawn.get(a.id) - lastDrawn.get(b.id));
  const chosen = takeInTurns(fresh, wanted, seed);
  const repeated = Math.max(0, wanted - chosen.length);
  // Fill up with the pictures drawn longest ago, a slice of them shuffled so the order is not always the same.
  if (repeated) chosen.push(...takeInTurns(stale.slice(0, Math.max(repeated, Math.ceil(stale.length / 2))), repeated, seed + '-again'));
  return { pictures: chosen, repeated };
}

function takeInTurns(pictures, count, seed) {
  const bySet = new Map();
  for (const p of pictures) { if (!bySet.has(p.set)) bySet.set(p.set, []); bySet.get(p.set).push(p); }
  const piles = shuffle([...bySet.keys()].sort(), seed).map(name => shuffle(bySet.get(name), seed + '|' + name));
  const out = [];
  for (let round = 0; out.length < count && piles.some(pile => round < pile.length); round++) {
    for (const pile of piles) if (round < pile.length && out.length < count) out.push(pile[round]);
  }
  return out;
}

/** The list of ids drawn before, with these added as the most recent; no id twice, at most `keep` remembered. */
export function rememberDrawn(list, ids, keep = 3000) {
  const added = new Set(ids);
  return [...(Array.isArray(list) ? list : []).filter(id => typeof id === 'string' && !added.has(id)), ...ids].slice(-keep);
}

/* ------------------------------------------------------------------ rhythms */

const repeat = (seconds, times) => Array.from({ length: times }, () => ({ seconds }));

/** The ready-made rhythms. "Class" is the usual life-class warm-up: many short poses first, one long one at the end. */
export const PRESETS = [
  { id: 'gesture', label: 'Gesture', detail: '30 s × 10', steps: repeat(30, 10) },
  { id: 'minute', label: 'One minute', detail: '1 min × 10', steps: repeat(60, 10) },
  { id: 'short', label: 'Short study', detail: '2 min × 5', steps: repeat(120, 5) },
  { id: 'long', label: 'Longer study', detail: '5 min × 4', steps: repeat(300, 4) },
  { id: 'class', label: 'Class', detail: '30 s × 6, 1 min × 4, 2 min × 3, 5 min × 2, 10 min × 1',
    steps: [...repeat(30, 6), ...repeat(60, 4), ...repeat(120, 3), ...repeat(300, 2), ...repeat(600, 1)] },
];

export const LIMITS = { minSeconds: 10, maxSeconds: 3600, maxCount: 60 };

/** A rhythm of your own: so many pictures of so many seconds each, kept within sensible limits. */
export function customSteps(seconds, count) {
  const s = Math.max(LIMITS.minSeconds, Math.min(LIMITS.maxSeconds, Math.round(Number(seconds) || 0) || 60));
  const n = Math.max(1, Math.min(LIMITS.maxCount, Math.round(Number(count) || 0) || 1));
  return repeat(s, n);
}

export const totalSeconds = steps => steps.reduce((sum, step) => sum + step.seconds, 0);

/** 90 → "1:30", 3600 → "1:00:00". Counts down, so a part of a second still shows as that second. */
export function clock(seconds) {
  const s = Math.max(0, Math.ceil(seconds)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

/** 150 → "2 min 30 s", 45 → "45 s", 3600 → "1 h". */
export function spoken(seconds) {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : '', r ? `${r} s` : ''].filter(Boolean).join(' ');
}

/* ------------------------------------------------------------------ the practice log (kept on this device) */

export const emptyLog = () => ({ v: 1, sessions: [] });

/** The local calendar day as YYYY-MM-DD. */
export const dayKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const dayNumber = key => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };

export const addDays = (key, n) => {
  const t = new Date((dayNumber(key) + n) * 86400000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};

/** Reads a stored log. Anything malformed becomes an empty log, or loses only its bad entries. */
export function readLog(text) {
  try {
    const stored = JSON.parse(String(text || ''));
    if (!stored || !Array.isArray(stored.sessions)) return emptyLog();
    return {
      v: 1,
      sessions: stored.sessions
        .filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(e.day) && Number.isFinite(e.seconds) && e.seconds > 0)
        .map(e => ({ day: e.day, seconds: Math.round(e.seconds), pictures: Math.max(0, Math.round(Number(e.pictures) || 0)), sets: String(e.sets || '').slice(0, 120) })),
    };
  } catch { return emptyLog(); }
}

export function addSession(log, entry, keep = 1000) {
  if (!(entry.seconds > 0)) return log;
  return { v: 1, sessions: [...log.sessions, entry].slice(-keep) };
}

/** Days in a row with some drawing, ending today, or yesterday (so a run is not lost before today's drawing). */
export function streak(log, today) {
  const days = new Set(log.sessions.map(s => s.day));
  let day = days.has(today) ? today : addDays(today, -1), n = 0;
  while (days.has(day)) { n++; day = addDays(day, -1); }
  return n;
}

/** Minutes drawn in the seven days ending today. */
export function weekMinutes(log, today) {
  const from = addDays(today, -6);
  return Math.round(log.sessions.filter(s => s.day >= from && s.day <= today).reduce((sum, s) => sum + s.seconds, 0) / 60);
}

export const totals = log => ({
  sessions: log.sessions.length,
  seconds: log.sessions.reduce((sum, s) => sum + s.seconds, 0),
  pictures: log.sessions.reduce((sum, s) => sum + s.pictures, 0),
});

/** One quiet sentence about recent practice; empty when nothing has been drawn yet. */
export function logLine(log, today) {
  if (!log.sessions.length) return '';
  const run = streak(log, today), minutes = weekMinutes(log, today), parts = [];
  if (run >= 2) parts.push(`${run} days running`);
  else if (run === 1) parts.push(log.sessions.some(s => s.day === today) ? 'Drawn today' : 'Drawn yesterday');
  const from = addDays(today, -6), any = log.sessions.some(s => s.day >= from && s.day <= today);
  parts.push(minutes ? `${minutes} minute${minutes === 1 ? '' : 's'} this week` : any ? 'under a minute this week' : 'nothing yet this week');
  return parts.join(' · ');
}

/* ------------------------------------------------------------------ grids and fitting */

export const GRIDS = [
  { id: 'off', label: 'No grid' },
  { id: 'halves', label: 'Halves' },
  { id: 'thirds', label: 'Thirds' },
  { id: 'quarters', label: 'Quarters' },
  { id: 'squares', label: 'Squares' },
  { id: 'diagonals', label: 'Diagonals' },
];

/**
 * Grid lines as [x1, y1, x2, y2] in percent of the picture.
 * "squares" needs the picture's width and height so that the squares stay square; `cells` counts along the short side.
 */
export function gridLines(kind, { width = 1, height = 1, cells = 6 } = {}) {
  const out = [];
  const evenly = parts => { for (let i = 1; i < parts; i++) { const v = (100 * i) / parts; out.push([v, 0, v, 100], [0, v, 100, v]); } };
  if (kind === 'halves') evenly(2);
  else if (kind === 'thirds') evenly(3);
  else if (kind === 'quarters') evenly(4);
  else if (kind === 'diagonals') out.push([0, 0, 100, 100], [100, 0, 0, 100], [50, 0, 50, 100], [0, 50, 100, 50]);
  else if (kind === 'squares' && width > 0 && height > 0) {
    const n = Math.max(2, Math.min(20, Math.round(cells) || 2)), size = Math.min(width, height) / n;
    for (let x = size; x < width - 1e-6; x += size) { const v = (100 * x) / width; out.push([v, 0, v, 100]); }
    for (let y = size; y < height - 1e-6; y += size) { const v = (100 * y) / height; out.push([0, v, 100, v]); }
  }
  return out;
}

/** The largest box of the picture's proportions that fits inside a frame. */
export function fit(width, height, frameWidth, frameHeight) {
  if (!(width > 0 && height > 0 && frameWidth > 0 && frameHeight > 0)) return { width: 0, height: 0 };
  const k = Math.min(frameWidth / width, frameHeight / height);
  return { width: width * k, height: height * k };
}

/** The steps of flat tone for a value filter: 2 → [0, 1], 3 → [0, 0.5, 1]. */
export function valueSteps(levels) {
  const n = Math.max(2, Math.min(9, Math.round(levels)));
  return Array.from({ length: n }, (_, i) => Number((i / (n - 1)).toFixed(4)));
}
