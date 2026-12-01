// Where the library lives when no other folder is named: one folder in the person's own user folder, the same for
// every copy of the app. A newer version unpacked into a new folder then finds the pictures where they were.
//
//   Windows:  C:\Users\<you>\Skilled Drawing library
//   Mac:      /Users/<you>/Skilled Drawing library
//
// Not in Documents: on many Windows computers Documents is kept in OneDrive, where a large library would fill the
// free space and pictures can be left "online only".
import { constants as fsConstants, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PICTURE_TYPES } from './library.mjs';

export const HOME_NAME = 'Skilled Drawing library';
/** What the app brings with it, copied into a new library the first time. */
export const STARTER = ['Basic forms', 'How to add pictures.txt'];

export function homeLibrary(home = os.homedir()) { return path.join(home, HOME_NAME); }

/**
 * Makes the library folder the first time, with a copy of the starter set and the guide in it. A folder that is
 * already there is left exactly as it is (even an empty one, even one without the starter set): nothing in it is
 * read, changed or replaced here.
 * @param {string} dir the library folder
 * @param {string} starterDir the app's own "library" folder, which holds the starter set
 * @returns {Promise<'made'|'there'>}
 */
export async function prepareLibrary(dir, starterDir) {
  try { await fs.mkdir(dir); }
  catch (error) { if (error.code === 'EEXIST') return 'there'; throw error; }
  for (const name of STARTER) {
    try { await fs.cp(path.join(starterDir, name), path.join(dir, name), { recursive: true, force: false, errorOnExist: false }); }
    catch { /* a starter set that cannot be copied leaves the library empty, which the app explains */ }
  }
  return 'made';
}

/**
 * Copies into the library what came inside this copy of the app: its own "library" folder, apart from the starter
 * set and the guide. That is how a ZIP of the app can bring pictures with it (the owner's sorted pins did), and how a
 * library copied into the app's folder out of habit (where it lived before 0.3) still arrives.
 *
 * - Only pictures, folder notes (_folder.json) and, when the library has none yet, details.json are copied.
 * - Copy only: nothing in the app's folder is changed, and nothing in the library is ever replaced (a place that is
 *   taken is left as it is).
 * - Each file once: what was brought in is remembered in `recordFile`, so a picture the owner later deletes from the
 *   library does not come back at the next start.
 * @param {string} fromDir the app's own "library" folder
 * @param {string} toDir the library
 * @param {string} recordFile where to remember what was brought in (in the app's data folder)
 * @param {(done:number, of:number)=>void} [progress]
 * @returns {Promise<{copied:number, pictures:number, there:number, failed:number}>}
 */
export async function bringIn(fromDir, toDir, recordFile, progress = () => {}) {
  const result = { copied: 0, pictures: 0, there: 0, failed: 0 };
  if (path.resolve(fromDir) === path.resolve(toDir)) return result;
  let names;
  try { names = await fs.readdir(fromDir, { recursive: true }); } catch { return result; }
  let record;
  try { record = new Set(JSON.parse(await fs.readFile(recordFile, 'utf8'))); } catch { record = new Set(); }
  const wanted = names.map(name => name.split(path.sep).join('/')).filter(rel => {
    const parts = rel.split('/'), name = parts.at(-1);
    if (parts[0] === STARTER[0] || rel === STARTER[1] || parts.some(part => part.startsWith('.'))) return false;
    return rel === 'details.json' || name === '_folder.json' || PICTURE_TYPES.has(path.posix.extname(name).toLowerCase());
  }).sort().filter(rel => !record.has(rel));
  if (!wanted.length) return result;

  let done = 0;
  for (const rel of wanted) {
    const from = path.join(fromDir, ...rel.split('/')), to = path.join(toDir, ...rel.split('/'));
    try {
      if (!(await fs.stat(from)).isFile()) continue;
      await fs.mkdir(path.dirname(to), { recursive: true });
      await fs.copyFile(from, to, fsConstants.COPYFILE_EXCL);
      result.copied++;
      if (PICTURE_TYPES.has(path.posix.extname(rel).toLowerCase())) result.pictures++;
      record.add(rel);
    } catch (error) {
      if (error.code === 'EEXIST') { result.there++; record.add(rel); } else result.failed++;
    }
    if (++done % 100 === 0) progress(done, wanted.length);
  }
  try {
    await fs.mkdir(path.dirname(recordFile), { recursive: true });
    await fs.writeFile(recordFile, JSON.stringify([...record].sort()));
  } catch { /* without the record, the next start finds the places taken and copies nothing twice */ }
  return result;
}
