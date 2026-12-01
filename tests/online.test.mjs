// Pictures from the internet, tried against a stand-in for Unsplash and Openverse (no real request is made): what is
// asked, what is shown and credited, that pictures seen before stay away, that searches are few, and that the
// Unsplash key is checked, kept on this computer and never handed to a page.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createOnline, fromUnsplash, fromOpenverse, shown, isOnlineId, about, ONLINE_SETS, OnlineTrouble } from '../server/online.mjs';
import { createApp, localAddresses } from '../server/server.mjs';
import { picture } from '../tools/png.mjs';

const work = mkdtempSync(path.join(tmpdir(), 'skilled-online-'));
after(() => rmSync(work, { recursive: true, force: true }));
const GOOD_KEY = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0u1v';
const png = picture(40, 60, () => [120, 90, 60]);

/** A stand-in internet. `trouble` makes a place fail: 'down' (no connection), or an HTTP status. */
function internet({ trouble = {} } = {}) {
  const calls = [];
  let n = 0;
  const fetch = async (address, options = {}) => {
    const url = new URL(address), headers = options.headers || {};
    calls.push({ url, headers });
    const fault = trouble[url.host];
    if (fault === 'down') throw new TypeError('fetch failed');
    if (fault) return new Response('{}', { status: fault });
    if (url.host === 'api.openverse.org') {
      const results = Array.from({ length: 20 }, () => {
        const id = `ov-${String(++n).padStart(5, '0')}-x`;
        return { id, title: `${url.searchParams.get('q')} ${n}`, creator: `Maker ${n % 11}`, creator_url: 'https://www.flickr.com/people/maker', url: `https://img.example/${id}.png`,
          width: n % 7 ? 400 : null, height: 600, license: 'by', license_version: '2.0', license_url: 'https://creativecommons.org/licenses/by/2.0/', foreign_landing_url: 'https://www.flickr.com/photos/maker/' + n };
      });
      return Response.json({ result_count: 240, page_count: 12, results });
    }
    if (url.host === 'img.example') return url.pathname.endsWith('.png') ? new Response(png, { headers: { 'content-type': 'image/png', 'content-length': String(png.length) } }) : new Response('<html>', { headers: { 'content-type': 'text/html' } });
    if (url.host === 'api.unsplash.com') {
      if (headers.Authorization !== `Client-ID ${GOOD_KEY}`) return new Response('{"errors":["OAuth error: The access token is invalid"]}', { status: 401 });
      const results = Array.from({ length: Number(url.searchParams.get('per_page')) || 30 }, () => {
        const id = `us${String(++n).padStart(6, '0')}`;
        return { id, width: 3000, height: 4000, alt_description: 'a person dancing', urls: { raw: `https://images.unsplash.com/photo-${id}?ixid=M3x1&ixlib=rb-4.0.3` },
          links: { html: `https://unsplash.com/photos/${id}`, download_location: `https://api.unsplash.com/photos/${id}/download` }, user: { name: `Photographer ${n % 13}`, links: { html: 'https://unsplash.com/@ana' } } };
      });
      return Response.json({ total: 5000, total_pages: 167, results });
    }
    return new Response('not here', { status: 404 });
  };
  return { fetch, calls, searches: () => calls.filter(c => c.url.pathname.includes('/images/') && c.url.host === 'api.openverse.org' || c.url.host === 'api.unsplash.com') };
}

test('an Unsplash photograph is shown from Unsplash, resized with its own options, and credits its photographer with links back', () => {
  const p = fromUnsplash({ id: 'abc123', width: 3000, height: 2000, alt_description: 'two hands', urls: { raw: 'https://images.unsplash.com/photo-1?ixid=M3x1' },
    links: { html: 'https://unsplash.com/photos/abc123' }, user: { name: 'Ana', links: { html: 'https://unsplash.com/@ana' } } }, 'Hands');
  assert.equal(p.id, 'unsplash-abc123'); assert.ok(isOnlineId(p.id));
  assert.equal(p.src, 'https://images.unsplash.com/photo-1?ixid=M3x1&w=2000&fit=max&q=80&fm=jpg', 'the ixid stays, as Unsplash asks');
  assert.equal(p.thumb, 'https://images.unsplash.com/photo-1?ixid=M3x1&w=160&fit=max&q=60&fm=jpg', 'a tiny copy to judge it by, from Unsplash too');
  assert.equal(p.credit, 'Ana'); assert.equal(p.creditUrl, 'https://unsplash.com/@ana?utm_source=skilled_drawing&utm_medium=referral');
  assert.match(p.providerUrl, /^https:\/\/unsplash\.com\/\?utm_source=skilled_drawing&utm_medium=referral$/);
  assert.equal(p.set, 'Hands'); assert.equal(p.name, 'two hands');
  assert.equal(fromUnsplash({ id: 'x', urls: { raw: 'https://images.unsplash.com/x' } }, 'Hands'), null, 'no size, not shown');
});

test('an Openverse picture comes through this app, names its work, maker and licence, and hides where it is fetched from', () => {
  const p = fromOpenverse({ id: '1f2e-33', title: 'Dancer', creator: 'Bo', creator_url: 'https://www.flickr.com/people/bo', url: 'https://live.staticflickr.com/1/2.jpg',
    width: 800, height: 600, license: 'by-sa', license_version: '2.0', license_url: 'https://creativecommons.org/licenses/by-sa/2.0/', foreign_landing_url: 'https://www.flickr.com/photos/bo/2' }, 'Action');
  assert.equal(p.src, '/online/openverse-1f2e-33'); assert.equal(p.licence, 'CC BY-SA 2.0'); assert.equal(p.credit, 'Bo');
  assert.equal(p.thumb, p.src, 'judged from the picture itself, which the browser then already has');
  assert.equal(shown(p).origin, undefined, 'the browser is not told where this server fetches it');
  assert.equal(fromOpenverse({ ...p, id: 'zz', url: 'javascript:alert(1)', width: 1, height: 1 }, 'Action'), null);
  assert.equal(fromOpenverse({ id: 'pd-1', url: 'https://x.example/a.jpg', width: 5, height: 5, license: 'pdm' }, 'Objects').licence, 'PDM');
});

test('an Openverse picture must say it shows the category’s subject: no wristwatch for Hands, no bee for a Portrait', () => {
  const tags = (...names) => names.map(name => ({ name }));
  assert.equal(about({ title: 'Watch on black', tags: tags('watch', 'hands', 'blackbackground') }, 'Hands'), false, 'a watch has hands too');
  assert.equal(about({ title: 'Open palm', tags: tags('hand', 'studio') }, 'Hands'), true);
  assert.equal(about({ title: 'Bumblebee portrait', tags: tags('bee', 'macro') }, 'Portrait'), false);
  assert.equal(about({ title: 'Old fisherman', tags: tags('portrait', 'man', 'beard') }, 'Portrait'), true);
  assert.equal(about({ title: 'IMG_2041', tags: [] }, 'Portrait'), false, 'saying nothing is not enough');
  assert.equal(about({ title: 'Lemons', tags: tags('stilllife', 'fruit', 'woman') }, 'Objects'), false, 'objects are things, not people');
  assert.equal(about({ title: 'Anything at all' }, 'Landscape'), true, 'a landscape is not checked this way');
});

test('without a key Openverse is searched: photograph sites only, licences that allow changes, nothing mature, and nothing about the owner', async () => {
  const net = internet(), online = createOnline({ settingsFile: path.join(work, 'a', 'settings.json'), fetch: net.fetch });
  const answer = await online.choose({ sets: ['Hands'], count: 5, seed: 's1' });
  assert.equal(answer.provider, 'Openverse'); assert.equal(answer.pictures.length, 5);
  const asked = net.calls[0];
  assert.equal(asked.url.host, 'api.openverse.org');
  assert.equal(asked.url.searchParams.get('source'), 'flickr,stocksnap,wordpress,nappy', 'no museums or archives');
  assert.equal(asked.url.searchParams.get('license_type'), 'commercial,modification');
  assert.equal(asked.url.searchParams.get('mature'), 'false');
  assert.equal(asked.url.searchParams.get('aspect_ratio'), null, 'hands come in any shape');
  assert.ok(ONLINE_SETS.find(s => s.id === 'Hands').words.includes(asked.url.searchParams.get('q')));
  assert.equal(asked.headers['User-Agent'], 'drawing-practice-app/0.4', 'the request says what kind of program asks, and no name');
  assert.ok(answer.pictures.every(p => p.set === 'Hands' && p.width > 0 && p.src.startsWith('/online/openverse-') && !('origin' in p)));
});

test('the chosen categories take turns, pictures seen before stay away, and what a search brought waits for the next session', async () => {
  const net = internet(), online = createOnline({ settingsFile: path.join(work, 'b', 'settings.json'), fetch: net.fetch });
  const first = await online.choose({ sets: ['Hands', 'Animals'], count: 6, seed: 's2' });
  assert.deepEqual(first.pictures.map(p => p.set).sort(), ['Animals', 'Animals', 'Animals', 'Hands', 'Hands', 'Hands']);
  const searched = net.searches().length;
  assert.equal(searched, 2, 'one search for each category');
  const second = await online.choose({ sets: ['Hands', 'Animals'], count: 6, seed: 's3', seen: first.pictures.map(p => p.id) });
  assert.equal(net.searches().length, searched, 'pictures left over from the first searches are used before asking again');
  assert.ok(!second.pictures.some(p => first.pictures.some(q => q.id === p.id)), 'nothing drawn before comes back');
  assert.deepEqual(online.picture(second.pictures[0].id), second.pictures[0], 'a picture met this run can be looked up (the study page does)');
  assert.equal(online.picture('openverse-never-seen'), null);
});

test('Random mixes every category, with few searches a session', async () => {
  const net = internet(), online = createOnline({ settingsFile: path.join(work, 'c', 'settings.json'), fetch: net.fetch });
  const answer = await online.choose({ sets: [], count: 12, seed: 's4' });
  assert.ok(net.searches().length <= 4, `at most 4 searches of Openverse a session (${net.searches().length})`);
  assert.ok(new Set(answer.pictures.map(p => p.set)).size >= 3, 'several categories');
  assert.ok(answer.pictures.length >= 4);
  await assert.rejects(online.choose({ sets: ['Nonsense'] }), error => error instanceof OnlineTrouble && error.status === 400);
});

test('the Unsplash key is checked with Unsplash, kept on this computer, never told whole, and can be taken away', async () => {
  const net = internet(), file = path.join(work, 'd', 'settings.json'), online = createOnline({ settingsFile: file, fetch: net.fetch });
  await assert.rejects(online.setUnsplashKey('not a key'), error => error.status === 400 && /Access Key/.test(error.message));
  await assert.rejects(online.setUnsplashKey('B'.repeat(43)), error => error.status === 401 && /did not accept/.test(error.message));
  assert.ok(!existsSync(file), 'a key Unsplash refuses is not kept');
  const status = await online.setUnsplashKey(GOOD_KEY);
  assert.deepEqual(status.unsplash, { ready: true, from: 'settings', ending: GOOD_KEY.slice(-4) });
  assert.equal(status.provider, 'Unsplash');
  assert.ok(!JSON.stringify(status).includes(GOOD_KEY), 'the whole key is never in an answer');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).unsplashKey, GOOD_KEY);

  const answer = await online.choose({ sets: ['Action'], count: 3, seed: 's5' });
  assert.equal(answer.provider, 'Unsplash');
  const asked = net.calls.at(-1);
  assert.equal(asked.url.host, 'api.unsplash.com'); assert.equal(asked.headers.Authorization, `Client-ID ${GOOD_KEY}`);
  assert.equal(asked.url.searchParams.get('content_filter'), 'high'); assert.equal(asked.url.searchParams.get('per_page'), '30');
  assert.ok(answer.pictures.every(p => p.src.startsWith('https://images.unsplash.com/') && p.provider === 'Unsplash'));
  assert.equal(asked.url.searchParams.get('orientation'), null, 'action is asked in any shape');
  await online.choose({ sets: ['Portrait'], count: 2, seed: 's5b' });
  assert.equal(net.calls.at(-1).url.searchParams.get('orientation'), 'portrait', 'people standing or sitting are asked upright');

  const again = createOnline({ settingsFile: file, fetch: net.fetch });
  assert.equal((await again.status()).provider, 'Unsplash', 'the key is found again after a restart');
  assert.equal((await again.setUnsplashKey('')).provider, 'Openverse');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).unsplashKey, undefined);
});

test('when Unsplash says no (too often, or the key) the session carries on with Openverse; no internet is said in words', async () => {
  const file = path.join(work, 'e', 'settings.json');
  mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify({ unsplashKey: GOOD_KEY }));
  const busy = createOnline({ settingsFile: file, fetch: internet({ trouble: { 'api.unsplash.com': 403 } }).fetch });
  const answer = await busy.choose({ sets: ['Portrait'], count: 3, seed: 's6' });
  assert.equal(answer.provider, 'Openverse'); assert.match(answer.note, /asked too often.*Openverse meanwhile/);
  const down = createOnline({ settingsFile: path.join(work, 'f', 'settings.json'), fetch: internet({ trouble: { 'api.openverse.org': 'down' } }).fetch });
  await assert.rejects(down.choose({ sets: ['Hands'], count: 2 }), error => /could not be reached.*internet/.test(error.message));
  const limited = createOnline({ settingsFile: path.join(work, 'g', 'settings.json'), fetch: internet({ trouble: { 'api.openverse.org': 429 } }).fetch });
  await assert.rejects(limited.choose({ sets: ['Hands'], count: 2 }), error => error.status === 429);
});

/* ------------------------------------------------------------------ through the app's own server */

function ask(port, route, { method = 'GET', body, headers = {}, host = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const request = http.request({ host, port, path: route, method, headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...headers } }, response => {
      const parts = []; response.on('data', p => parts.push(p));
      response.on('end', () => { const bytes = Buffer.concat(parts); let json = null; try { json = JSON.parse(bytes.toString('utf8')); } catch { /* not JSON */ } resolve({ status: response.statusCode, headers: response.headers, bytes, json }); });
    });
    request.on('error', reject); request.end(data ?? undefined);
  });
}

test('through the app: sessions from the internet, a picture passed through, the key kept from other devices and sites', async t => {
  const lib = path.join(work, 'app', 'library'); mkdirSync(lib, { recursive: true });
  const net = internet(), settingsFile = path.join(work, 'app', 'settings.json');
  const app = createApp({ libraryDir: lib, dataDir: path.join(work, 'app', 'data'), settingsFile, fetch: net.fetch }), port = await app.listen(0);
  try {
    const status = await ask(port, '/api/online');
    assert.equal(status.json.provider, 'Openverse'); assert.equal(status.json.sets.length, 7); assert.equal(status.json.canEdit, true);
    assert.deepEqual(status.json.sets.filter(s => !s.clean).map(s => s.id), ['Landscape'], 'every category but Landscape is judged for cleanness');
    const session = await ask(port, '/api/online/session', { method: 'POST', body: { sets: ['Hands'], count: 3, seed: 'x', seen: ['openverse-zzzz', 'p-not-online', 7] } });
    assert.equal(session.status, 200); assert.equal(session.json.pictures.length, 3);
    const one = session.json.pictures[0];
    assert.equal((await ask(port, '/api/pictures/' + one.id)).json.name, one.name, 'the study page can ask for it');
    const file = await ask(port, one.src);
    assert.equal(file.status, 200); assert.equal(file.headers['content-type'], 'image/png'); assert.ok(file.bytes.equals(png), 'passed through as it is');
    assert.equal((await ask(port, '/online/openverse-not-met-yet')).status, 404, 'only pictures this app was given are passed through');
    assert.equal((await ask(port, '/api/pictures/unsplash-unknown1')).status, 404);
    const page = await ask(port, '/');
    assert.match(page.headers['content-security-policy'], /img-src 'self' blob: data: https:\/\/images\.unsplash\.com;/);

    assert.equal((await ask(port, '/api/online/key', { method: 'PUT', body: { key: GOOD_KEY }, headers: { Origin: 'https://elsewhere.example' } })).status, 403, 'not from another site');
    const saved = await ask(port, '/api/online/key', { method: 'PUT', body: { key: GOOD_KEY } });
    assert.equal(saved.status, 200); assert.equal(saved.json.provider, 'Unsplash'); assert.ok(!saved.bytes.toString().includes(GOOD_KEY));
    const refused = await ask(port, '/api/online/key', { method: 'PUT', body: { key: 'C'.repeat(43) } });
    assert.equal(refused.status, 401); assert.match(refused.json.error, /did not accept/);
    assert.equal(JSON.parse(readFileSync(settingsFile, 'utf8')).unsplashKey, GOOD_KEY, 'a refused key does not replace the one kept');

    const address = localAddresses()[0];
    if (!address) { t.diagnostic('no network address besides its own: the other-device part was not tried'); return; }
    const wifi = createApp({ libraryDir: lib, dataDir: path.join(work, 'app', 'wifi-data'), settingsFile, fetch: net.fetch, hosts: [address] }), wport = await wifi.listen(0, '0.0.0.0');
    try {
      assert.equal((await ask(wport, '/api/online/key', { method: 'PUT', body: { key: '' }, host: address })).status, 403, 'another device cannot change the key');
      const remote = await ask(wport, '/api/online', { host: address });
      assert.equal(remote.json.canEdit, false);
      assert.equal((await ask(wport, '/api/online/session', { method: 'POST', body: { sets: ['Animals'], count: 2 }, host: address })).status, 200, 'but can draw from the internet');
    } finally { await wifi.close(); }
  } finally { await app.close(); }
});

test('a session takes at most a few pictures from any one photographer', async () => {
  let n = 0;
  const oneShoot = async address => {
    const url = new URL(address);
    return Response.json({ page_count: 12, results: Array.from({ length: 20 }, () => ({ id: `shoot-${++n}-x`, title: 'portrait of a model', creator: n % 20 < 16 ? 'Same Photographer' : `Other ${n}`,
      url: `https://img.example/${n}.png`, width: 400, height: 600, license: 'by', license_version: '2.0' })) });
  };
  const online = createOnline({ settingsFile: path.join(work, 'h', 'settings.json'), fetch: oneShoot });
  const answer = await online.choose({ sets: ['Portrait'], count: 10, seed: 's7' });
  assert.ok(answer.pictures.filter(p => p.credit === 'Same Photographer').length <= 3, answer.pictures.map(p => p.credit).join(', '));
});
