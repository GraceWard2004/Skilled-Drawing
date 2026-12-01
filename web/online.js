// Pictures from the internet as a session gets them: the server finds candidates, this browser looks at a tiny copy of
// each and keeps only clean ones (one subject, near the middle, on a plain ground: web/core/clean.js). Landscapes are
// not judged that way (a landscape has no plain ground), only checked to open. Pictures turned down are remembered on
// this device, so they are not fetched and judged again.
import { api, keep } from './ui.js';
import { cleanness } from './core/clean.js';

const SIDE = 96, AT_ONCE = 6, REMEMBERED = 5000, PER_MAKER = 2;

/** How clean one picture is, read from its tiny copy; null when it could not be read (it is then left out). */
export function judge(picture) {
  return new Promise(resolve => {
    const img = new Image();
    // A copy from another site (Unsplash) must be asked for in the way that lets its pixels be read here.
    if (/^https?:\/\//.test(picture.thumb || picture.src || '')) img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const k = SIDE / Math.max(img.naturalWidth, img.naturalHeight, 1), w = Math.max(8, Math.round(img.naturalWidth * k)), h = Math.max(8, Math.round(img.naturalHeight * k));
        const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(img, 0, 0, w, h);
        resolve(cleanness(context.getImageData(0, 0, w, h).data, w, h));
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = picture.thumb || picture.src;
  });
}

async function judgeAll(pictures, looked) {
  const verdicts = new Array(pictures.length);
  let next = 0;
  const worker = async () => { for (let i; (i = next++) < pictures.length;) { verdicts[i] = await judge(pictures[i]); looked(); } };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return verdicts;
}

/**
 * Clean pictures from the internet for one session: up to three rounds of candidates (three for each picture wanted),
 * the clean ones kept in the order they came (the categories take turns).
 * @param {{sets:string[], count:number, seed:string, seen:string[], judged:Set<string>, progress?:(looked:number)=>void}} wish
 *   `judged`: the categories whose pictures must be clean (all but Landscape)
 * @returns {Promise<{pictures:object[], provider:string, note:string, looked:number}>}
 */
export async function cleanSession({ sets, count, seed, seen, judged, progress = () => {} }) {
  const before = keep.read('passed-over', []), passedOver = Array.isArray(before) ? before.filter(id => typeof id === 'string') : [];
  const skip = new Set([...seen, ...passedOver]), kept = [], turnedDown = [], makers = new Map();
  let provider = '', note = '', looked = 0;
  for (let round = 0; round < 3 && kept.length < count; round++) {
    let answer;
    try {
      answer = await api('/online/session', { method: 'POST', body: { sets, count: Math.min(60, (count - kept.length) * 3), seed: `${seed}-${round}`, seen: [...skip].slice(-REMEMBERED) } });
    } catch (error) { if (kept.length) break; throw error; }
    provider = answer.provider; note ||= answer.note || '';
    const verdicts = await judgeAll(answer.pictures, () => progress(++looked));
    answer.pictures.forEach((picture, i) => {
      const verdict = verdicts[i];
      skip.add(picture.id);
      // At most two of one photographer's pictures in a session (a whole photo shoot is not variety).
      if (verdict && (!judged.has(picture.set) || verdict.clean)) {
        if ((makers.get(picture.credit) || 0) < PER_MAKER) { kept.push(picture); makers.set(picture.credit, (makers.get(picture.credit) || 0) + 1); }
      }
      else if (verdict) turnedDown.push(picture.id);
    });
  }
  keep.write('passed-over', [...passedOver, ...turnedDown].slice(-REMEMBERED));
  return { pictures: kept.slice(0, count), provider, note, looked };
}
