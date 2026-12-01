// The server, started for real on a spare port with a small library made for the test (never the real one).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp, localAddresses, VERSION } from '../server/server.mjs';
import { pictureId } from '../server/library.mjs';
import { picture } from '../tools/png.mjs';

let root, app, base, port;
const library = () => path.join(root, 'library');
const put = (relative, bytes) => { const file = path.join(library(), ...relative.split('/')); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, bytes); };
const flat = (w, h, colour) => picture(w, h, () => colour);

/**
 * A request with full control over its headers (fetch will not let a test set Host or Origin). A body that is
 * bytes is sent as it is; anything else as JSON. `to` names another app than the main one: { host, port }.
 */
function ask(route, { method = 'GET', headers = {}, body, to = {} } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.isBuffer(body) || typeof body === 'string' ? body : JSON.stringify(body);
    const request = http.request({ host: to.host || '127.0.0.1', port: to.port || port, path: route, method, headers: { ...(data !== null && !headers['Content-Type'] ? { 'Content-Type': 'application/json' } : {}), ...headers } }, response => {
      const parts = []; response.on('data', part => parts.push(part));
      response.on('end', () => { const bytes = Buffer.concat(parts); let json = null; try { json = JSON.parse(bytes.toString('utf8')); } catch { /* not JSON */ } resolve({ status: response.statusCode, headers: response.headers, bytes, json }); });
    });
    request.on('error', reject); request.end(data ?? undefined);
  });
}
/** Hands one file to "Add pictures", as the Library page does. */
const give = (query, bytes, headers = {}, to) => ask('/api/pictures?' + new URLSearchParams(query), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...headers }, body: bytes, to });
const again = () => ask('/api/rescan', { method: 'POST', body: {} });
const kept = () => JSON.parse(readFileSync(path.join(library(), 'details.json'), 'utf8'));

before(async () => {
  root = mkdtempSync(path.join(tmpdir(), 'skilled-server-'));
  for (let i = 1; i <= 6; i++) put(`Figure/Standing/f${i}.png`, flat(40, 60, [i * 30, 80, 80]));
  for (let i = 1; i <= 3; i++) put(`Figure/Seated/s${i}.png`, flat(60, 40, [80, i * 60, 80]));
  for (let i = 1; i <= 4; i++) put(`Hands/h${i}.png`, flat(30, 30, [80, 80, i * 50]));
  app = createApp({ libraryDir: library(), dataDir: path.join(root, 'data') });
  port = await app.listen(0);
  base = `http://127.0.0.1:${port}`;
});
after(async () => { await app.close(); rmSync(root, { recursive: true, force: true }); });

test('it says it is running and what it sees', async () => {
  const health = await ask('/api/health');
  assert.equal(health.status, 200); assert.equal(health.json.status, 'ok'); assert.equal(health.json.version, VERSION); assert.equal(health.json.pictures, 13);
  const lib = (await ask('/api/library')).json;
  assert.equal(lib.total, 13); assert.deepEqual(lib.sets.map(s => [s.id, s.count]), [['Figure', 9], ['Hands', 4]]);
  assert.deepEqual(lib.sets[0].tags, [{ name: 'Seated', count: 3 }, { name: 'Standing', count: 6 }]);
  assert.equal(lib.canEdit, true, 'the computer itself may edit'); assert.equal(lib.folder, library());
  assert.deepEqual(lib.rights, { own: 0, licensed: 0, open: 0, unknown: 13 });
  assert.ok(existsSync(path.join(root, 'data', 'library-cache.json')), 'sizes are remembered for the next start');
});

test('pictures are listed by set and tag, a page at a time', async () => {
  const all = (await ask('/api/pictures?limit=5')).json;
  assert.equal(all.total, 13); assert.equal(all.pictures.length, 5);
  const next = (await ask('/api/pictures?limit=5&offset=10')).json; assert.equal(next.pictures.length, 3);
  const seated = (await ask('/api/pictures?set=Figure&tag=Seated')).json;
  assert.equal(seated.total, 3); assert.ok(seated.pictures.every(p => p.set === 'Figure' && p.tags.includes('Seated') && p.width === 60 && p.height === 40));
  assert.equal((await ask('/api/pictures?set=Nothing')).json.total, 0);
  const one = seated.pictures[0], again = await ask('/api/pictures/' + one.id);
  assert.deepEqual(again.json, one);
  assert.equal((await ask('/api/pictures/pDoesNotExist1')).status, 404);
});

test('a picture file is served as itself, and not sent twice to a browser that has it', async () => {
  const one = (await ask('/api/pictures?set=Hands&limit=1')).json.pictures[0], file = await ask('/pictures/' + one.id);
  assert.equal(file.status, 200); assert.equal(file.headers['content-type'], 'image/png'); assert.equal(file.headers['x-content-type-options'], 'nosniff');
  assert.deepEqual(file.bytes, readFileSync(path.join(library(), 'Hands', 'h1.png')));
  const second = await ask('/pictures/' + one.id, { headers: { 'If-None-Match': file.headers.etag } });
  assert.equal(second.status, 304); assert.equal(second.bytes.length, 0);
  assert.equal((await ask('/pictures/' + one.id, { method: 'HEAD' })).bytes.length, 0);
  assert.equal((await ask('/pictures/pDoesNotExist1')).status, 404);
  assert.equal((await ask('/pictures/' + one.id, { method: 'DELETE' })).status, 405);
});

test('only the app’s own files can be fetched: no way out of its folder, no other kinds of file', async () => {
  const page = await ask('/');
  assert.equal(page.status, 200); assert.match(page.headers['content-type'], /text\/html/);
  assert.match(page.headers['content-security-policy'], /default-src 'self'/); assert.match(page.headers['content-security-policy'], /script-src 'self'/);
  assert.equal((await ask('/app.js')).status, 200); assert.equal((await ask('/styles/app.css')).status, 200); assert.equal((await ask('/core/session-core.js')).status, 200);
  for (const route of ['/../package.json', '/%2e%2e/package.json', '/styles/%2e%2e/%2e%2e/package.json', '/..%2fserver/server.mjs', '/package.json', '/index.html.bak', '/core/', '/%E0%A4%A']) {
    const answer = await ask(route);
    assert.ok([400, 404].includes(answer.status), `${route} → ${answer.status}`);
    assert.ok(!answer.bytes.includes('skilled-drawing"'), `${route} must not leak a file`);
  }
});

test('it answers only under its own names', async () => {
  assert.equal((await ask('/api/health', { headers: { Host: 'evil.example' } })).status, 403);
  assert.equal((await ask('/', { headers: { Host: 'evil.example:' + port } })).status, 403);
  assert.equal((await ask('/api/health', { headers: { Host: 'localhost:' + port } })).status, 200);
});

test('a session: as many pictures as asked, from the sets chosen, fresh ones first', async () => {
  const hands = await ask('/api/session', { method: 'POST', body: { sets: ['Hands'], count: 3, seed: 'x' } });
  assert.equal(hands.status, 200); assert.equal(hands.json.pictures.length, 3); assert.equal(hands.json.available, 4); assert.ok(hands.json.pictures.every(p => p.set === 'Hands'));
  assert.deepEqual((await ask('/api/session', { method: 'POST', body: { sets: ['Hands'], count: 3, seed: 'x' } })).json.pictures, hands.json.pictures, 'the same seed draws the same session');
  const drawn = hands.json.pictures.map(p => p.id), rest = await ask('/api/session', { method: 'POST', body: { sets: ['Hands'], count: 3, seed: 'y', avoid: drawn } });
  assert.equal(rest.json.repeated, 2); assert.ok(!drawn.includes(rest.json.pictures[0].id), 'the one not yet drawn comes first');
  const mixed = (await ask('/api/session', { method: 'POST', body: { count: 8, seed: 'z' } })).json.pictures;
  assert.equal(mixed.filter(p => p.set === 'Hands').length, 4, 'two sets take turns');
  const tagged = (await ask('/api/session', { method: 'POST', body: { sets: ['Figure'], tags: ['Seated'], count: 10 } })).json;
  assert.equal(tagged.pictures.length, 3); assert.ok(tagged.pictures.every(p => p.tags.includes('Seated')));
  assert.equal((await ask('/api/session', { method: 'POST', body: { sets: ['Nothing'] } })).status, 404);
  assert.equal((await ask('/api/session', { method: 'POST', body: { count: 999 } })).json.pictures.length, 13);
});

test('changing things is for the app’s own pages: JSON only, and not from another site', async () => {
  assert.equal((await ask('/api/session', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status, 415, 'a plain form from another page cannot reach it');
  assert.equal((await ask('/api/session', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: {} })).status, 403);
  assert.equal((await ask('/api/session', { method: 'POST', headers: { 'Sec-Fetch-Site': 'cross-site' }, body: {} })).status, 403);
  assert.equal((await ask('/api/session', { method: 'POST', headers: { Origin: base }, body: { count: 1 } })).status, 200);
  assert.equal((await ask('/api/session', { method: 'POST', body: '{ not json' })).status, 400);
  assert.equal((await ask('/api/session', { method: 'POST', body: JSON.stringify({ avoid: 'x'.repeat(300000) }) })).status, 413);
  assert.equal((await ask('/api/nothing-here')).status, 404);
  assert.equal((await ask('/api/library', { method: 'POST', body: {} })).status, 405);
});

test('details are written beside the pictures and read back; a folder speaks for all inside it', async () => {
  const one = (await ask('/api/pictures?set=Hands&limit=1')).json.pictures[0];
  const saved = await ask('/api/details', { method: 'PUT', body: { target: 'picture', id: one.id, values: { source: 'https://example.org/hands', credit: 'A. Photographer', rights: 'licensed', licence: 'Written permission' } } });
  assert.equal(saved.status, 200); assert.equal(saved.json.picture.rights, 'licensed'); assert.equal(saved.json.picture.credit, 'A. Photographer');
  assert.equal((await ask('/api/pictures/' + one.id)).json.source, 'https://example.org/hands');
  const stored = JSON.parse(readFileSync(path.join(library(), 'details.json'), 'utf8'));
  assert.deepEqual(stored.pictures['Hands/h1.png'], { source: 'https://example.org/hands', credit: 'A. Photographer', licence: 'Written permission', rights: 'licensed' });

  assert.equal((await ask('/api/details', { method: 'PUT', body: { target: 'folder', folder: 'Figure/Seated', values: { rights: 'own', credit: 'Me' } } })).status, 200);
  const lib = (await ask('/api/library')).json;
  assert.deepEqual(lib.rights, { own: 3, licensed: 1, open: 0, unknown: 9 });
  assert.equal(lib.sets.find(s => s.id === 'Figure').publishable, 3);
  assert.deepEqual(lib.folderDetails['Figure/Seated'], { credit: 'Me', rights: 'own' });
  // A folder's own note is the starting point of that form; the app's entry is laid over it.
  put('Hands/_folder.json', JSON.stringify({ licence: 'CC0', rights: 'open' }));
  await ask('/api/rescan', { method: 'POST', body: {} });
  assert.deepEqual((await ask('/api/library')).json.folderDetails.Hands, { licence: 'CC0', rights: 'open' });
  assert.equal((await ask('/api/pictures?set=Hands')).json.pictures.filter(p => p.rights === 'open').length, 3, 'three of the four hands had nothing of their own');

  assert.equal((await ask('/api/details', { method: 'PUT', body: { target: 'picture', id: 'pDoesNotExist1', values: {} } })).status, 404);
  assert.equal((await ask('/api/details', { method: 'PUT', body: { target: 'folder', folder: '../outside', values: { rights: 'own' } } })).status, 404, 'only folders that hold pictures of the library');
  assert.equal((await ask('/api/details', { method: 'PUT', body: { target: 'everything', values: {} } })).status, 400);
  assert.ok(!existsSync(path.join(root, 'outside')));
});

test('new pictures appear after looking again, and what was written about the others stays', async () => {
  put('Objects/Jugs/jug.png', flat(50, 70, [120, 90, 60]));
  const again = await ask('/api/rescan', { method: 'POST', body: {} });
  assert.equal(again.status, 200); assert.equal(again.json.total, 14);
  const lib = (await ask('/api/library')).json;
  assert.deepEqual(lib.sets.map(s => s.id), ['Figure', 'Hands', 'Objects']);
  assert.equal(lib.rights.licensed, 1, 'details survive a rescan');
  assert.equal(app.library.pictures.length, 14);
  assert.ok(!app.library.pictures.some(p => p.file.endsWith('.json')), 'notes are never listed as pictures');
});

/* ------------------------------------------------------------------ adding pictures */

test('adding pictures: a copy goes into the library, shows after looking again, and carries what was said about it', async () => {
  const before = (await ask('/api/library')).json;
  assert.equal(before.addLimit, 40 * 1024 * 1024);
  assert.deepEqual(before.folders, ['Figure', 'Figure/Seated', 'Figure/Standing', 'Hands', 'Objects', 'Objects/Jugs'], 'the places a picture can be added to');
  const pin = flat(33, 44, [10, 20, 30]), file = 'Studies/From Pinterest/a pin.png';
  const added = await give({ folder: 'Studies/From Pinterest', name: 'a pin.png', source: 'Pinterest', rights: 'unknown' }, pin);
  assert.equal(added.status, 200);
  assert.deepEqual(added.json, { status: 'added', file, id: pictureId(file), folder: 'Studies/From Pinterest', width: 33, height: 44 });
  assert.deepEqual(readFileSync(path.join(library(), 'Studies', 'From Pinterest', 'a pin.png')), pin, 'byte for byte the file that was given');

  // The same picture under the name a browser gives a second download, before the library was read again: left alone.
  assert.deepEqual((await give({ folder: 'studies/from pinterest', name: 'a pin (1).png' }, pin)).json, { status: 'same', file, id: pictureId(file), folder: 'Studies/From Pinterest' });
  // Another picture that happens to have the same name gets a name of its own.
  assert.equal((await give({ folder: 'Studies/From Pinterest', name: 'a pin.png' }, flat(33, 44, [200, 20, 30]))).json.file, 'Studies/From Pinterest/a pin (2).png');
  assert.deepEqual(readFileSync(path.join(library(), 'Studies', 'From Pinterest', 'a pin.png')), pin, 'the first is as it was');

  assert.equal((await again()).json.total, before.total + 2);
  const seen = (await ask('/api/pictures/' + added.json.id)).json;
  assert.deepEqual([seen.file, seen.set, seen.tags, seen.source, seen.rights, seen.width, seen.height], [file, 'Studies', ['From Pinterest'], 'Pinterest', 'unknown', 33, 44]);
  assert.equal((await ask('/pictures/' + added.json.id)).headers['content-type'], 'image/png');
  assert.equal((await give({ folder: 'Studies/From Pinterest', name: 'once more.png' }, pin)).json.status, 'same', 'still recognised once the library has been read again');
  assert.deepEqual(kept().pictures[file], { source: 'Pinterest' });
  assert.equal(kept().pictures['Studies/From Pinterest/a pin (2).png'], undefined, 'nothing was said about that one, so nothing is written');
  assert.deepEqual(readdirSync(path.join(library(), 'Studies', 'From Pinterest')).sort(), ['a pin (2).png', 'a pin.png']);
});

test('a picture added to a folder that is settled takes the folder’s word, unless it is said to be unsettled', async () => {
  // "Hands" says for itself that its pictures are openly licensed (its own note, from an earlier test).
  const quiet = (await give({ folder: 'Hands', name: 'like the rest.png', rights: 'open' }, flat(31, 31, [1, 2, 3]))).json;
  const found = (await give({ folder: 'Hands', name: 'found.png', rights: 'unknown', source: 'Pinterest' }, flat(31, 31, [3, 2, 1]))).json;
  const own = (await give({ folder: 'Hands', name: 'photo.png', rights: 'own' }, flat(31, 31, [9, 9, 9]))).json;
  await again();
  const rights = async id => (await ask('/api/pictures/' + id)).json.rights;
  assert.deepEqual([await rights(quiet.id), await rights(found.id), await rights(own.id)], ['open', 'unknown', 'own']);
  assert.equal(kept().pictures['Hands/like the rest.png'], undefined, 'what the folder already says is not written a second time');
  assert.deepEqual(kept().pictures['Hands/found.png'], { source: 'Pinterest', rights: 'unknown' });
  assert.deepEqual(kept().pictures['Hands/photo.png'], { rights: 'own' });
  // The same through a picture's own form: "not settled" can be said for one picture of a settled folder.
  const form = await ask('/api/details', { method: 'PUT', body: { target: 'picture', id: quiet.id, values: { rights: 'unknown' } } });
  assert.equal(form.json.picture.rights, 'unknown'); assert.equal(await rights(quiet.id), 'unknown');
});

test('what is not a picture is not taken, and a place that cannot be used is said in words; nothing is written', async () => {
  const everything = () => readdirSync(library(), { recursive: true }).length, before = everything();
  const words = await give({ folder: 'Hands', name: 'notes.txt' }, Buffer.from('only words, long enough to be looked at'));
  assert.equal(words.status, 200); assert.deepEqual(words.json, { status: 'refused', why: 'not a picture this app can read (JPEG, PNG, WebP and GIF are)' });
  for (const folder of ['', '../outside', '_later', 'a/b/c/d/e', 'what?']) {
    const answer = await give({ folder, name: 'x.png' }, flat(5, 5, [1, 1, 1]));
    assert.equal(answer.status, 200, folder); assert.equal(answer.json.status, 'unusable', folder); assert.ok(answer.json.why.length > 10, folder);
  }
  assert.equal(everything(), before); assert.ok(!existsSync(path.join(root, 'outside')));
});

test('adding is for the app’s own pages: the file as it is, and of a sensible size', async () => {
  const tiny = flat(5, 5, [1, 1, 1]), query = { folder: 'Hands', name: 'no.png' };
  assert.equal((await give(query, tiny, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await give(query, tiny, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  for (const type of ['multipart/form-data; boundary=x', 'text/plain', 'application/x-www-form-urlencoded', 'application/json']) {
    assert.equal((await give(query, tiny, { 'Content-Type': type })).status, 415, `a form on another site can send ${type}, so it is not taken`);
  }
  assert.equal((await ask('/api/pictures?folder=Hands&name=no.png', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: tiny })).status, 405);
  assert.ok(!existsSync(path.join(library(), 'Hands', 'no.png')));

  // A second app with a small limit: a file that says it is larger is refused before it is read.
  const small = createApp({ libraryDir: path.join(root, 'small'), dataDir: path.join(root, 'small-data'), addLimit: 2000 }), to = { port: await small.listen(0) };
  try {
    const big = await give({ folder: 'Any', name: 'big.png' }, Buffer.concat([tiny, Buffer.alloc(5000)]), {}, to);
    assert.equal(big.status, 413); assert.match(big.json.error, /larger than/);
    assert.equal((await give({ folder: 'Any', name: 'fits.png' }, tiny, {}, to)).json.status, 'added');
    assert.deepEqual(readdirSync(path.join(root, 'small', 'Any')), ['fits.png']);
  } finally { await small.close(); }
});

test('another device on the Wi-Fi can look and draw, and cannot add or change anything', async t => {
  const address = localAddresses()[0];
  if (!address) return t.skip('this machine has no network address besides its own');
  const wifi = createApp({ libraryDir: library(), dataDir: path.join(root, 'wifi-data'), hosts: [address] }), to = { host: address, port: await wifi.listen(0, '0.0.0.0') };
  try {
    const lib = await ask('/api/library', { to });
    assert.equal(lib.status, 200); assert.ok(lib.json.total > 0);
    assert.equal(lib.json.canEdit, false); assert.equal(lib.json.folder, undefined, 'where the library is on the computer is not told'); assert.equal(lib.json.addLimit, undefined);
    const one = (await ask('/api/pictures?limit=1', { to })).json.pictures[0];
    assert.equal(one.file, undefined);
    assert.equal((await ask('/pictures/' + one.id, { to })).status, 200);
    assert.equal((await ask('/api/session', { method: 'POST', body: { count: 2 }, to })).status, 200);

    const refused = await give({ folder: 'Hands', name: 'from a phone.png' }, flat(5, 5, [1, 1, 1]), {}, to);
    assert.equal(refused.status, 403); assert.match(refused.json.error, /on the computer that holds the library/);
    assert.ok(!existsSync(path.join(library(), 'Hands', 'from a phone.png')));
    assert.equal((await ask('/api/details', { method: 'PUT', body: { target: 'picture', id: one.id, values: { credit: 'x' } }, to })).status, 403);
    assert.equal((await ask('/api/rescan', { method: 'POST', body: {}, to })).status, 403);
    assert.equal((await ask('/api/open-folder', { method: 'POST', body: {}, to })).status, 403, 'nor open folders on the computer');
    assert.equal(lib.json.notices, undefined);
    // The computer itself, asking the same app, still may.
    assert.equal((await ask('/api/library', { to: { port: to.port } })).json.canEdit, true);
  } finally { await wifi.close(); }
});

test('the library folder can be opened on this computer, and sentences about the library are told to it alone', async () => {
  const opened = [], notices = ['3 pictures are in the old folder.'];
  const own = createApp({ libraryDir: library(), dataDir: path.join(root, 'open-data'), notices, openFolder: async dir => { opened.push(dir); return true; } });
  const to = { port: await own.listen(0) };
  try {
    assert.deepEqual((await ask('/api/library', { to })).json.notices, notices);
    const answer = await ask('/api/open-folder', { method: 'POST', body: {}, to });
    assert.equal(answer.status, 200); assert.equal(answer.json.opened, true);
    assert.deepEqual(opened, [library()]);
    assert.equal((await ask('/api/open-folder', { method: 'POST', body: {}, headers: { Origin: 'https://elsewhere.example' }, to })).status, 403, 'not from another site');
    assert.equal((await ask('/api/open-folder', { to })).status, 404, 'a plain visit opens nothing');
    assert.equal(opened.length, 1);
  } finally { await own.close(); }
});
