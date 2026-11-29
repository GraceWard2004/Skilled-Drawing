// The picture library: a folder of the owner's own reference pictures, read as it is.
//
//   library/
//     Figure/                 a top-level folder is a SET (what you choose from when you start drawing)
//       Standing/a.jpg        folders inside a set become TAGS of the pictures in them
//       Seated/b.jpg
//     Hands/c.png
//     Hands/_folder.json      optional: the same details for everything in this folder, written by hand
//     details.json            where each picture came from and whether it may be published (written by the app)
//
// Nothing is copied or changed: the app only reads the pictures. Names beginning with "." or "_" are passed over.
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
/** A folder may say for itself where its pictures came from (the starter set does). What the app writes in details.json speaks louder. */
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

  const details = await loadDetails(root), fresh = new Map(), pictures = [], defaults = {};
  for (const note of notes) {
    try { const said = clean(JSON.parse(await fs.readFile(note.full, 'utf8'))); if (Object.keys(said).length) defaults[note.folder] = said; }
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
          type: PICTURE_TYPES.get(path.posix.extname(rel).toLowerCase()), ...entry, ...detailsFor(rel, details, defaults) };
      } catch (e) { problems.push({ file: rel, why: e.code === 'EACCES' || e.code === 'EPERM' ? 'the file cannot be opened' : 'the file could not be read' }); }
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  return { pictures: pictures.filter(Boolean), problems: problems.sort((a, b) => natural(a.file, b.file)), cache: fresh, details, defaults };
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

function clean(values) {
  const out = {};
  if (!values || typeof values !== 'object') return out;
  for (const [field, max] of Object.entries(FIELDS)) {
    const text = typeof values[field] === 'string' ? values[field].replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
    if (text) out[field] = text;
  }
  if (RIGHTS.includes(values.rights) && values.rights !== 'unknown') out.rights = values.rights;
  return out;
}

/** Reads details.json. A missing or damaged file is the same as an empty one; the pictures are never affected. */
export async function loadDetails(root) {
  try {
    const stored = JSON.parse(await fs.readFile(path.join(root, DETAILS_FILE), 'utf8')), out = emptyDetails();
    for (const kind of ['folders', 'pictures']) {
      for (const [key, values] of Object.entries(stored?.[kind] || {})) {
        const cleaned = clean(values);
        if (typeof key === 'string' && key.length <= 600 && Object.keys(cleaned).length) out[kind][key] = cleaned;
      }
    }
    return out;
  } catch { return emptyDetails(); }
}

/**
 * What is known about one picture: what its folders say (outermost first; for each folder its own _folder.json, then
 * what the app wrote for that folder), then what was written for the picture itself.
 */
export function detailsFor(relativePath, details, defaults = {}) {
  const out = { source: '', credit: '', licence: '', notes: '', rights: 'unknown' };
  const folders = relativePath.split('/').slice(0, -1);
  for (let depth = 1; depth <= folders.length; depth++) { const key = folders.slice(0, depth).join('/'); Object.assign(out, defaults[key] || {}, details.folders[key] || {}); }
  return Object.assign(out, details.pictures[relativePath] || {});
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
 * @param {'picture'|'folder'} target
 * @param {string} key the picture's or the folder's path inside the library, with forward slashes
 */
export async function saveDetails(root, target, key, values) {
  const details = await loadDetails(root), kind = target === 'folder' ? 'folders' : 'pictures', cleaned = clean(values);
  if (Object.keys(cleaned).length) details[kind][key] = cleaned; else delete details[kind][key];
  const sorted = { version: 1, folders: sortKeys(details.folders), pictures: sortKeys(details.pictures) };
  const file = path.join(root, DETAILS_FILE), draft = file + '.writing';
  await fs.writeFile(draft, JSON.stringify(sorted, null, 2) + '\n');
  await fs.rename(draft, file);
  return details;
}

const sortKeys = object => Object.fromEntries(Object.keys(object).sort(natural).map(k => [k, object[k]]));

/* ------------------------------------------------------------------ what the library holds */

/** The sets, each with its picture count, its tags, a cover and how many of its pictures may be published. */
export function summarise(pictures) {
  const sets = new Map(), rights = Object.fromEntries(RIGHTS.map(r => [r, 0]));
  for (const p of pictures) {
    rights[p.rights]++;
    if (!sets.has(p.set)) sets.set(p.set, { id: p.set, title: p.set, count: 0, publishable: 0, cover: p.id, coverWidth: p.width, coverHeight: p.height, tags: new Map() });
    const set = sets.get(p.set);
    set.count++;
    if (PUBLISHABLE.has(p.rights)) set.publishable++;
    for (const tag of p.tags) set.tags.set(tag, (set.tags.get(tag) || 0) + 1);
  }
  return {
    total: pictures.length,
    rights,
    sets: [...sets.values()].sort((a, b) => natural(a.title, b.title))
      .map(s => ({ ...s, tags: [...s.tags].sort((a, b) => natural(a[0], b[0])).map(([name, count]) => ({ name, count })) })),
  };
}
