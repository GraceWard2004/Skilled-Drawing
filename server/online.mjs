// Pictures from the internet: an endless supply for drawing, searched fresh, one picture at a time, never stored.
//
// Two places are searched, with words chosen for each category:
//   Unsplash   free photographs of high quality. Needs a free key from the owner's own Unsplash developer account.
//              Its rules: the photographs are shown from Unsplash's own addresses (never kept here), and each one
//              names its photographer with a link to them and to Unsplash.
//   Openverse  openly licensed pictures, no sign-up. Asked without a key it pages through at most 240 results a
//              search and limits how often it answers. Only its photograph sites are used (no museums or archives:
//              the owner's rule for this app), only licences that allow use in an app and changes (the study tools),
//              and nothing marked as mature. Its pictures are passed through this server, so the study tools can
//              read them; each names its maker and licence, "via Openverse".
//
// What is kept: the key (in a settings file on this computer) and, while the app runs, the search results in memory.
// Which pictures were drawn is remembered by the browser, as for the library.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { rng, shuffle } from '../web/core/session-core.js';

/** The categories, and the words each searches with. A session picks among the words, and among the result pages. */
export const ONLINE_SETS = [
  { id: 'Portrait', words: ['portrait', 'face portrait', 'old man portrait', 'old woman portrait', 'character portrait', 'profile face',
    'black and white portrait', 'freckles portrait', 'bearded man', 'child portrait', 'portrait natural light', 'face expression'] },
  { id: 'Figure', words: ['full body pose', 'fashion model standing', 'person sitting', 'woman in dress', 'man in suit', 'costume',
    'historical costume', 'uniform', 'ballerina pose', 'model posing', 'person reading', 'street style'] },
  { id: 'Action', words: ['dancer', 'ballet dancer', 'dance jump', 'contemporary dance', 'martial arts', 'boxing', 'running',
    'gymnastics', 'horse riding', 'skateboarding', 'athlete', 'fencing'] },
  { id: 'Hands', words: ['hands', 'hand gesture', 'hands holding', 'old hands', 'hand close up', 'hands together', 'feet'] },
  { id: 'Animals', words: ['horse', 'cat', 'dog', 'owl', 'bird of prey', 'deer', 'wolf', 'fox', 'lion', 'bird', 'cow', 'rabbit'] },
  { id: 'Landscape', words: ['landscape', 'mountains', 'misty forest', 'snow landscape', 'sea coast', 'old street', 'countryside',
    'trees', 'river', 'clouds', 'village', 'desert'] },
  { id: 'Objects', words: ['still life', 'fruit', 'flowers in vase', 'vintage objects', 'pottery', 'shoes', 'drapery fabric',
    'glass bottles', 'skull', 'teapot', 'old tools', 'seashells'] },
];

const OPENVERSE = 'https://api.openverse.org/v1/images/';
const OPENVERSE_SOURCES = 'flickr,stocksnap,wordpress,nappy';
const UNSPLASH = 'https://api.unsplash.com/search/photos';
/** Unsplash asks for these on every link back to it. */
const UTM = 'utm_source=skilled_drawing&utm_medium=referral';
/** Requests say only what kind of program is asking: no name, address or project. */
const AGENT = 'drawing-practice-app/0.4';
const KNOWN_LIMIT = 6000, PAGE_LIMIT = { unsplash: 30, openverse: 12 }, IMAGE_LIMIT = 40 * 1024 * 1024, WAIT = 20000;

/** Something the owner should be told in words. */
export class OnlineTrouble extends Error { constructor(message, status = 502) { super(message); this.status = status; } }

export const isOnlineId = id => /^(unsplash|openverse)-[\w-]{4,80}$/.test(String(id));
const withQuery = (address, query) => address + (address.includes('?') ? '&' : '?') + query;

/** One Unsplash result as the app shows it. */
export function fromUnsplash(result, set) {
  if (!result?.id || !result.urls?.raw || !(result.width > 0 && result.height > 0)) return null;
  const name = String(result.user?.name || 'Unknown photographer').slice(0, 120);
  return {
    id: 'unsplash-' + result.id, online: true, provider: 'Unsplash', set, tags: [],
    name: String(result.alt_description || result.description || 'A photograph').slice(0, 200),
    // Unsplash's own address, sized for a screen (its rules: shown from there, resized only with its own options).
    src: withQuery(result.urls.raw, 'w=2000&fit=max&q=80&fm=jpg'), width: result.width, height: result.height,
    credit: name, creditUrl: result.user?.links?.html ? withQuery(result.user.links.html, UTM) : '',
    sourceUrl: result.links?.html ? withQuery(result.links.html, UTM) : '', providerUrl: 'https://unsplash.com/?' + UTM,
    licence: 'Unsplash Licence', licenceUrl: 'https://unsplash.com/license', rights: 'licensed',
  };
}

/** One Openverse result as the app shows it; the file itself comes through this server (`origin` is kept here only). */
export function fromOpenverse(result, set) {
  if (!result?.id || !/^https?:\/\//.test(result.url || '') || !(result.width > 0 && result.height > 0)) return null;
  const licence = `${result.license === 'cc0' || result.license === 'pdm' ? String(result.license).toUpperCase() : 'CC ' + String(result.license || '').toUpperCase()} ${result.license_version || ''}`.trim();
  return {
    id: 'openverse-' + result.id, online: true, provider: 'Openverse', set, tags: [],
    name: String(result.title || 'A picture').slice(0, 200), src: '/online/openverse-' + encodeURIComponent(result.id),
    width: result.width, height: result.height,
    credit: String(result.creator || 'Unknown maker').slice(0, 120), creditUrl: /^https?:\/\//.test(result.creator_url || '') ? result.creator_url : '',
    sourceUrl: /^https?:\/\//.test(result.foreign_landing_url || '') ? result.foreign_landing_url : '', providerUrl: 'https://openverse.org/',
    licence, licenceUrl: /^https?:\/\//.test(result.license_url || '') ? result.license_url : '', rights: 'open',
    origin: result.url,
  };
}

/** What the browser is told about a picture: everything but where this server fetches it from. */
export const shown = ({ origin, ...picture }) => picture;

/**
 * @param {object} options
 * @param {string} options.settingsFile where the Unsplash key is kept
 * @param {typeof fetch} [options.fetch]
 * @param {string} [options.envKey] a key given when the app was started (UNSPLASH_ACCESS_KEY); not written anywhere
 */
export function createOnline({ settingsFile, fetch: get = globalThis.fetch, envKey = '', log = () => {} } = {}) {
  let settings = null;
  const known = new Map(), pools = new Map(), pages = new Map();

  async function readSettings() {
    if (settings) return settings;
    try { settings = JSON.parse(await fs.readFile(settingsFile, 'utf8')); } catch { settings = {}; }
    if (typeof settings !== 'object' || !settings) settings = {};
    return settings;
  }
  const unsplashKey = async () => envKey || (await readSettings()).unsplashKey || '';

  function remember(picture) {
    known.delete(picture.id); known.set(picture.id, picture);
    while (known.size > KNOWN_LIMIT) known.delete(known.keys().next().value);
  }

  /** Asks one of the two places; answers with JSON, or with a sentence for the owner. */
  async function ask(address, headers, provider) {
    let response;
    try { response = await get(address, { headers: { 'User-Agent': AGENT, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(WAIT) }); }
    catch { throw new OnlineTrouble(`${provider} could not be reached. Is this computer connected to the internet?`); }
    if (response.status === 401 && provider === 'Unsplash') throw new OnlineTrouble('Unsplash did not accept the key. Check it on the Library page.', 401);
    if (response.status === 429 || (response.status === 403 && provider === 'Unsplash')) throw new OnlineTrouble(`${provider} is being asked too often just now. Try again in a while.`, 429);
    if (!response.ok) throw new OnlineTrouble(`${provider} did not answer properly (${response.status}). Try again later.`);
    try { return await response.json(); } catch { throw new OnlineTrouble(`${provider}'s answer could not be read. Try again.`); }
  }

  /** One page of results for one search word. Remembers how many pages there are, to choose among them next time. */
  async function search(provider, set, word, page) {
    const key = `${provider}|${word}`;
    if (provider === 'unsplash') {
      const answer = await ask(`${UNSPLASH}?${new URLSearchParams({ query: word, page: String(page), per_page: '30', content_filter: 'high' })}`,
        { Authorization: `Client-ID ${await unsplashKey()}`, 'Accept-Version': 'v1' }, 'Unsplash');
      pages.set(key, Math.max(1, Math.min(PAGE_LIMIT.unsplash, Number(answer.total_pages) || 1)));
      return (answer.results || []).map(r => fromUnsplash(r, set)).filter(Boolean);
    }
    const answer = await ask(`${OPENVERSE}?${new URLSearchParams({ q: word, page: String(page), page_size: '20', license_type: 'commercial,modification',
      mature: 'false', source: OPENVERSE_SOURCES })}`, {}, 'Openverse');
    pages.set(key, Math.max(1, Math.min(PAGE_LIMIT.openverse, Number(answer.page_count) || 1)));
    return (answer.results || []).map(r => fromOpenverse(r, set)).filter(Boolean);
  }

  /** Which place is searched: Unsplash when there is a key, otherwise Openverse. */
  const provider = async () => (await unsplashKey() ? 'unsplash' : 'openverse');

  /**
   * Pictures for a session. The chosen categories take turns; pictures seen before are left out; what a search
   * brought and was not used waits in memory for the next session, so a search is made only when it is needed.
   * @param {{sets?:string[], count?:number, seen?:string[], seed?:string}} wish
   */
  async function choose({ sets = [], count = 10, seen = [], seed = String(Date.now()) } = {}) {
    const chosen = ONLINE_SETS.filter(s => !sets.length || sets.includes(s.id));
    if (!chosen.length) throw new OnlineTrouble('Choose one of the categories.', 400);
    const random = rng(seed), skip = new Set(seen), out = [], from = await provider();
    // Searches per session are few (Openverse without a key, and Unsplash's free key, both limit how often they are
    // asked): a category with nothing waiting is searched while the budget lasts, and otherwise waits its turn.
    let place = from, note = '', budget = from === 'unsplash' ? 6 : 4;
    const order = shuffle(chosen, seed).map(set => ({ set, tried: new Set() }));
    const want = Math.max(1, Math.min(60, Math.round(Number(count)) || 10));
    for (let round = 0, stuck = 0; out.length < want && stuck < order.length; round++) {
      const turn = order[round % order.length], pool = pools.get(`${place}|${turn.set.id}`) || [];
      let picture = pool.find(p => !skip.has(p.id));
      if (!picture && turn.tried.size < 3 && budget > 0) {
        budget--;
        // A word this session has not tried, on a page chosen at random among those there are.
        const words = turn.set.words.filter(w => !turn.tried.has(w)), word = words[Math.floor(random() * words.length)];
        turn.tried.add(word);
        const page = 1 + Math.floor(random() * (pages.get(`${place}|${word}`) || 1));
        let found;
        try { found = await search(place, turn.set.id, word, page); }
        catch (error) {
          // Unsplash refusing (too often, or the key) does not end the session: Openverse is asked instead.
          if (place === 'unsplash' && (error.status === 429 || error.status === 401)) { place = 'openverse'; note = error.message + ' Pictures come from Openverse meanwhile.'; continue; }
          if (out.length) break;
          throw error;
        }
        const fresh = shuffle(found.filter(p => !skip.has(p.id) && !pool.some(q => q.id === p.id)), seed + word + page);
        pool.push(...fresh); pools.set(`${place}|${turn.set.id}`, pool);
        picture = pool.find(p => !skip.has(p.id));
      }
      if (!picture) { stuck++; continue; }
      stuck = 0;
      pool.splice(pool.indexOf(picture), 1);
      skip.add(picture.id); remember(picture); out.push(picture);
    }
    if (!out.length) throw new OnlineTrouble('No new pictures were found just now. Try another category, or again later.', 404);
    log(`From the internet: ${out.length} picture${out.length === 1 ? '' : 's'} (${place === 'unsplash' ? 'Unsplash' : 'Openverse'}).`);
    return { pictures: out.map(shown), provider: place === 'unsplash' ? 'Unsplash' : 'Openverse', note };
  }

  /** A picture met in this run of the app (for the study page and the end sheet). */
  const picture = id => (known.has(id) ? shown(known.get(id)) : null);

  /** Passes an Openverse picture's file to the browser, so the study tools can read it. Only pictures this app was given. */
  async function pipe(id, res) {
    const found = known.get(id);
    if (!found?.origin) throw new OnlineTrouble('This picture is not at hand any more.', 404);
    let response;
    try { response = await get(found.origin, { headers: { 'User-Agent': AGENT }, redirect: 'follow', signal: AbortSignal.timeout(WAIT) }); }
    catch { throw new OnlineTrouble('The picture could not be fetched.'); }
    const type = response.headers.get('content-type') || '', size = Number(response.headers.get('content-length')) || 0;
    if (!response.ok || !/^image\/(jpeg|png|webp|gif)\b/i.test(type) || size > IMAGE_LIMIT) {
      response.body?.cancel?.().catch?.(() => {});
      throw new OnlineTrouble('The picture could not be fetched.');
    }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'private, max-age=3600', ...(size ? { 'Content-Length': size } : {}) });
    let sent = 0;
    const stream = Readable.fromWeb(response.body);
    stream.on('data', chunk => { sent += chunk.length; if (sent > IMAGE_LIMIT) stream.destroy(); });
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  }

  async function status() {
    const own = (await readSettings()).unsplashKey;
    return { sets: ONLINE_SETS.map(s => ({ id: s.id, title: s.id, words: s.words })), provider: (await provider()) === 'unsplash' ? 'Unsplash' : 'Openverse',
      unsplash: { ready: Boolean(envKey || own), from: envKey ? 'start' : own ? 'settings' : '', ending: (envKey || own || '').slice(-4) } };
  }

  /** Checks a key with Unsplash, then keeps it. An empty key takes it away. */
  async function setUnsplashKey(text) {
    const key = String(text ?? '').trim();
    if (key && !/^[\w-]{20,100}$/.test(key)) throw new OnlineTrouble('That does not look like an Unsplash Access Key. Copy the “Access Key”, not the “Secret key”.', 400);
    if (key) await ask(`${UNSPLASH}?${new URLSearchParams({ query: 'hand', per_page: '1' })}`, { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' }, 'Unsplash');
    const next = { ...(await readSettings()) };
    if (key) next.unsplashKey = key; else delete next.unsplashKey;
    await fs.mkdir(path.dirname(settingsFile), { recursive: true });
    const draft = settingsFile + '.writing';
    await fs.writeFile(draft, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
    await fs.rename(draft, settingsFile);
    settings = next;
    for (const k of [...pools.keys()]) if (k.startsWith('unsplash|')) pools.delete(k);
    return status();
  }

  return { choose, picture, pipe, status, setUnsplashKey };
}
