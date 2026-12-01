// The picture library is a folder read as it is: top folders are sets, deeper folders are tags, and what is written
// about a picture (source, credit, rights) lives beside the pictures in details.json.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync, existsSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { scanLibrary, summarise, pictureId, placeOf, loadDetails, saveDetails, detailsFor, folderDetails, addPicture, folderParts, pictureFileName, Unusable,
  RIGHTS, DETAILS_FILE, FOLDER_FILE } from '../server/library.mjs';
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
  assert.deepEqual(summary.folders, ['Figure', 'Figure/Seated', 'Figure/Seated/Back view', 'Figure/Standing', 'Hands'], 'every folder that holds pictures, for choosing where new ones go');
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

/* ------------------------------------------------------------------ adding pictures the owner chose */

/** The first bytes of a JPEG: enough for its size to be read, as for a real one. */
const jpeg = (width, height) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0,
  0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
const container = brand => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftyp' + brand), Buffer.alloc(40)]);

test('a folder typed by a person becomes a place inside the library, or is refused in words', () => {
  assert.deepEqual(folderParts('Figure'), ['Figure']);
  assert.deepEqual(folderParts(' Figure \\ Standing   poses / '), ['Figure', 'Standing poses'], 'either slash, and spare spaces, as people type them');
  assert.deepEqual(folderParts('/Figure//Seated.'), ['Figure', 'Seated'], 'Windows drops a dot at the end by itself, so it is dropped here');
  assert.deepEqual(folderParts('Console/Company'), ['Console', 'Company'], 'only the exact device names are kept by Windows');
  assert.deepEqual(folderParts('Études/Mains'), ['Études', 'Mains']);
  assert.deepEqual(folderParts('Old\tmasters'), ['Old masters'], 'a tab is a space');
  for (const bad of ['', '   ', '/', '..', 'Figure/../Hands', './x', 'C:\\Users\\me', 'a<b', 'what?', '_later', 'Figure/.hidden', 'CON', 'Figure/lpt1', 'nul.txt', 'x'.repeat(61), 'a/b/c/d/e', 'bell\u0007']) {
    assert.throws(() => folderParts(bad), Unusable, JSON.stringify(bad));
  }
});

test('a picture keeps its name, made safe, with the ending that fits what it really is', () => {
  assert.equal(pictureFileName('hand study.jpg', 'jpeg'), 'hand study.jpg');
  assert.equal(pictureFileName('IMG_0042.JPG', 'jpeg'), 'IMG_0042.JPG', 'a right ending is left as it was written');
  assert.equal(pictureFileName('download.jfif', 'jpeg'), 'download.jpg', 'what browsers on Windows often call a JPEG');
  assert.equal(pictureFileName('says png.png', 'jpeg'), 'says png.jpg');
  assert.equal(pictureFileName('no ending', 'webp'), 'no ending.webp');
  assert.equal(pictureFileName('Screenshot 2026.11.30', 'png'), 'Screenshot 2026.11.30.png', 'a date is not an ending');
  assert.equal(pictureFileName('_MG_1234.jpg', 'jpeg'), 'MG_1234.jpg', 'a name beginning with an underscore would be passed over by the app');
  assert.equal(pictureFileName('..hidden.gif', 'gif'), 'hidden.gif');
  assert.equal(pictureFileName('C:\\Users\\me\\Downloads\\a.png', 'png'), 'a.png');
  assert.equal(pictureFileName('../../outside.png', 'png'), 'outside.png');
  assert.equal(pictureFileName('what? <this>.png', 'png'), 'what this.png');
  assert.equal(pictureFileName('con.png', 'png'), 'picture con.png');
  assert.equal(pictureFileName('', 'jpeg'), 'picture.jpg');
  assert.equal(pictureFileName('é'.repeat(200) + '.png', 'png'), 'é'.repeat(80) + '.png');
});

test('adding a picture: a copy goes where it was asked, and nothing already there is ever replaced', async () => {
  const lib = mkdtempSync(path.join(tmpdir(), 'skilled-add-')), standing = path.join(lib, 'Figure', 'Standing');
  try {
    const a = grey(40, 60, 100), b = grey(40, 60, 200);
    const first = await addPicture(lib, { folder: 'Figure/Standing', name: 'pose.png', bytes: a });
    assert.deepEqual(first, { status: 'added', file: 'Figure/Standing/pose.png', id: pictureId('Figure/Standing/pose.png'), folder: 'Figure/Standing', width: 40, height: 60 });
    assert.deepEqual(readFileSync(path.join(standing, 'pose.png')), a, 'byte for byte the file that was given');

    // The same file again: recognised, nothing written.
    assert.deepEqual(await addPicture(lib, { folder: 'Figure/Standing', name: 'pose.png', bytes: a }), { status: 'same', file: first.file, id: first.id, folder: 'Figure/Standing' });
    // Another picture that happens to have the same name gets a name of its own; the first is as it was.
    const second = await addPicture(lib, { folder: 'Figure/Standing', name: 'pose.png', bytes: b });
    assert.deepEqual([second.status, second.file], ['added', 'Figure/Standing/pose (2).png']);
    assert.deepEqual(readFileSync(path.join(standing, 'pose.png')), a, 'the picture that was there is untouched');
    assert.deepEqual(readFileSync(path.join(standing, 'pose (2).png')), b);
    assert.deepEqual((await addPicture(lib, { folder: 'Figure/Standing', name: 'pose.png', bytes: b })).file, 'Figure/Standing/pose (2).png', 'and that one is recognised in its turn');
    assert.equal((await addPicture(lib, { folder: 'Figure/Standing', name: 'pose.png', bytes: grey(40, 60, 30) })).file, 'Figure/Standing/pose (3).png');

    // "figure\standing" is the folder that is already there, on every system; a name that differs only in capitals counts as taken.
    const capitals = await addPicture(lib, { folder: 'figure\\STANDING', name: 'POSE.PNG', bytes: grey(41, 61) });
    assert.deepEqual([capitals.file, capitals.folder], ['Figure/Standing/POSE (4).PNG', 'Figure/Standing']);
    assert.deepEqual(readdirSync(lib), ['Figure'], 'no second folder in other capitals');
    assert.deepEqual(readdirSync(standing).sort(), ['POSE (4).PNG', 'pose (2).png', 'pose (3).png', 'pose.png']);

    // The same picture under another name (downloaded twice, say) is recognised when the library knows a file of that length there.
    const twin = await addPicture(lib, { folder: 'Figure/Standing', name: 'pose (1).png', bytes: a, known: (folder, size) => (folder === 'Figure/Standing' && size === a.length ? ['Figure/Standing/pose.png'] : []) });
    assert.deepEqual([twin.status, twin.file], ['same', 'Figure/Standing/pose.png']);
    // …and a file of the same length that is another picture is not mistaken for it.
    const other = await addPicture(lib, { folder: 'Figure/Standing', name: 'other.png', bytes: b, known: () => ['Figure/Standing/pose.png', 'Figure/Standing/gone.png', 'Hands/elsewhere.png'] });
    assert.deepEqual([other.status, other.file], ['added', 'Figure/Standing/other.png']);
    assert.equal(readdirSync(standing).length, 5, 'one more file, under its own name');

    // What a file is called does not decide what it is, and its ending is put right.
    assert.equal((await addPicture(lib, { folder: 'Hands', name: 'download.jfif', bytes: jpeg(300, 200) })).file, 'Hands/download.jpg');
    assert.equal((await addPicture(lib, { folder: 'Hands', name: 'really a jpeg.png', bytes: jpeg(301, 200) })).file, 'Hands/really a jpeg.jpg');
    assert.equal((await addPicture(lib, { folder: 'Hands', name: '_MG_7.JPG', bytes: jpeg(302, 200) })).file, 'Hands/MG_7.JPG');
    assert.deepEqual(await addPicture(lib, { folder: 'Hands', name: 'notes.txt', bytes: Buffer.from('just words') }), { status: 'refused', why: 'not a picture this app can read (JPEG, PNG, WebP and GIF are)' });
    assert.match((await addPicture(lib, { folder: 'Hands', name: 'pretends.jpg', bytes: Buffer.from('<html><script>alert(1)</script></html>') })).why, /not a picture/);
    assert.match((await addPicture(lib, { folder: 'Hands', name: 'IMG_1.HEIC', bytes: container('heic') })).why, /HEIC.*JPEG first/);
    assert.match((await addPicture(lib, { folder: 'Hands', name: 'clip.mp4', bytes: container('isom') })).why, /video/);
    assert.match((await addPicture(lib, { folder: 'Hands', name: 'empty.jpg', bytes: Buffer.alloc(0) })).why, /empty/);
    assert.deepEqual(readdirSync(path.join(lib, 'Hands')).sort(), ['MG_7.JPG', 'download.jpg', 'really a jpeg.jpg'], 'what was refused left nothing behind');

    // A place that cannot be used is refused in words, and nothing is written anywhere.
    const outside = 'outside-' + path.basename(lib);
    for (const folder of ['../' + outside, '..\\' + outside, '', '_later', 'a:b']) await assert.rejects(addPicture(lib, { folder, name: 'x.png', bytes: a }), Unusable, JSON.stringify(folder));
    assert.ok(!existsSync(path.join(lib, '..', outside)) && !existsSync(path.join(lib, '_later')));
    writeFileSync(path.join(lib, 'Figure', 'A file'), 'x');
    await assert.rejects(addPicture(lib, { folder: 'Figure/a FILE/inside', name: 'x.png', bytes: a }), /“A file” is already there and is not a folder/);
    assert.equal(readFileSync(path.join(lib, 'Figure', 'A file'), 'utf8'), 'x');
    // A shortcut to a folder somewhere else is not followed out of the library (Windows needs special rights to make one, so not tried there).
    if (process.platform !== 'win32') {
      const elsewhere = mkdtempSync(path.join(tmpdir(), 'skilled-elsewhere-'));
      try {
        symlinkSync(elsewhere, path.join(lib, 'Shortcut'));
        await assert.rejects(addPicture(lib, { folder: 'Shortcut', name: 'x.png', bytes: a }), Unusable);
        assert.deepEqual(readdirSync(elsewhere), []);
      } finally { rmSync(elsewhere, { recursive: true, force: true }); }
    }

    // What was added is what the library then reads, under the ids that were given.
    const { pictures, problems } = await scanLibrary(lib);
    assert.deepEqual(pictures.map(p => p.file).sort(), ['Figure/Standing/POSE (4).PNG', 'Figure/Standing/other.png', 'Figure/Standing/pose (2).png', 'Figure/Standing/pose (3).png', 'Figure/Standing/pose.png',
      'Hands/MG_7.JPG', 'Hands/download.jpg', 'Hands/really a jpeg.jpg']);
    assert.equal(pictures.find(p => p.file === first.file).id, first.id); assert.equal(pictures.find(p => p.file === capitals.file).id, capitals.id);
    assert.deepEqual(problems, []);
    assert.deepEqual(pictures.find(p => p.file === 'Hands/download.jpg').type, 'image/jpeg');
  } finally { rmSync(lib, { recursive: true, force: true }); }
});

test('one picture can be “not settled” inside a folder that is settled, and only then is it written down', async () => {
  const lib = mkdtempSync(path.join(tmpdir(), 'skilled-unsettled-'));
  try {
    for (const name of ['mine.png', 'found.png']) { mkdirSync(path.join(lib, 'Figure'), { recursive: true }); writeFileSync(path.join(lib, 'Figure', name), grey(20, 20)); }
    await saveDetails(lib, 'folder', 'Figure', { rights: 'own' });
    await saveDetails(lib, 'picture', 'Figure/found.png', { rights: 'unknown', source: 'Pinterest' });
    let by = Object.fromEntries((await scanLibrary(lib)).pictures.map(p => [p.name, p]));
    assert.equal(by.mine.rights, 'own'); assert.equal(by.found.rights, 'unknown', 'the picture’s own word stands against its folder’s');
    assert.deepEqual((await loadDetails(lib)).pictures['Figure/found.png'], { source: 'Pinterest', rights: 'unknown' });
    // Where no folder says anything, "not settled" is the same as saying nothing, and nothing is kept.
    await saveDetails(lib, 'folder', 'Figure', {});
    await saveDetails(lib, 'picture', 'Figure/mine.png', { rights: 'unknown' });
    assert.equal((await loadDetails(lib)).pictures['Figure/mine.png'], undefined);
    // A folder's own note counts as the folder speaking.
    writeFileSync(path.join(lib, 'Figure', FOLDER_FILE), JSON.stringify({ rights: 'open', licence: 'CC0' }));
    const { defaults } = await scanLibrary(lib);
    await saveDetails(lib, 'picture', 'Figure/mine.png', { rights: 'unknown' }, defaults);
    by = Object.fromEntries((await scanLibrary(lib)).pictures.map(p => [p.name, p]));
    assert.equal(by.mine.rights, 'unknown'); assert.equal(by.mine.licence, 'CC0', 'the rest still comes from the folder');
  } finally { rmSync(lib, { recursive: true, force: true }); }
});

test('a folder’s note can say where each of its pictures came from, by name; the owner’s own word still speaks louder', async () => {
  const lib = mkdtempSync(path.join(tmpdir(), 'skilled-pins-')), at = (rel, bytes) => { const file = path.join(lib, ...rel.split('/')); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, bytes); };
  try {
    const note = JSON.stringify({ source: 'Pinterest, a board', pictures: {
      'pin 1.png': { source: 'https://www.pinterest.com/pin/1/', notes: 'Pin title: one', rights: 'unknown' },
      'pin 2.png': { source: 'https://www.pinterest.com/pin/2/', rights: 'unknown' },
      'not here.png': { source: 'nothing' }, '../Mine/a.png': { source: 'a way out' }, 'odd.png': 'not details' } });
    at('Mine/a.png', grey(20, 20)); at('Mine/Pinterest/' + FOLDER_FILE, note);
    for (const n of [1, 2, 3]) at(`Mine/Pinterest/pin ${n}.png`, grey(20, 20, n * 40));
    await saveDetails(lib, 'folder', 'Mine', { rights: 'own', credit: 'Me' });

    let found = await scanLibrary(lib), by = Object.fromEntries(found.pictures.map(p => [p.file, p]));
    assert.equal(by['Mine/Pinterest/pin 1.png'].source, 'https://www.pinterest.com/pin/1/');
    assert.equal(by['Mine/Pinterest/pin 1.png'].notes, 'Pin title: one');
    assert.equal(by['Mine/Pinterest/pin 1.png'].rights, 'unknown', 'a pin stays unsettled inside a folder the owner calls their own');
    assert.equal(by['Mine/Pinterest/pin 1.png'].credit, 'Me', 'what the note does not say still comes from the folders');
    assert.equal(by['Mine/Pinterest/pin 3.png'].source, 'Pinterest, a board', 'a picture the note does not name takes the folder’s word');
    assert.equal(by['Mine/a.png'].source, '', 'the note speaks for its own folder only');
    assert.deepEqual(Object.keys(found.pictureNotes).sort(), ['Mine/Pinterest/not here.png', 'Mine/Pinterest/pin 1.png', 'Mine/Pinterest/pin 2.png'],
      'names that lead elsewhere, and entries that are not details, are passed over');
    assert.equal(found.problems.length, 0);

    // The owner settles one pin: their word is written in details.json and stands above the note.
    await saveDetails(lib, 'picture', 'Mine/Pinterest/pin 2.png', { rights: 'licensed', licence: 'email from the photographer' }, found.defaults, found.pictureNotes);
    // Saying "not settled" for a pin the note already calls unsettled needs nothing written.
    await saveDetails(lib, 'picture', 'Mine/Pinterest/pin 1.png', { rights: 'unknown' }, found.defaults, found.pictureNotes);
    found = await scanLibrary(lib); by = Object.fromEntries(found.pictures.map(p => [p.file, p]));
    assert.equal(by['Mine/Pinterest/pin 2.png'].rights, 'licensed');
    assert.equal(by['Mine/Pinterest/pin 2.png'].source, 'https://www.pinterest.com/pin/2/');
    assert.equal(by['Mine/Pinterest/pin 1.png'].rights, 'unknown');
    assert.deepEqual(Object.keys((await loadDetails(lib)).pictures), ['Mine/Pinterest/pin 2.png']);
    assert.equal(readFileSync(path.join(lib, 'Mine', 'Pinterest', FOLDER_FILE), 'utf8'), note, 'the note itself is never written by the app');
  } finally { rmSync(lib, { recursive: true, force: true }); }
});
