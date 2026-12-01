// What the app remembers between pages and between visits. All of it lives in this browser, on this device:
// the choices on the start page, the practice log, and which pictures were drawn lately.
import { keep } from './ui.js';
import { readLog, addSession, rememberDrawn, dayKey } from './core/session-core.js';

const DEFAULTS = {
  from: 'library',     // where pictures come from: 'library' (your own) or 'online' (searched on the internet)
  sets: [],            // chosen sets; empty means every set
  onlineSets: [],      // chosen categories from the internet; empty means all of them
  tags: [],            // chosen tags inside the chosen set
  rhythm: 'gesture',   // a preset id, or 'custom'
  customSeconds: 90,
  customCount: 8,
  freshFirst: true,    // pictures not drawn lately come first
  sound: false,        // a soft tick as each picture ends
  ground: 'grey',      // what is behind the picture while drawing: white, grey or black
};

export const prefs = { ...DEFAULTS, ...keep.read('prefs', {}) };
export function savePrefs(changes = {}) { Object.assign(prefs, changes); keep.write('prefs', prefs); }

export const practiceLog = () => readLog(keep.text('log'));

/** Writes a finished session into the log and remembers its pictures as drawn. */
export function recordSession({ seconds, pictures, sets }) {
  const entry = { day: dayKey(new Date()), seconds: Math.round(seconds), pictures: pictures.length, sets: sets.join(', ').slice(0, 120) };
  keep.write('log', addSession(practiceLog(), entry));
  keep.write('drawn', rememberDrawn(keep.read('drawn', []), pictures.map(p => p.id)));
}

export const drawnBefore = () => { const list = keep.read('drawn', []); return Array.isArray(list) ? list.filter(id => typeof id === 'string') : []; };

/**
 * The session in progress, kept while the page stays open so that stepping out to study a picture and coming
 * back continues where it stopped. { steps, pictures, index, remaining, drawn:[{picture, seconds}], sets, finished }
 */
export const live = { session: null };
