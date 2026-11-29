// The server, started for real on a spare port with a small library made for the test (never the real one).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp, VERSION } from '../server/server.mjs';
import { picture } from '../tools/png.mjs';

let root, app, base, port;
const library = () => path.join(root, 'library');
const put = (relative, bytes) => { const file = path.join(library(), ...relative.split('/')); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, bytes); };
const flat = (w, h, colour) => picture(w, h, () => colour);

/** A request with full control over its headers (fetch will not let a test set Host or Origin). */
function ask(route, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const request = http.request({ host: '127.0.0.1', port, path: route, method, headers: { ...(data !== null && !headers['Content-Type'] ? { 'Content-Type': 'application/json' } : {}), ...headers } }, response => {
      const parts = []; response.on('data', part => parts.push(part));
      response.on('end', () => { const bytes = Buffer.concat(parts); let json = null; try { json = JSON.parse(bytes.toString('utf8')); } catch { /* not JSON */ } resolve({ status: response.statusCode, headers: response.headers, bytes, json }); });
    });
    request.on('error', reject); if (data !== null) request.write(data); request.end();
  });
}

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
