// The picture library: a folder of the owner's own reference pictures, read as it is.
//
//   library/
//     Figure/                 a top-level folder is a SET (what you choose from when you start drawing)
//       Standing/a.jpg        folders inside a set become TAGS of the pictures in them
//       Seated/b.jpg
//     Hands/c.png
//     Hands/_folder.json      optional: the same details for everything in this folder, written by hand, and (under
//                             "pictures") details for single pictures in it by file name: where each pin came from
//     details.json            where each picture came from and whether it may be published (written by the app)
//
// Pictures already in the library are only ever read: never changed, moved, renamed or removed. The one thing the
// app writes here besides details.json is a copy of a picture the owner chose to add (addPicture, further down),
// always under a name that was free. Names beginning with "." or "_" are passed over.
// Paths are always written with forward slashes, so a library made on Windows reads the same on any system.
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { imageSize } from './image-size.mjs';

export const PICTURE_TYPES = new Map([
  ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp'], ['.gif', 'image/gif'],
]);

/**
 * May this picture be shown to other people?
 *   own       I made it (my photograph, my drawing, made by this project's own code)
 *   licensed  I have a licence or written permission that covers showing it in an app
 *   open      public domain, CC0 or another licence that allows redistribution (say which in "licence")
 *   unknown   not settled: fine for my own study, not for anything published. The default.
 */
export const RIGHTS = ['own', 'licensed', 'open', 'unknown'];
export const PUBLISHABLE = new Set(['own', 'licensed', 'open']);

export const DETAILS_FILE = 'details.json';
/**
 * A folder may say for itself where its pictures came from (the starter set does), and under "pictures" where each
 * picture in it came from, by file name (a sorted Pinterest board does). What the app writes in details.json speaks louder.
 */
export const FOLDER_FILE = '_folder.json';
export const UNSORTED = 'Unsorted';
const FIELDS = { source: 500, credit: 200, licence: 200, notes: 1000 };
const MAX_DEPTH = 8;

const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

/** A short, stable name for a picture, made from its place in the library. Moving or renaming the file changes it. */
export function pictureId(relativePath) {
  return 'p' + createHash('sha256').update(relativePath.normalize('NFC')).digest('base64url').slice(0, 14);
}

/** "Figure/Standing/a.jpg" → set "Figure", tags ["Standing"]; a picture directly in the library folder is "Unsorted". */
export function placeOf(relativePath) {
  const parts = relativePath.split('/'), folders = parts.slice(0, -1);
  return { set: folders[0] || UNSORTED, tags: folders.slice(1), folder: folders.join('/') };
}

/**
 * Reads the whole library.
 * @param {string} root the library folder
 * @param {{cache?:Map<string,object>}} [options] sizes remembered from an earlier scan, by relative path
 * @returns {Promise<{pictures:object[], problems:{file:string,why:string}[], cache:Map<string,object>}>}
 */
export async function scanLibrary(root, { cache = new Map() } = {}) {
  const files = [], problems = [], notes = [];
  await walk(root, [], files, problems, notes);
  files.sort((a, b) => natural(a.rel, b.rel));

  const details = await loadDetails(root), fresh = new Map(), pictures = [], defaults = {}, pictureNotes = {};
  for (const note of notes) {
    try {
      const written = JSON.parse(await fs.readFile(note.full, 'utf8')), said = clean(written);
      if (Object.keys(said).length) defaults[note.folder] = said;
      for (const [name, values] of Object.entries(written?.pictures && typeof written.pictures === 'object' ? written.pictures : {})) {
        const cleaned = clean(values, true);
        if (name && !/[\\/]/.test(name) && Object.keys(cleaned).length) pictureNotes[`${note.folder}/${name}`.normalize('NFC')] = cleaned;
      }
    }
    catch { problems.push({ file: note.folder + '/' + FOLDER_FILE, why: 'this note could not be read, so it was passed over' }); }
  }
  // A handful at a time: quick on a large library without opening thousands of files at once.
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= files.length) return;
      const { rel, full } = files[i];
      try {
        const stat = await fs.stat(full), known = cache.get(rel);
        const size = known && known.bytes === stat.size && known.modified === Math.round(stat.mtimeMs) ? known : await readSize(full);
        if (!size || !(size.width > 0 && size.height > 0)) { problems.push({ file: rel, why: 'not a picture this app can read' }); continue; }
        const entry = { width: size.width, height: size.height, bytes: stat.size, modified: Math.round(stat.mtimeMs) };
        fresh.set(rel, entry);
        pictures[i] = { id: pictureId(rel), file: rel, ...placeOf(rel), name: path.posix.basename(rel).replace(/\.[^.]+$/, ''),
          type: PICTURE_TYPES.get(path.posix.extname(rel).toLowerCase()), ...entry, ...detailsFor(rel, details, defaults, pictureNotes) };
      } catch (e) { problems.push({ file: rel, why: e.code === 'EACCES' || e.code === 'EPERM' ? 'the file cannot be opened' : 'the file could not be read' }); }
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  return { pictures: pictures.filter(Boolean), problems: problems.sort((a, b) => natural(a.file, b.file)), cache: fresh, details, defaults, pictureNotes };
}

async function walk(dir, parts, out, problems, notes) {
  if (parts.length > MAX_DEPTH) return;
  let entries;
  try { entries = await fs.readdir(dir, { withFileTypes: true }); }
  catch (e) { if (parts.length) problems.push({ file: parts.join('/'), why: 'the folder could not be opened' }); return; }
  for (const entry of entries) {
    const name = entry.name;
    if (name === FOLDER_FILE && entry.isFile() && parts.length) { notes.push({ folder: parts.join('/'), full: path.join(dir, name) }); continue; }
    if (name.startsWith('.') || name.startsWith('_')) continue;
    const rel = [...parts, name];
    if (entry.isDirectory()) await walk(path.join(dir, name), rel, out, problems, notes);
    else if (entry.isFile() && PICTURE_TYPES.has(path.extname(name).toLowerCase())) out.push({ rel: rel.join('/'), full: path.join(dir, name) });
  }
}

/** The size from the start of the file; a JPEG with a large embedded preview may need more of it. */
async function readSize(full) {
  const handle = await fs.open(full, 'r');
  try {
    const { size } = await handle.stat();
    for (const length of [65536, 1048576, 67108864]) {
      const bytes = Buffer.alloc(Math.min(length, size));
      await handle.read(bytes, 0, bytes.length, 0);
      const found = imageSize(bytes);
      if (found || bytes.length >= size) return found;
    }
    return null;
  } finally { await handle.close(); }
}

/* ------------------------------------------------------------------ details: source, credit, rights */

const emptyDetails = () => ({ version: 1, folders: {}, pictures: {} });

/**
 * @param {boolean} [sayUnknown] keep "unknown" when it is said outright. One picture may be unsettled inside a
 *        folder that is settled; for a folder, "unknown" is simply saying nothing.
 */
function clean(values, sayUnknown = false) {
  const out = {};
  if (!values || typeof values !== 'object') return out;
  for (const [field, max] of Object.entries(FIELDS)) {
    const text = typeof values[field] === 'string' ? values[field].replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
    if (text) out[field] = text;
  }
  if (RIGHTS.includes(values.rights) && (values.rights !== 'unknown' || sayUnknown)) out.rights = values.rights;
  return out;
}

/** Reads details.json. A missing or damaged file is the same as an empty one; the pictures are never affected. */
export async function loadDetails(root) {
  try {
    const stored = JSON.parse(await fs.readFile(path.join(root, DETAILS_FILE), 'utf8')), out = emptyDetails();
    for (const kind of ['folders', 'pictures']) {
      for (const [key, values] of Object.entries(stored?.[kind] || {})) {
        const cleaned = clean(values, kind === 'pictures');
        if (typeof key === 'string' && key.length <= 600 && Object.keys(cleaned).length) out[kind][key] = cleaned;
      }
    }
    return out;
  } catch { return emptyDetails(); }
}

/**
 * What is known about one picture: what its folders say (outermost first; for each folder its own _folder.json, then
 * what the app wrote for that folder), then what its folder's note says about it by name, then what was written for
 * the picture itself.
 * @param {object} [pictureNotes] what folders' own notes say about single pictures, by path (scanLibrary gives it)
 */
export function detailsFor(relativePath, details, defaults = {}, pictureNotes = {}) {
  const out = { source: '', credit: '', licence: '', notes: '', rights: 'unknown' };
  const folders = relativePath.split('/').slice(0, -1);
  for (let depth = 1; depth <= folders.length; depth++) { const key = folders.slice(0, depth).join('/'); Object.assign(out, defaults[key] || {}, details.folders[key] || {}); }
  return Object.assign(out, pictureNotes[relativePath.normalize('NFC')] || {}, details.pictures[relativePath] || {});
}

/** What each folder says about its pictures, with the app's own entries laid over the folders' own notes. */
export function folderDetails(details, defaults = {}) {
  const out = {};
  for (const key of new Set([...Object.keys(defaults), ...Object.keys(details.folders)])) out[key] = { ...(defaults[key] || {}), ...(details.folders[key] || {}) };
  return out;
}

/**
 * Writes details for one picture or for a folder (which then holds for every picture inside it that says nothing
 * else). An empty field removes what was there. The file is replaced in one step, so it is never left half written.
 *
 * "Not settled yet" for one picture is written down only where its folders say something else: there it has to be
 * said outright, or the folder's word would stand. Anywhere else it is the same as saying nothing.
 * @param {'picture'|'folder'} target
 * @param {string} key the picture's or the folder's path inside the library, with forward slashes
 * @param {object} values source, credit, licence, notes, rights
 * @param {object} [defaults] what the folders' own notes say (scanLibrary gives it)
 * @param {object} [pictureNotes] what the folders' own notes say about single pictures (scanLibrary gives it)
 */
export async function saveDetails(root, target, key, values, defaults = {}, pictureNotes = {}) {
  const details = await loadDetails(root), kind = target === 'folder' ? 'folders' : 'pictures', cleaned = clean(values, kind === 'pictures');
  if (cleaned.rights === 'unknown' && detailsFor(key, { folders: details.folders, pictures: {} }, defaults, kind === 'pictures' ? pictureNotes : {}).rights === 'unknown') delete cleaned.rights;
  if (Object.keys(cleaned).length) details[kind][key] = cleaned; else delete details[kind][key];
  const sorted = { version: 1, folders: sortKeys(details.folders), pictures: sortKeys(details.pictures) };
  const file = path.join(root, DETAILS_FILE), draft = file + '.writing';
  await fs.writeFile(draft, JSON.stringify(sorted, null, 2) + '\n');
  await fs.rename(draft, file);
  return details;
}

const sortKeys = object => Object.fromEntries(Object.keys(object).sort(natural).map(k => [k, object[k]]));

/* ------------------------------------------------------------------ adding a picture the owner chose */

/** Something about the request that the owner can put right. The message is a plain sentence, shown as it is. */
export class Unusable extends Error {}

const ENDING = { jpeg: '.jpg', png: '.png', webp: '.webp', gif: '.gif' };
const NOT_IN_NAMES = /[<>:"|?*\u0000-\u001f\u007f]/;                 // what Windows does not allow in a name
const KEPT_BY_WINDOWS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i; // names Windows keeps for devices
const NAME_LENGTH = 80, FOLDER_LENGTH = 60, FOLDER_DEPTH = 4;
/** Two names that differ only in capitals are one name on Windows and on a Mac, so they are treated as one everywhere. */
const fold = name => name.normalize('NFC').toLowerCase();

/**
 * "Figure\Standing " → ["Figure", "Standing"]: the folder pictures are to go into, as a person typed it, checked so
 * that it is a place inside the library that every system can hold and that the app will show.
 */
export function folderParts(text) {
  const parts = String(text ?? '').normalize('NFC').split(/[\\/]+/).map(part => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!parts.length) throw new Unusable('Say which set the pictures go into.');
  if (parts.length > FOLDER_DEPTH) throw new Unusable(`That is too many folders inside each other. Use a set and at most ${FOLDER_DEPTH - 1} folders inside it.`);
  return parts.map(typed => {
    if (typed === '.' || typed === '..') throw new Unusable('A folder cannot be named with dots alone.');
    if (NOT_IN_NAMES.test(typed)) throw new Unusable('A folder name cannot contain any of these:  < > : " | ? *');
    if (typed.startsWith('.') || typed.startsWith('_')) throw new Unusable('The app passes over folders whose names begin with a dot or an underscore, so pictures added there would not show. Choose another name.');
    const part = typed.replace(/[. ]+$/, '');                       // Windows drops these from the end by itself
    if (KEPT_BY_WINDOWS.test(part)) throw new Unusable(`“${part}” is a name Windows keeps for itself. Choose another.`);
    if ([...part].length > FOLDER_LENGTH) throw new Unusable(`That name is too long. Keep each folder name under ${FOLDER_LENGTH} letters.`);
    return part;
  });
}

/**
 * The name a picture gets in the library: the name it came with, made safe for every system, with the ending that
 * fits what the file really is ("photo.jfif" that is a JPEG becomes "photo.jpg"), and never beginning with a dot or
 * an underscore (the app would pass it over).
 * @param {string} name the file's own name  @param {'jpeg'|'png'|'webp'|'gif'} type what its bytes say it is
 */
export function pictureFileName(name, type) {
  const base = String(name ?? '').normalize('NFC').split(/[\\/]/).pop().replace(/[<>:"|?*\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  const dot = base.lastIndexOf('.'), ending = dot > 0 && /^\.[a-z][a-z0-9]{0,4}$/i.test(base.slice(dot)) ? base.slice(dot) : '';
  const fits = PICTURE_TYPES.get(ending.toLowerCase()) === 'image/' + type;
  let stem = (ending ? base.slice(0, dot) : base).replace(/^[._\s]+/, '');
  stem = [...stem].slice(0, NAME_LENGTH).join('').replace(/[. ]+$/, '') || 'picture';
  if (KEPT_BY_WINDOWS.test(stem)) stem = 'picture ' + stem;
  return stem + (fits ? ending : ENDING[type]);
}

/** Why these bytes were not taken, in words for the owner. */
function whyNotAPicture(bytes) {
  if (!bytes.length) return 'the file is empty';
  const brand = bytes.length >= 12 && bytes.toString('latin1', 4, 8) === 'ftyp' ? bytes.toString('latin1', 8, 12) : '';
  if (/^(hei[cxms]|hev[cx]|mif1|msf1)$/.test(brand)) return 'a HEIC picture, the kind iPhones store: save it as JPEG first';
  if (/^avi[fs]$/.test(brand)) return 'an AVIF picture, which this app does not read yet';
  if (brand) return 'a video or another kind of file, not a picture this app can read';
  return 'not a picture this app can read (JPEG, PNG, WebP and GIF are)';
}

/**
 * The folder inside the library, by its real name. A folder that is already there under the same name in other
 * capitals is the one used (so "figure" lands in "Figure" on every system); what is missing is made.
 */
async function realFolder(root, parts) {
  for (let pass = 0; ; pass++) {
    let dir = root, missing = false;
    const real = [];
    for (const part of parts) {
      const entries = missing ? [] : await fs.readdir(dir, { withFileTypes: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
      const found = entries.find(entry => fold(entry.name) === fold(part));
      if (found && !found.isDirectory()) throw new Unusable(`“${found.name}” is already there and is not a folder. Choose another name.`);
      if (!found) missing = true;
      real.push(found ? found.name : part);
      dir = path.join(dir, real.at(-1));
    }
    const inside = path.relative(root, dir);
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) throw new Unusable('Pictures can only go into a folder inside the library.');
    if (!missing || pass) return { dir, folder: real.join('/') };
    await fs.mkdir(dir, { recursive: true });
  }
}

async function sameBytes(file, bytes) {
  try { const stat = await fs.stat(file); return stat.isFile() && stat.size === bytes.length && (await fs.readFile(file)).equals(bytes); }
  catch { return false; }
}

/**
 * Puts one picture into the library: a copy of the bytes the owner chose, under a name that was free. Nothing that
 * is already in the library is replaced, changed or removed, whatever happens. The answer says what was done:
 *
 *   added    a new file was written                              { file, id, folder, width, height }
 *   same     this very picture is already in that folder        { file, id, folder }   nothing was written
 *   refused  the bytes are not a picture this app reads         { why }                nothing was written
 *
 * A folder that cannot be used throws Unusable, with a sentence for the owner.
 * @param {string} root the library folder
 * @param {object} what
 * @param {string} what.folder where to, as typed: "Figure" or "Figure/Standing"
 * @param {string} what.name   the file's own name
 * @param {Buffer} what.bytes  the file
 * @param {(folder:string, size:number)=>string[]} [what.known] the pictures already known in that folder that are
 *        exactly this many bytes long (their paths): lets the same picture be recognised under another name
 */
export async function addPicture(root, { folder, name, bytes, known = () => [] }) {
  root = path.resolve(root);
  const parts = folderParts(folder), size = imageSize(bytes);
  if (!size) return { status: 'refused', why: whyNotAPicture(bytes) };
  const place = await realFolder(root, parts);
  const answer = (status, stored, more = {}) => { const file = place.folder + '/' + stored; return { status, file, id: pictureId(file), folder: place.folder, ...more }; };

  for (const file of known(place.folder, bytes.length)) {
    if (placeOf(file).folder === place.folder && await sameBytes(path.join(root, ...file.split('/')), bytes)) return answer('same', file.split('/').pop());
  }
  const present = new Map((await fs.readdir(place.dir)).map(entry => [fold(entry), entry]));
  const wanted = pictureFileName(name, size.type), dot = wanted.lastIndexOf('.'), stem = wanted.slice(0, dot), ending = wanted.slice(dot);
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? wanted : `${stem} (${n})${ending}`, there = present.get(fold(candidate));
    if (there) { if (await sameBytes(path.join(place.dir, there), bytes)) return answer('same', there); continue; }
    const full = path.join(place.dir, candidate);
    let handle;
    // "wx": make the file only if nothing of that name exists. If something does, this fails and nothing is touched.
    try { handle = await fs.open(full, 'wx'); }
    catch (error) { if (error.code === 'EEXIST') continue; throw error; }
    try { await handle.writeFile(bytes); await handle.close(); }
    catch (error) {
      // A half-written copy is taken away again. This is only ever the file this call made a moment ago.
      await handle.close().catch(() => {}); await fs.unlink(full).catch(() => {});
      throw error;
    }
    // Some systems store a name in another spelling of its accents than the one asked for; the stored one counts.
    const stored = (await fs.readdir(place.dir)).find(entry => fold(entry) === fold(candidate)) || candidate;
    return answer('added', stored, { width: size.width, height: size.height });
  }
  throw new Unusable('There are already very many pictures of that name in the folder.');
}

/* ------------------------------------------------------------------ what the library holds */

/** The sets, each with its picture count, its tags, a cover and how many of its pictures may be published; and every folder that holds pictures. */
export function summarise(pictures) {
  const sets = new Map(), rights = Object.fromEntries(RIGHTS.map(r => [r, 0])), folders = new Set();
  for (const p of pictures) {
    rights[p.rights]++;
    for (let parts = p.folder ? p.folder.split('/') : []; parts.length && !folders.has(parts.join('/')); parts = parts.slice(0, -1)) folders.add(parts.join('/'));
    if (!sets.has(p.set)) sets.set(p.set, { id: p.set, title: p.set, count: 0, publishable: 0, cover: p.id, coverWidth: p.width, coverHeight: p.height, tags: new Map() });
    const set = sets.get(p.set);
    set.count++;
    if (PUBLISHABLE.has(p.rights)) set.publishable++;
    for (const tag of p.tags) set.tags.set(tag, (set.tags.get(tag) || 0) + 1);
  }
  return {
    total: pictures.length,
    rights,
    folders: [...folders].sort(natural),
    sets: [...sets.values()].sort((a, b) => natural(a.title, b.title))
      .map(s => ({ ...s, tags: [...s.tags].sort((a, b) => natural(a[0], b[0])).map(([name, count]) => ({ name, count })) })),
  };
}
