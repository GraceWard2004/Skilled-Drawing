// Where the library lives when no other folder is named: one folder in the person's own user folder, the same for
// every copy of the app. A newer version unpacked into a new folder then finds the pictures where they were.
//
//   Windows:  C:\Users\<you>\Skilled Drawing library
//   Mac:      /Users/<you>/Skilled Drawing library
//
// Not in Documents: on many Windows computers Documents is kept in OneDrive, where a large library would fill the
// free space and pictures can be left "online only".
import { promises as fs } from 'node:fs';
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
 * How many pictures are in a folder apart from the starter set. Used on the app's own "library" folder: before 0.3
 * that was where the pictures lived, and a person may still copy them there out of habit.
 */
export async function picturesLeftIn(dir) {
  let names;
  try { names = await fs.readdir(dir, { recursive: true }); } catch { return 0; }
  return names.map(name => name.split(path.sep).join('/'))
    .filter(name => !name.startsWith(STARTER[0] + '/') && !name.split('/').some(part => part.startsWith('.') || part.startsWith('_'))
      && PICTURE_TYPES.has(path.posix.extname(name).toLowerCase())).length;
}
