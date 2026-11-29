// The picture library is a folder read as it is: top folders are sets, deeper folders are tags, and what is written
// about a picture (source, credit, rights) lives beside the pictures in details.json.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { scanLibrary, summarise, pictureId, placeOf, loadDetails, saveDetails, detailsFor, folderDetails, RIGHTS, DETAILS_FILE, FOLDER_FILE } from '../server/library.mjs';
import { picture } from '../tools/png.mjs';

let root;
const put = (relative, bytes) => { const file = path.join(root, ...relative.split('/')); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, bytes); };
const grey = (w, h, v = 128) => picture(w, h, () => [v, v, v]);

before(() => {
  root = mkdtempSync(path.join(tmpdir(), 'skilled-library-'));
  put('Figure/Standing/a 2.png', grey(40, 60));
  put('Figure/Standing/a 10.png', grey(40, 60));
  put('Figure/Seated/Back view/b.png', grey(60, 40));
  put('Hands/c.png', grey(30, 30));
  put('loose.png', grey(20, 10));
  put('Hands/notes.txt', 'not a picture');
  put('Hands/broken.jpg', 'this says it is a JPEG and is not');
  put('_later/skipped.png', grey(10, 10));
  put('Hands/.hidden.png', grey(10, 10));
});
after(() => rmSync(root, { recursive: true, force: true }));

test('folders become sets and tags; names with a dot or an underscore in front are passed over', async () => {
  const { pictures, problems } = await scanLibrary(root);
  assert.deepEqual(pictures.map(p => p.file), ['Figure/Seated/Back view/b.png', 'Figure/Standing/a 2.png', 'Figure/Standing/a 10.png', 'Hands/c.png', 'loose.png'],
    'sorted as a person would sort them: "a 2" before "a 10"');
  const b = pictures[0];
  assert.equal(b.set, 'Figure'); assert.deepEqual(b.tags, ['Seated', 'Back view']); assert.equal(b.folder, 'Figure/Seated/Back view');
  assert.equal(b.name, 'b'); assert.equal(b.width, 60); assert.equal(b.height, 40); assert.equal(b.type, 'image/png');
  assert.equal(pictures.at(-1).set, 'Unsorted', 'a picture directly in the library folder still has a set');
  assert.deepEqual(problems, [{ file: 'Hands/broken.jpg', why: 'not a picture this app can read' }]);
  assert.ok(pictures.every(p => !p.file.includes('\\')), 'paths use forward slashes on every system');
});

test('a picture is known by its place: the same path gives the same id on any system', () => {
  assert.equal(pictureId('Figure/Standing/a 2.png'), pictureId('Figure/Standing/a 2.png'));
  assert.notEqual(pictureId('Figure/Standing/a 2.png'), pictureId('Figure/Standing/a 10.png'));
  assert.match(pictureId('Hands/c.png'), /^p[\w-]{14}$/);
  assert.deepEqual(placeOf('Hands/c.png'), { set: 'Hands', tags: [], folder: 'Hands' });
  assert.deepEqual(placeOf('c.png'), { set: 'Unsorted', tags: [], folder: '' });
});

test('the summary counts sets, tags and how many pictures may be published', async () => {
  const { pictures } = await scanLibrary(root), summary = summarise(pictures);
  assert.equal(summary.total, 5);
  assert.deepEqual(summary.sets.map(s => [s.id, s.count]), [['Figure', 3], ['Hands', 1], ['Unsorted', 1]]);
  assert.deepEqual(summary.sets[0].tags, [{ name: 'Back view', count: 1 }, { name: 'Seated', count: 1 }, { name: 'Standing', count: 2 }]);
  assert.deepEqual(summary.rights, { own: 0, licensed: 0, open: 0, unknown: 5 }, 'nothing is assumed to be publishable');
  assert.equal(summary.sets[0].publishable, 0);
  assert.equal(summary.sets[0].cover, pictures[0].id);
});

test('details: a folder speaks for its pictures, a picture’s own entry speaks louder, and nothing unknown is kept', async () => {
  await saveDetails(root, 'folder', 'Figure', { rights: 'own', credit: 'Me', source: 'My own photographs' });
  await saveDetails(root, 'folder', 'Figure/Seated', { credit: 'A friend', rights: 'licensed', licence: 'Email, March 2026' });
  await saveDetails(root, 'picture', 'Figure/Standing/a 2.png', { notes: '  Good  \u0007 gesture ', rights: 'nonsense', extra: 'dropped', credit: 'x'.repeat(500) });
  const { pictures } = await scanLibrary(root), by = Object.fromEntries(pictures.map(p => [p.file, p]));
  assert.equal(by['Figure/Standing/a 10.png'].rights, 'own'); assert.equal(by['Figure/Standing/a 10.png'].credit, 'Me');
  assert.equal(by['Figure/Seated/Back view/b.png'].rights, 'licensed', 'the nearer folder decides');
  assert.equal(by['Figure/Seated/Back view/b.png'].source, 'My own photographs', 'what the nearer folder does not say comes from the one above');
  assert.equal(by['Figure/Standing/a 2.png'].notes, 'Good gesture', 'control characters and spare spaces are cleaned');
  assert.equal(by['Figure/Standing/a 2.png'].rights, 'own', 'a made-up kind of rights is not kept; the folder’s stands');
  assert.equal(by['Figure/Standing/a 2.png'].credit.length, 200);
  assert.equal(by['Hands/c.png'].rights, 'unknown');
  assert.deepEqual(summarise(pictures).rights, { own: 2, licensed: 1, open: 0, unknown: 2 });

  const stored = JSON.parse(readFileSync(path.join(root, DETAILS_FILE), 'utf8'));
  assert.equal(stored.version, 1); assert.equal(stored.pictures['Figure/Standing/a 2.png'].extra, undefined);
  assert.ok(!existsSync(path.join(root, DETAILS_FILE + '.writing')), 'no half-written file is left behind');

  // An empty form removes the entry.
  await saveDetails(root, 'folder', 'Figure/Seated', { credit: '', rights: 'unknown' });
  assert.equal((await loadDetails(root)).folders['Figure/Seated'], undefined);
  assert.deepEqual(RIGHTS, ['own', 'licensed', 'open', 'unknown']);
});

test('a damaged details file costs the details, never the pictures', async () => {
  writeFileSync(path.join(root, DETAILS_FILE), '{ this is not JSON');
  const { pictures } = await scanLibrary(root);
  assert.equal(pictures.length, 5);
  assert.ok(pictures.every(p => p.rights === 'unknown'));
  assert.deepEqual(detailsFor('x/y.png', { folders: {}, pictures: {} }), { source: '', credit: '', licence: '', notes: '', rights: 'unknown' });
});

test('sizes are remembered between scans, and a file that changed is read again', async () => {
  const first = await scanLibrary(root);
  assert.equal(first.cache.size, 5);
  // A remembered size is trusted while the file's length and time are the same…
  const told = new Map(first.cache); told.set('Hands/c.png', { ...told.get('Hands/c.png'), width: 999 });
  assert.equal((await scanLibrary(root, { cache: told })).pictures.find(p => p.file === 'Hands/c.png').width, 999);
  // …and read afresh when the file is another one.
  put('Hands/c.png', grey(31, 33));
  const again = await scanLibrary(root, { cache: told }), c = again.pictures.find(p => p.file === 'Hands/c.png');
  assert.equal(c.width, 31); assert.equal(c.height, 33);
  assert.equal(c.id, first.pictures.find(p => p.file === 'Hands/c.png').id, 'the same place keeps the same id');
});

test('a folder can say for itself whose its pictures are; what the app wrote speaks louder', async () => {
  put('Casts/' + FOLDER_FILE, JSON.stringify({ rights: 'open', licence: 'CC0', credit: 'A museum', nonsense: 1 }));
  put('Casts/head.png', grey(20, 20)); put('Casts/Feet/foot.png', grey(20, 20));
  put('Broken note/' + FOLDER_FILE, '{ not json'); put('Broken note/a.png', grey(20, 20));
  let found = await scanLibrary(root), by = Object.fromEntries(found.pictures.map(p => [p.file, p]));
  assert.equal(by['Casts/head.png'].rights, 'open'); assert.equal(by['Casts/Feet/foot.png'].licence, 'CC0', 'it holds for folders inside as well');
  assert.deepEqual(found.defaults, { Casts: { credit: 'A museum', licence: 'CC0', rights: 'open' } });
  assert.ok(!found.pictures.some(p => p.file.endsWith(FOLDER_FILE)), 'the note is not a picture');
  assert.equal(by['Broken note/a.png'].rights, 'unknown');
  assert.ok(found.problems.some(p => p.file === 'Broken note/' + FOLDER_FILE), 'a note that cannot be read is reported, and passed over');

  await saveDetails(root, 'folder', 'Casts', { rights: 'licensed', credit: 'Someone else' });
  found = await scanLibrary(root); by = Object.fromEntries(found.pictures.map(p => [p.file, p]));
  assert.equal(by['Casts/head.png'].rights, 'licensed'); assert.equal(by['Casts/head.png'].credit, 'Someone else');
  assert.equal(by['Casts/head.png'].licence, 'CC0', 'what the app did not say still comes from the folder’s own note');
  assert.deepEqual(folderDetails(found.details, found.defaults).Casts, { credit: 'Someone else', licence: 'CC0', rights: 'licensed' });
  assert.deepEqual(detailsFor('Casts/head.png', { folders: {}, pictures: {} }, found.defaults).rights, 'open');
});

test('a library folder that does not exist yet is an empty library, not an error', async () => {
  const { pictures, problems } = await scanLibrary(path.join(root, 'nowhere'));
  assert.deepEqual(pictures, []); assert.deepEqual(problems, []);
});
