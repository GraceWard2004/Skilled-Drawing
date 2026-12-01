// The whole server: it hands the app's own files to the browser, reads the picture library, and answers a few
// questions about it. No libraries. It is meant to run on the owner's own computer.
//
//   GET  /api/health              is it running, and how many pictures does it see
//   GET  /api/library             the sets, their tags and counts
//   GET  /api/pictures?set=&tag=  the pictures of a set (in pages)
//   GET  /api/pictures/<id>       one picture's details
//   POST /api/session             choose pictures for a drawing session
//   POST /api/pictures?folder=&name=   put a copy of one picture file into the library     — this computer only
//                                 (the file itself is the body; never replaces anything)
//   PUT  /api/details             write where a picture (or a folder of them) came from   — this computer only
//   POST /api/rescan              look at the library folder again                         — this computer only
//   POST /api/open-folder         open the library folder in File Explorer (or Finder)       — this computer only
//   GET  /api/online              the categories of pictures from the internet, and where they come from
//   POST /api/online/session      choose pictures from the internet for a drawing session
//   PUT  /api/online/key          keep (or take away) the owner's Unsplash key               — this computer only
//   GET  /online/<id>             an Openverse picture, passed through (so the study tools can read it)
//   GET  /pictures/<id>           the picture file itself
import { spawn } from 'node:child_process';
import http from 'node:http';
import { createReadStream, promises as fs, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanLibrary, saveDetails, summarise, detailsFor, folderDetails, addPicture, Unusable, RIGHTS, PUBLISHABLE } from './library.mjs';
import { pickPictures, LIMITS } from '../web/core/session-core.js';
import { createOnline, isOnlineId, OnlineTrouble } from './online.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');
export const VERSION = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

const STATIC_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.ico', 'image/x-icon'], ['.webmanifest', 'application/manifest+json'],
]);
// Unsplash's photographs are shown from Unsplash itself (its rules); nothing else from outside is allowed in a page.
const CONTENT_POLICY = "default-src 'self'; img-src 'self' blob: data: https://images.unsplash.com; style-src 'self'; script-src 'self'; connect-src 'self'; " +
  "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
const LOOPBACK = /^(127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/;
const BODY_LIMIT = 256 * 1024;
/** The largest picture file taken by "Add pictures". Far above any photograph; it keeps a mistaken video out. */
const ADD_LIMIT = 40 * 1024 * 1024;
/** When the library folder will not take a file: what to tell the owner. Anything else is a fault of the app. */
const CANNOT_WRITE = {
  ENOSPC: 'The disk is full, so nothing more can be added.',
  EACCES: 'The library folder cannot be written to. It may be protected, or open in another program.',
  EPERM: 'The library folder cannot be written to. It may be protected, or open in another program.',
  EROFS: 'The library folder is on a disk that cannot be written to.',
  ENAMETOOLONG: 'That makes a name too long for this computer. Use a shorter folder name.',
};

class Refusal extends Error { constructor(status, message) { super(message); this.status = status; } }
const refuse = (status, message) => { throw new Refusal(status, message); };

/** Opens a folder in the computer's own file manager. Resolves to whether that could be started. */
export function openInFileManager(dir) {
  const [command, args] = process.platform === 'win32' ? ['explorer.exe', [dir]] : process.platform === 'darwin' ? ['open', [dir]] : ['xdg-open', [dir]];
  return new Promise(resolve => {
    try {
      const child = spawn(command, args, { stdio: 'ignore', detached: true });
      child.on('error', () => resolve(false));
      child.on('spawn', () => { child.unref(); resolve(true); });
    } catch { resolve(false); }
  });
}

/** The addresses of this computer on the local network (for opening the app on a phone or tablet on the same Wi-Fi). */
export function localAddresses() {
  return Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
}

/**
 * @param {object} [options]
 * @param {string} [options.libraryDir] the folder of pictures
 * @param {string} [options.dataDir]    where the app keeps what it can always rebuild
 * @param {string} [options.webDir]     the app's own pages
 * @param {string[]} [options.hosts]    extra host names this server answers to (the computer's Wi-Fi addresses)
 * @param {string[]} [options.notices]  sentences for the owner about the library, shown on its pages (this computer only)
 * @param {(dir:string)=>Promise<boolean>} [options.openFolder] opens the library folder for the owner
 * @param {string} [options.settingsFile] where the owner's Unsplash key is kept
 * @param {typeof fetch} [options.fetch] how the internet is asked (the checks give a stand-in)
 * @param {string} [options.unsplashKey] a key given at the start (UNSPLASH_ACCESS_KEY), never written anywhere
 * @param {number} [options.addLimit]   the largest picture file "Add pictures" takes, in bytes
 */
export function createApp({ libraryDir = path.join(ROOT, 'library'), dataDir = path.join(ROOT, 'data'), webDir = path.join(ROOT, 'web'), hosts = [], addLimit = ADD_LIMIT, log = () => {},
  notices = [], openFolder = openInFileManager, settingsFile, fetch: fetchOnline = globalThis.fetch, unsplashKey = '' } = {}) {
  libraryDir = path.resolve(libraryDir); dataDir = path.resolve(dataDir); webDir = path.resolve(webDir);
  const online = createOnline({ settingsFile: path.resolve(settingsFile || path.join(dataDir, 'settings.json')), fetch: fetchOnline, envKey: unsplashKey, log });
  /** The internet's troubles, told to the owner as the sentences they are. */
  const fromOnline = async work => { try { return await work(); } catch (error) { if (error instanceof OnlineTrouble) refuse(error.status, error.message); throw error; } };
  const allowedHosts = new Set(['localhost', '127.0.0.1', '[::1]', ...hosts.map(h => h.toLowerCase())]);
  const cacheFile = path.join(dataDir, 'library-cache.json');
  let library = { pictures: [], byId: new Map(), summary: summarise([]), problems: [], scannedAt: null, details: null, defaults: {}, pictureNotes: {} }, sizeCache = null, scanning = null;
  /** Pictures added since the library was last read: { file, folder, bytes }. Until then they are known only here. */
  const added = [];
  // One change to the library folder at a time: two that overlap could each undo part of the other.
  let queue = Promise.resolve();
  const oneAtATime = work => { const turn = queue.then(work); queue = turn.catch(() => {}); return turn; };

  /** Reads the library folder. Sizes already known are kept between starts, so only new pictures are opened. */
  async function rescan() {
    scanning ??= (async () => {
      if (!sizeCache) {
        try { sizeCache = new Map(Object.entries(JSON.parse(await fs.readFile(cacheFile, 'utf8')))); } catch { sizeCache = new Map(); }
      }
      await fs.mkdir(libraryDir, { recursive: true });
      const before = added.length;
      const found = await scanLibrary(libraryDir, { cache: sizeCache });
      sizeCache = found.cache; added.splice(0, before);
      library = { pictures: found.pictures, byId: new Map(found.pictures.map(p => [p.id, p])), summary: summarise(found.pictures),
        problems: found.problems, scannedAt: new Date().toISOString(), details: found.details, defaults: found.defaults, pictureNotes: found.pictureNotes };
      try { await fs.mkdir(dataDir, { recursive: true }); await fs.writeFile(cacheFile, JSON.stringify(Object.fromEntries(sizeCache))); } catch { /* a cache that cannot be written is only slower next time */ }
      log(`Library: ${library.pictures.length} picture${library.pictures.length === 1 ? '' : 's'} in ${library.summary.sets.length} set${library.summary.sets.length === 1 ? '' : 's'}.`);
      return library;
    })().finally(() => { scanning = null; });
    return scanning;
  }

  const canEdit = req => LOOPBACK.test(req.socket.remoteAddress || '');
  const visible = (p, req) => ({ id: p.id, set: p.set, tags: p.tags, name: p.name, width: p.width, height: p.height, rights: p.rights,
    credit: p.credit, source: p.source, licence: p.licence, notes: p.notes, ...(canEdit(req) ? { file: p.file, folder: p.folder } : {}) });

  function send(res, status, body, headers = {}) {
    const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers, 'Content-Length': Buffer.byteLength(data) });
    res.end(res.req.method === 'HEAD' ? undefined : data);
  }

  /** What was sent, up to a limit. A request that says beforehand it is larger is refused without being read. */
  async function readBody(req, limit, tooMuch) {
    if (Number(req.headers['content-length']) > limit) refuse(413, tooMuch);
    let size = 0; const parts = [];
    for await (const chunk of req) { size += chunk.length; if (size > limit) refuse(413, tooMuch); parts.push(chunk); }
    return Buffer.concat(parts);
  }

  async function readJson(req) {
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) refuse(415, 'Send JSON.');
    const sent = await readBody(req, BODY_LIMIT, 'That is too much to send at once.');
    try { const body = JSON.parse(sent.toString('utf8') || '{}'); return body && typeof body === 'object' ? body : {}; }
    catch { return refuse(400, 'That could not be read as JSON.'); }
  }

  /** A file, sent as it is. A page of another site cannot send this kind of body here without asking first, and is not answered. */
  async function readUpload(req) {
    if (!/^application\/octet-stream\b/i.test(req.headers['content-type'] || '')) refuse(415, 'Send the file as it is.');
    return readBody(req, addLimit, `That file is larger than ${Math.round(addLimit / 1048576)} MB, which is more than the app takes.`);
  }

  /** Pictures of this folder that are exactly this long: the ones a file being added could be a second copy of. */
  const known = (folder, size) => [...library.pictures, ...added].filter(p => p.folder === folder && p.bytes === size).map(p => p.file);

  /** A changing request must come from the app's own pages: a page of another site cannot send JSON here unasked. */
  function ownRequest(req) {
    const origin = req.headers.origin, site = req.headers['sec-fetch-site'];
    if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) refuse(403, 'This request did not come from the app.');
    if (site && site !== 'same-origin' && site !== 'none') refuse(403, 'This request did not come from the app.');
  }

  function matching(query) {
    const sets = new Set([].concat(query.sets || []).filter(s => typeof s === 'string')), tags = new Set([].concat(query.tags || []).filter(s => typeof s === 'string'));
    return library.pictures.filter(p => (!sets.size || sets.has(p.set)) && (!tags.size || p.tags.some(t => tags.has(t))) && (!query.publishableOnly || PUBLISHABLE.has(p.rights)));
  }

  async function api(req, res, url) {
    const route = url.pathname, method = req.method;
    if (route === '/api/health') return send(res, 200, { status: 'ok', app: 'skilled-drawing', version: VERSION, pictures: library.pictures.length, scannedAt: library.scannedAt });

    if (route === '/api/library' && method === 'GET') {
      return send(res, 200, { ...library.summary, problems: library.problems.slice(0, 40), problemCount: library.problems.length, scannedAt: library.scannedAt,
        canEdit: canEdit(req), ...(canEdit(req) ? { folder: libraryDir, folderDetails: library.details ? folderDetails(library.details, library.defaults) : {}, addLimit, notices } : {}), rightsKinds: RIGHTS });
    }

    if (route === '/api/pictures' && method === 'GET') {
      const all = matching({ sets: url.searchParams.getAll('set'), tags: url.searchParams.getAll('tag') });
      const offset = Math.max(0, Math.trunc(Number(url.searchParams.get('offset')) || 0)), limit = Math.max(1, Math.min(200, Math.trunc(Number(url.searchParams.get('limit')) || 60)));
      return send(res, 200, { total: all.length, offset, pictures: all.slice(offset, offset + limit).map(p => visible(p, req)) });
    }

    const elsewhere = /^\/api\/pictures\/([\w-]{6,100})$/.exec(route);
    if (elsewhere && method === 'GET' && isOnlineId(elsewhere[1])) {
      return send(res, 200, online.picture(elsewhere[1]) || refuse(404, 'This picture from the internet is not at hand any more. Draw from that category again.'));
    }

    if (route === '/api/online' && method === 'GET') return send(res, 200, { ...(await online.status()), canEdit: canEdit(req) });

    if (route === '/api/online/session' && method === 'POST') {
      ownRequest(req);
      const body = await readJson(req);
      const seen = Array.isArray(body.seen) ? body.seen.filter(id => typeof id === 'string' && isOnlineId(id)).slice(-5000) : [];
      const sets = Array.isArray(body.sets) ? body.sets.filter(s => typeof s === 'string') : [];
      const seed = typeof body.seed === 'string' || typeof body.seed === 'number' ? String(body.seed).slice(0, 80) : String(Date.now());
      return send(res, 200, await fromOnline(() => online.choose({ sets, count: body.count, seen, seed })));
    }

    if (route === '/api/online/key' && method === 'PUT') {
      ownRequest(req);
      if (!canEdit(req)) refuse(403, 'The Unsplash key can be set on the computer that runs the app.');
      const body = await readJson(req);
      return send(res, 200, await fromOnline(() => online.setUnsplashKey(body.key)));
    }

    const one = /^\/api\/pictures\/(p[\w-]{6,40})$/.exec(route);
    if (one && method === 'GET') {
      const picture = library.byId.get(one[1]);
      return picture ? send(res, 200, visible(picture, req)) : refuse(404, 'This picture is not in the library (any more).');
    }

    if (route === '/api/session' && method === 'POST') {
      ownRequest(req);
      const body = await readJson(req), pool = matching(body);
      if (!pool.length) refuse(404, library.pictures.length ? 'No pictures match that choice.' : 'There are no pictures in the library yet.');
      const count = Math.max(1, Math.min(LIMITS.maxCount, Math.round(Number(body.count)) || 10));
      const avoid = Array.isArray(body.avoid) ? body.avoid.filter(id => typeof id === 'string').slice(-5000) : [];
      const seed = typeof body.seed === 'string' || typeof body.seed === 'number' ? String(body.seed).slice(0, 80) : String(Date.now());
      const chosen = pickPictures(pool, { count, seed, avoid });
      return send(res, 200, { seed, available: pool.length, repeated: chosen.repeated, pictures: chosen.pictures.map(p => visible(p, req)) });
    }

    if (route === '/api/pictures' && method === 'POST') {
      ownRequest(req);
      if (!canEdit(req)) refuse(403, 'Pictures are added on the computer that holds the library.');
      const bytes = await readUpload(req), asked = url.searchParams;
      return send(res, 200, await oneAtATime(async () => {
        let answer;
        try { answer = await addPicture(libraryDir, { folder: asked.get('folder') || '', name: asked.get('name') || '', bytes, known }); }
        catch (error) {
          // The folder cannot be used as asked, or the disk will not take the file: said in words, and nothing was written.
          const why = error instanceof Unusable ? error.message : CANNOT_WRITE[error.code];
          if (!why) throw error;
          return { status: 'unusable', why };
        }
        if (answer.status !== 'added') return answer;
        added.push({ file: answer.file, folder: answer.folder, bytes: bytes.length });
        // What the owner said about the pictures being added (where they came from, whose they are) is written for
        // the picture itself, and only where it differs from what its folders already say.
        const said = detailsFor(answer.file, { folders: library.details?.folders || {}, pictures: {} }, library.defaults, library.pictureNotes), values = {};
        const source = (asked.get('source') || '').trim(), rights = asked.get('rights');
        if (source && source !== said.source) values.source = source;
        if (RIGHTS.includes(rights) && rights !== said.rights) values.rights = rights;
        if (Object.keys(values).length) {
          try { await saveDetails(libraryDir, 'picture', answer.file, values, library.defaults, library.pictureNotes); } catch { answer.noted = false; }
        }
        return answer;
      }));
    }

    if (route === '/api/details' && method === 'PUT') {
      ownRequest(req);
      if (!canEdit(req)) refuse(403, 'Details can be changed on the computer that holds the library.');
      const body = await readJson(req);
      let key;
      if (body.target === 'picture') {
        const picture = library.byId.get(String(body.id || ''));
        if (!picture) refuse(404, 'This picture is not in the library (any more).');
        key = picture.file;
      } else if (body.target === 'folder') {
        key = String(body.folder || '');
        if (!key || !library.pictures.some(p => p.folder === key || p.folder.startsWith(key + '/'))) refuse(404, 'There is no folder of that name with pictures in it.');
      } else refuse(400, 'Say whether this is for a picture or for a folder.');
      const details = await oneAtATime(() => saveDetails(libraryDir, body.target, key, body.values, library.defaults, library.pictureNotes));
      for (const p of library.pictures) Object.assign(p, detailsFor(p.file, details, library.defaults, library.pictureNotes));
      library.summary = summarise(library.pictures); library.details = details;
      return send(res, 200, { saved: true, target: body.target, ...(body.target === 'picture' ? { picture: visible(library.byId.get(body.id), req) } : { folder: key }) });
    }

    if (route === '/api/rescan' && method === 'POST') {
      ownRequest(req);
      if (!canEdit(req)) refuse(403, 'The library can be read again from the computer that holds it.');
      await readJson(req);
      await rescan();
      return send(res, 200, { ...library.summary, problemCount: library.problems.length, scannedAt: library.scannedAt });
    }

    if (route === '/api/open-folder' && method === 'POST') {
      ownRequest(req);
      if (!canEdit(req)) refuse(403, 'The library folder can be opened on the computer that holds it.');
      await readJson(req);
      await fs.mkdir(libraryDir, { recursive: true });
      return send(res, 200, { opened: Boolean(await openFolder(libraryDir)), folder: libraryDir });
    }
    return refuse(method === 'GET' || method === 'HEAD' ? 404 : 405, 'There is nothing at this address.');
  }

  /** Sends a file, or "not changed" when the browser already holds this version. */
  async function sendFile(req, res, file, type, extra = {}) {
    const stat = await fs.stat(file).catch(() => null);
    if (!stat || !stat.isFile()) return refuse(404, 'Not found.');
    const etag = `"${stat.size.toString(36)}-${Math.round(stat.mtimeMs).toString(36)}"`;
    const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag, ...extra };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, { ...headers, 'Content-Length': stat.size });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  }

  async function handle(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    // Only names this server was started under: a page elsewhere cannot reach it through a made-up name.
    const host = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
    if (!allowedHosts.has(host)) refuse(403, 'This address is not one the app answers to.');
    const url = new URL(req.url, 'http://local');
    let route; try { route = decodeURIComponent(url.pathname); } catch { return refuse(400, 'That address cannot be read.'); }

    if (route.startsWith('/api/')) return api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(405, 'Only reading is possible here.');

    const passed = /^\/online\/(openverse-[\w-]{4,80})$/.exec(route);
    if (passed) return fromOnline(() => online.pipe(passed[1], res));

    const picture = /^\/pictures\/(p[\w-]{6,40})$/.exec(route);
    if (picture) {
      const found = library.byId.get(picture[1]);
      if (!found) return refuse(404, 'This picture is not in the library (any more).');
      return sendFile(req, res, path.join(libraryDir, ...found.file.split('/')), found.type);
    }

    // The app's own files. Everything else is the one page, which reads the part after # itself.
    const wanted = route === '/' ? '/index.html' : route, type = STATIC_TYPES.get(path.extname(wanted).toLowerCase());
    if (!type) return refuse(404, 'Not found.');
    const file = path.join(webDir, ...wanted.split('/').filter(Boolean));
    if (!file.startsWith(webDir + path.sep)) return refuse(404, 'Not found.');
    return sendFile(req, res, file, type, type.startsWith('text/html') ? { 'Content-Security-Policy': CONTENT_POLICY, 'X-Frame-Options': 'DENY' } : {});
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(error => {
      if (res.headersSent) return res.destroy();
      if (!(error instanceof Refusal)) log('Unexpected: ' + (error?.stack || error));
      send(res, error instanceof Refusal ? error.status : 500, { error: error instanceof Refusal ? error.message : 'Something went wrong in the app. Try again.' });
    });
  });

  return {
    server, rescan,
    get library() { return library; },
    /** Starts answering. Port 0 asks the system for any free port (the checks use this). */
    async listen(port = 0, host = '127.0.0.1') {
      await rescan();
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => { server.off('error', reject); resolve(); }); });
      return server.address().port;
    },
    close: () => new Promise(resolve => { server.close(() => resolve()); server.closeAllConnections?.(); }),
  };
}
