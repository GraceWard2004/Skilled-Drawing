// Walks through the whole app in a real browser, as a person would, at a desktop and a phone size.
//
//   node tools/journey.mjs [folder for pictures and logs]        E2E_BROWSER=chromium (default) | webkit | firefox
//
// It needs the "playwright" package and its browser, which the app itself does not use:
//   npm install --no-save playwright   and   npx playwright install chromium
//
// The app is started here on a spare port with a COPY of the starter pictures and four plain test pictures, so the
// real library and its details file are never touched.
import { createRequire } from 'node:module';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp, ROOT } from '../server/server.mjs';
import { picture } from './png.mjs';

let playwright;
try { playwright = createRequire(import.meta.url)('playwright'); }
catch { console.log('This check needs the "playwright" package:  npm install --no-save playwright  and  npx playwright install chromium'); process.exit(2); }
const engine = process.env.E2E_BROWSER || 'chromium';
const out = path.resolve(process.argv[2] || path.join(ROOT, 'var', 'journey'));
mkdirSync(out, { recursive: true });

let passed = 0, failed = 0;

/**
 * A stand-in for the internet: Openverse answers with made-up pictures (made here, plain discs), and Unsplash only
 * checks a key. Nothing real is asked. Each picture has its own colour, so a new one can be told from the last.
 */
const KEY = 'Journey0Key1For2Unsplash3Stand4In5Only6xyz';
function internet() {
  let n = 0;
  return async (address, options = {}) => {
    const url = new URL(address);
    if (url.host === 'api.openverse.org') {
      const results = Array.from({ length: 20 }, () => {
        const id = `jr-${String(++n).padStart(5, '0')}`;
        return { id, title: `Made-up ${url.searchParams.get('q')} ${n}`, creator: `A Made-up Maker ${n % 9}`, creator_url: 'https://www.flickr.com/people/made-up', url: `https://pictures.example/${id}.png`,
          width: 300, height: 400, license: 'by', license_version: '2.0', license_url: 'https://creativecommons.org/licenses/by/2.0/', foreign_landing_url: `https://www.flickr.com/photos/made-up/${n}` };
      });
      return Response.json({ result_count: 240, page_count: 12, results });
    }
    if (url.host === 'pictures.example') {
      const k = Number(url.pathname.replace(/\D/g, '')) || 1, colour = [(k * 53) % 200 + 30, (k * 97) % 200 + 30, (k * 31) % 200 + 30];
      // Every fourth one is a busy snapshot (a made-up jumble), which the app should pass over.
      const bytes = k % 4 === 0 ? picture(300, 400, (x, y) => [(x * 37 + y * 11 + k) % 256, (x * x + y * 3) % 256, (x * y) % 256])
        : picture(300, 400, (x, y) => (Math.hypot(x - 150, y - 200) < 110 ? colour : [230, 226, 220]));
      return new Response(bytes, { headers: { 'content-type': 'image/png', 'content-length': String(bytes.length) } });
    }
    if (url.host === 'api.unsplash.com') return options.headers?.Authorization === `Client-ID ${KEY}` ? Response.json({ total: 0, total_pages: 0, results: [] }) : new Response('{}', { status: 401 });
    throw new TypeError('fetch failed');
  };
}
const check = (name, ok, detail = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : '  — ' + String(detail).slice(0, 400)}`); };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run(label, viewport, extra) {
  // A library of its own for this run.
  const work = mkdtempSync(path.join(tmpdir(), 'skilled-journey-')), library = path.join(work, 'library');
  cpSync(path.join(ROOT, 'library', 'Basic forms'), path.join(library, 'Basic forms'), { recursive: true });
  mkdirSync(path.join(library, 'Second set'));
  [[200, 60, 50], [50, 90, 190], [230, 190, 60], [70, 150, 90]].forEach((colour, i) =>
    writeFileSync(path.join(library, 'Second set', `plain ${i + 1}.png`), picture(240, 300, (x, y) => (Math.hypot(x - 120, y - 150) < 80 ? colour : [225, 222, 216]))));
  // A folder note that names one picture's pin, as a sorted Pinterest board carries (made up: no pin is fetched).
  writeFileSync(path.join(library, 'Second set', '_folder.json'), JSON.stringify({ pictures: { 'plain 2.png': { source: 'https://www.pinterest.com/pin/123/', notes: 'Pin title: a made-up pin' } } }));
  const opened = [], notices = ['4 pictures that came with this copy of the app were copied into your library.'];
  const app = createApp({ libraryDir: library, dataDir: path.join(work, 'data'), notices, openFolder: async dir => { opened.push(dir); return true; },
    settingsFile: path.join(work, 'settings.json'), fetch: internet() });
  const port = await app.listen(0), base = `http://127.0.0.1:${port}`;

  const browser = await playwright[engine].launch(), context = await browser.newContext({ viewport, ...extra }), page = await context.newPage(), troubles = [];
  page.on('pageerror', e => troubles.push('script error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') troubles.push('console: ' + m.text()); });
  page.on('requestfailed', r => troubles.push(`request failed: ${r.url().replace(base, '')} ${r.failure()?.errorText || ''}`));
  page.on('response', r => { if (r.status() >= 400) troubles.push(`answer ${r.status()}: ${r.url().replace(base, '')}`); });
  const shot = name => page.screenshot({ path: path.join(out, `${label}-${name}.png`) });
  const text = selector => page.locator(selector).first().innerText();
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const touch = !!extra.hasTouch, press = selector => (touch ? page.tap(selector) : page.click(selector));

  try {
    /* ---------- the start page ---------- */
    await page.goto(base + '/'); await page.waitForSelector('.set');
    check(`${label}: start: both sets are offered, with Random first and the six rhythms`, await page.locator('.set[data-set]').count() === 2
      && await page.locator('.sets > .set').first().getAttribute('data-random') !== null && await page.locator('.rhythm').count() === 6);
    await page.waitForFunction(() => /19 pictures/.test(document.querySelector('#match')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
    const pressed = selector => page.getAttribute(selector, 'aria-pressed');
    check(`${label}: start: Random is chosen when nothing else is, and mixes every set`, await pressed('[data-random]') === 'true'
      && /^Random: 19 pictures from every set, mixed\./.test(await text('#match')) && await page.locator('[data-random] .mosaic img').count() === 2, await text('#match'));
    check(`${label}: start: a sentence about the library is shown`, /came with this copy of the app/.test(await text('.notice')));
    await press('.set[data-set="Basic forms"]'); await page.waitForSelector('.chip[data-tag]');
    check(`${label}: start: choosing a set lets go of Random`, await pressed('[data-random]') === 'false' && await pressed('.set[data-set="Basic forms"]') === 'true');
    await press('[data-random]'); await page.waitForFunction(() => /^Random/.test(document.querySelector('#match')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
    check(`${label}: start: Random lets go of the sets chosen`, await pressed('[data-random]') === 'true' && await pressed('.set[data-set="Basic forms"]') === 'false'
      && await page.locator('#tags').isHidden() && /^Random: 19/.test(await text('#match')), await text('#match'));
    await press('.set[data-set="Basic forms"]'); await page.waitForSelector('.chip[data-tag]');
    check(`${label}: start: one set chosen offers its tags`, await page.locator('.chip[data-tag]').count() === 3);
    await press('.chip[data-tag="Single forms"]');
    await page.waitForFunction(() => /^7 pictures/.test(document.querySelector('#match')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
    check(`${label}: start: a tag narrows the choice`, /^7 pictures to draw from/.test(await text('#match')), await text('#match'));
    await page.fill('[name=seconds]', '10'); await page.fill('[name=count]', '3');
    check(`${label}: start: a rhythm of my own is summed up`, /3 pictures, 30 s in all/.test(await text('#sum')) && await page.locator('input[name=rhythm][value=custom]').isChecked(), await text('#sum'));
    check(`${label}: start: no sideways scroll`, await sideways() <= 1);
    await shot('1-start');

    /* ---------- the session ---------- */
    await press('#go'); await page.waitForSelector('.frame:not([hidden])', { timeout: 20000 });
    const loaded = () => page.evaluate(() => { const i = document.querySelector('.frame img'); return i.complete && i.naturalWidth > 0; });
    await page.waitForFunction(() => { const i = document.querySelector('.frame img'); return i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 }).catch(() => {});
    check(`${label}: session: the first picture shows, numbered, with its clock`, await loaded() && await text('.stage-count') === '1 of 3' && /^0:(10|09|08)$/.test(await text('.stage-time')), `${await text('.stage-count')} ${await text('.stage-time')}`);
    check(`${label}: session: the header is out of the way`, !(await page.locator('.top').isVisible()));
    const awake = async () => { if (await page.evaluate(() => document.querySelector('.stage').classList.contains('idle'))) { if (touch) await page.tap('.frame'); else await page.mouse.move(300, 300 + Math.random() * 20); await wait(250); } };

    await page.keyboard.press(' '); await wait(300); const held = await text('.stage-time'); await wait(1400);
    check(`${label}: session: space pauses and the clock holds`, await text('.stage-time') === held && await page.locator('.stage-paused').isVisible() && await page.getAttribute('[data-act=pause]', 'aria-pressed') === 'true');
    await page.keyboard.press(' '); await wait(1500);
    check(`${label}: session: space again and it runs on`, await text('.stage-time') !== held);

    await page.keyboard.press('f'); await page.keyboard.press('g'); await page.keyboard.press('b');
    const looks = await page.evaluate(() => { const f = document.querySelector('.frame'), s = getComputedStyle(f.querySelector('img')); return { flip: f.classList.contains('is-flip'), filter: s.filter, turned: getComputedStyle(f).transform }; });
    check(`${label}: session: F, G and B flip, grey and blur the picture`, looks.flip && /grayscale\(1\)/.test(looks.filter) && /blur\(/.test(looks.filter) && looks.turned.startsWith('matrix(-1'), JSON.stringify(looks));
    await page.keyboard.press('b'); await page.keyboard.press('g'); await page.keyboard.press('f');
    await page.keyboard.press('v');
    const values = await page.evaluate(() => ({ data: document.querySelector('.frame').dataset.values, filter: getComputedStyle(document.querySelector('.frame img')).filter, label: document.querySelector('[data-act=values]').textContent }));
    check(`${label}: session: V shows the picture in two flat values`, values.data === '2' && /url\(/.test(values.filter) && values.label === '2 values', JSON.stringify(values));
    await page.keyboard.press('v'); await page.keyboard.press('v'); await page.keyboard.press('v');
    check(`${label}: session: …and comes round to the plain picture`, await page.evaluate(() => document.querySelector('.frame').dataset.values === '0'));
    await page.keyboard.press('d'); await page.keyboard.press('d');
    check(`${label}: session: D lays a grid over the picture`, await page.locator('.frame-grid line.over').count() === 4 && (await text('[data-act=grid]')) === 'Thirds');
    await shot('2-session-grid');
    for (let i = 0; i < 4; i++) await page.keyboard.press('d');
    check(`${label}: session: …and takes it off again`, await page.locator('.frame-grid line').count() === 0);

    await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => document.querySelector('.stage-count').textContent === '2 of 3', null, { timeout: 10000 }).catch(() => {});
    check(`${label}: session: the right arrow goes to the next picture`, await text('.stage-count') === '2 of 3');
    await page.keyboard.press('ArrowLeft'); await page.waitForFunction(() => document.querySelector('.stage-count').textContent === '1 of 3', null, { timeout: 10000 }).catch(() => {});
    check(`${label}: session: the left arrow goes back`, await text('.stage-count') === '1 of 3');

    if (touch) {
      await awake(); await page.tap('.frame'); await wait(300);
      check(`${label}: session: a tap on the picture hides the controls`, await page.evaluate(() => document.querySelector('.stage').classList.contains('idle')));
      await page.tap('.frame'); await wait(300);
      check(`${label}: session: a tap brings them back`, await page.evaluate(() => !document.querySelector('.stage').classList.contains('idle')));
      check(`${label}: session: on a phone the drawing tools wait behind “More”`, !(await page.locator('[data-act=flip]').isVisible()));
      await page.tap('[data-act=more]'); await wait(200);
      const bar = await page.evaluate(() => { const b = document.querySelector('.stage-bar').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 1; });
      check(`${label}: session: “More” shows them, and everything fits in the width`, await page.locator('[data-act=flip]').isVisible() && await page.locator('[data-act=study]').isVisible() && bar);
      await shot('3-session-more'); await page.tap('[data-act=more]');
    } else {
      await page.mouse.move(400, 400); await wait(3900);
      check(`${label}: session: the controls fade while you draw`, await page.evaluate(() => document.querySelector('.stage').classList.contains('idle') && getComputedStyle(document.querySelector('.stage-bar')).opacity === '0'));
      await page.mouse.move(420, 410); await wait(500);
      check(`${label}: session: …and come back when the mouse moves`, await page.evaluate(() => !document.querySelector('.stage').classList.contains('idle')));
      check(`${label}: session: every control is large enough to hit`, await page.evaluate(() => [...document.querySelectorAll('.stage-bar button')].filter(b => b.offsetParent).every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })));
    }

    const before = await text('.stage-count');
    const moved = await page.waitForFunction(was => document.querySelector('.stage-count')?.textContent !== was, before, { timeout: 16000 }).then(() => true, () => false);
    check(`${label}: session: a picture whose time runs out gives way to the next`, moved && await text('.stage-count') === '2 of 3', await text('.stage-count'));

    await awake(); if (!(await page.locator('[data-act=study]').isVisible())) await press('[data-act=more]');
    await press('[data-act=study]'); await page.waitForSelector('.study-frame:not([hidden])', { timeout: 20000 });
    check(`${label}: study: opened from the session, with the way back`, /Back to the session/.test(await text('.study-top a')));
    await wait(1600);
    await press('.study-top a'); await page.waitForSelector('.frame:not([hidden])', { timeout: 20000 });
    const back = await page.evaluate(() => ({ count: document.querySelector('.stage-count').textContent, time: document.querySelector('.stage-time').textContent }));
    check(`${label}: session: it carries on where it stopped (the clock did not run while studying)`, back.count === '2 of 3' && /^0:(10|09|08|07)$/.test(back.time), JSON.stringify(back));
    await wait(1600); // a moment of drawing: a picture seen for under a second is not counted as drawn
    await page.keyboard.press('Escape'); await page.waitForSelector('.sheet', { timeout: 10000 });

    /* ---------- the sheet ---------- */
    const sheet = await page.evaluate(() => ({ items: document.querySelectorAll('.sheet-item').length, lead: document.querySelector('.lead').textContent, carry: !!document.querySelector('#carry-on'), again: !!document.querySelector('#again') }));
    check(`${label}: sheet: what was drawn, for how long, and the ways on`, sheet.items === 2 && /2 pictures, \d+ s of drawing/.test(sheet.lead) && sheet.carry && sheet.again, JSON.stringify(sheet));
    check(`${label}: sheet: the practice log has it`, /Drawn today/.test(sheet.lead), sheet.lead);
    check(`${label}: sheet: no sideways scroll`, await sideways() <= 1);
    await shot('4-sheet');
    await press('#again'); await page.waitForSelector('.frame:not([hidden])', { timeout: 20000 });
    check(`${label}: sheet: “Draw these again” starts a session of those pictures`, await text('.stage-count') === '1 of 2');
    await wait(1600);
    await page.keyboard.press('Escape'); await page.waitForSelector('.sheet', { timeout: 10000 });

    /* ---------- the study tools ---------- */
    await press('.sheet-item a.text-link'); await page.waitForSelector('.study-frame:not([hidden])', { timeout: 20000 });
    const greys = () => page.evaluate(() => { const c = document.querySelector('.raster'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set(); let clear = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 255) seen.add(d[i]); else clear++; } return { tones: [...seen].sort((a, b) => a - b), clear }; });
    const settle = () => page.waitForFunction(() => { const s = document.querySelector('.study-status')?.textContent || ''; return s && s !== 'Working…'; }, null, { timeout: 15000 }).catch(() => {});
    await press('#tab-values'); await settle();
    await press('label:has(input[name=groups][value="3"])'); await wait(200); await settle();
    const three = await greys(), shares = await page.locator('#shares li').allInnerTexts();
    check(`${label}: values: the picture is gathered into at most three flat tones, and their shares are told`, three.tones.length >= 2 && three.tones.length <= 3 && three.clear === 0 && shares.length === three.tones.length && shares.every(s => /\d+%/.test(s)), JSON.stringify({ three, shares }));
    await shot('5-values');
    await press('label:has(input[name=groups][value="2"])'); await wait(200); await settle();
    const two = await greys();
    check(`${label}: values: two values are two tones`, two.tones.length === 2, JSON.stringify(two.tones));
    await press('label:has(input[name=tones][value="spread"])'); await wait(200); await settle();
    const spread = await greys();
    check(`${label}: values: “dark to light” pushes the same shapes apart`, spread.tones.length === 2 && spread.tones[1] - spread.tones[0] > two.tones[1] - two.tones[0], JSON.stringify({ two: two.tones, spread: spread.tones }));
    await page.check('[data-set=outlines]'); await wait(200); await settle();
    check(`${label}: values: the shapes can be outlined`, await page.locator('.lines path.shape').count() === 1);
    await page.dispatchEvent('#peek', 'pointerdown');
    const peeking = await page.evaluate(() => document.querySelector('.study').classList.contains('peeking') && getComputedStyle(document.querySelector('.raster')).display === 'none');
    await page.dispatchEvent('body', 'pointerup');
    check(`${label}: values: holding the button shows the picture underneath, letting go brings the study back`, peeking && await page.evaluate(() => !document.querySelector('.study').classList.contains('peeking')));

    await press('#tab-lines'); await settle();
    const lines = await page.evaluate(() => ({ paths: document.querySelectorAll('.lines path.line').length, length: document.querySelector('.lines path.line')?.getAttribute('d').length || 0, hidden: getComputedStyle(document.querySelector('.base')).visibility, status: document.querySelector('.study-status').textContent }));
    check(`${label}: lines: the edges are drawn on paper, and counted`, lines.paths === 1 && lines.length > 200 && lines.hidden === 'hidden' && /^\d+ lines?/.test(lines.status), JSON.stringify(lines));
    await shot('6-lines');
    await press('label:has(input[name=under][value="picture"])'); await wait(200); await settle();
    check(`${label}: lines: …or over the picture, faded`, await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.base')); return s.visibility === 'visible' && Number(s.opacity) < 0.5; }));

    await press('#tab-colour'); await page.waitForSelector('.swatch');
    check(`${label}: colour: the picture’s main colours are offered`, await page.locator('.swatch').count() >= 3);
    await press('.swatch >> nth=0'); await page.waitForSelector('#picked .recipe li');
    const picked = await page.evaluate(() => ({ paints: [...document.querySelectorAll('#picked .recipe li')].map(l => l.textContent), text: document.querySelector('#picked').textContent }));
    check(`${label}: colour: a colour comes with its value and a way to mix it, said to be a rough model`, picked.paints.length >= 1 && picked.paints.every(p => /^(a touch of|\d+ parts?) /.test(p)) && /Value \d+ of 10/.test(picked.text) && /not a measured match/.test(picked.text), JSON.stringify(picked.paints));
    const box = await page.locator('.study-frame').boundingBox();
    if (touch) await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.55); else await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
    await wait(300);
    check(`${label}: colour: a tap in the picture picks the colour at that place`, await page.locator('.marker').isVisible() && await page.locator('#picked .recipe li').count() >= 1);
    await shot('7-colour');

    await press('#tab-picture');
    await page.check('[data-set=flip]'); await page.selectOption('[data-set=grid]', 'thirds'); await wait(300);
    check(`${label}: picture: flipped, with a grid`, await page.evaluate(() => document.querySelector('.study-frame').classList.contains('is-flip') && document.querySelectorAll('.study-frame .grid line.over').length === 4));
    await page.uncheck('[data-set=flip]'); await page.selectOption('[data-set=grid]', 'off');
    check(`${label}: study: no sideways scroll`, await sideways() <= 1);

    /* ---------- the library ---------- */
    await page.goto(base + '/#/library'); await page.waitForSelector('.set');
    check(`${label}: library: it says what it holds and how much of it is settled`, /19 pictures in 2 sets/.test(await text('.lead')) && /4 pictures are not settled yet/.test(await text('.card.rights')), await text('.card.rights'));
    await press('.set[data-set="Second set"]'); await page.waitForSelector('.tile');
    check(`${label}: library: a set shows its pictures, each marked`, await page.locator('.tile').count() === 4 && (await page.locator('.badge').allInnerTexts()).every(t => t === 'Not settled yet'));
    await press('.tile >> nth=0'); await page.waitForSelector('#details');
    await page.fill('#details [name=credit]', 'Tester'); await page.selectOption('#details [name=rights]', 'own');
    await shot('8-details');
    await press('#details button[value=save]'); await page.waitForFunction(() => !document.querySelector('#dialog').open, null, { timeout: 10000 });
    await page.waitForSelector('.tile');
    check(`${label}: library: details written for one picture are kept and shown`, (await page.locator('.badge').first().innerText()) === 'My own picture' && /3 pictures are not settled yet/.test(await text('.card.rights')), await text('.card.rights'));
    await press('[data-folder]'); await page.waitForSelector('#details');
    await page.selectOption('#details [name=rights]', 'open'); await page.fill('#details [name=licence]', 'CC0');
    await press('#details button[value=save]'); await page.waitForFunction(() => !document.querySelector('#dialog').open, null, { timeout: 10000 });
    await page.waitForSelector('.tile');
    const badges = await page.locator('.badge').allInnerTexts();
    check(`${label}: library: details for a whole set hold for every picture that has none of its own`, badges.filter(b => b === 'Open licence or public domain').length === 3 && badges[0] === 'My own picture' && /Every picture here is settled/.test(await text('.card.rights')), badges.join(' | '));
    const stored = JSON.parse(readFileSync(path.join(library, 'details.json'), 'utf8'));
    check(`${label}: library: it is all in details.json beside the pictures`, stored.pictures['Second set/plain 1.png']?.credit === 'Tester' && stored.folders['Second set']?.licence === 'CC0', JSON.stringify(stored));
    await press('.tile >> nth=1'); await page.waitForSelector('#details');
    const pinLink = page.locator('#details .field-link a');
    check(`${label}: library: a picture whose folder note names its pin links back to it`, await page.inputValue('#details [name=source]') === 'https://www.pinterest.com/pin/123/'
      && await pinLink.getAttribute('href') === 'https://www.pinterest.com/pin/123/' && /the pin on Pinterest/.test(await pinLink.innerText())
      && await pinLink.getAttribute('rel') === 'noopener noreferrer' && /made-up pin/.test(await page.inputValue('#details [name=notes]')));
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#dialog').open, null, { timeout: 10000 });
    await press('.set[data-set="Basic forms"]'); await page.waitForSelector('.tile'); await press('[data-folder]'); await page.waitForSelector('#details');
    check(`${label}: library: the starter set says for itself whose it is`, await page.inputValue('#details [name=rights]') === 'own' && /own code/.test(await page.inputValue('#details [name=source]')) && !stored.folders['Basic forms']);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#dialog').open, null, { timeout: 10000 });
    check(`${label}: library: the sentence about the library is shown here too`, /came with this copy of the app/.test(await text('.notice')));
    await press('#open-folder'); await page.waitForFunction(() => /opens in a window/.test(document.querySelector('#rescan-note')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
    check(`${label}: library: “Open the library folder” opens that folder, and says so`, opened.length === 1 && opened[0] === library && /opens in a window of its own/.test(await text('#rescan-note')), await text('#rescan-note'));
    check(`${label}: library: no sideways scroll`, await sideways() <= 1);
    await shot('9-library');

    /* ---------- adding pictures ---------- */
    const disc = (w, h, colour) => picture(w, h, (x, y) => (Math.hypot(x - w / 2, y - h / 2) < Math.min(w, h) / 3 ? colour : [236, 232, 224]));
    const pinA = disc(260, 340, [180, 70, 60]), pinB = disc(340, 260, [60, 110, 170]), pinC = disc(300, 300, [90, 140, 80]);
    const pins = path.join(library, 'Pins', 'Figures');
    const dialogOpen = () => page.evaluate(() => document.querySelector('#dialog').open);
    const closedAgain = () => page.waitForFunction(() => !document.querySelector('#dialog').open, null, { timeout: 10000 });
    const outcome = async () => {
      await page.waitForFunction(() => /added/.test(document.querySelector('#dialog-title')?.textContent || ''), null, { timeout: 20000 });
      return page.evaluate(() => ({ head: document.querySelector('#dialog-title').textContent, said: document.querySelector('.add-result')?.innerText || '' }));
    };
    /** Files as a browser hands them over when they are dragged in from a folder. */
    const asDrop = files => page.evaluateHandle(list => {
      const transfer = new DataTransfer();
      for (const file of list) transfer.items.add(new File([Uint8Array.from(atob(file.base64), c => c.charCodeAt(0))], file.name, { type: file.type }));
      return transfer;
    }, files.map(f => ({ name: f.name, type: f.mimeType, base64: f.buffer.toString('base64') })));

    await press('#add'); await page.waitForSelector('#add-form');
    const addEmpty = await page.evaluate(() => ({ off: document.querySelector('#add-form [value=add]').disabled, place: document.querySelector('#add-form [name=place]').value, name: !document.querySelector('#new-place').hidden,
      rights: document.querySelector('#add-form [name=rights]').value, places: [...document.querySelectorAll('#add-form [name=place] option')].map(o => o.textContent.trim()) }));
    check(`${label}: add: the form opens with nothing chosen, offering the folders there are and a new one`, addEmpty.off && addEmpty.place === '' && addEmpty.name && addEmpty.rights === 'unknown'
      && addEmpty.places.join('|') === 'Basic forms|Basic forms / Colour|Basic forms / Groups|Basic forms / Single forms|Second set|A new set or folder…', JSON.stringify(addEmpty));
    await page.setInputFiles('#add-files', [{ name: 'pin one.png', mimeType: 'image/png', buffer: pinA }, { name: 'pin two.jfif', mimeType: 'image/jpeg', buffer: pinB }, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture at all') }]);
    check(`${label}: add: the files chosen are named, and can now be added`, /^3 files chosen: pin one\.png, pin two\.jfif, notes\.txt$/.test(await text('#chosen')) && !(await page.locator('#add-form [value=add]').isDisabled()), await text('#chosen'));
    await page.fill('#add-form [name=folder]', '_later');
    await press('#add-form [value=add]');
    await page.waitForFunction(() => /dot or an underscore/.test(document.querySelector('#add-note')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
    check(`${label}: add: a folder name the app would pass over is refused in words, and the form stays to put it right`, /passes over folders whose names begin with a dot or an underscore/.test(await text('#add-note')) && await dialogOpen()
      && !existsSync(path.join(library, '_later')) && !(await page.locator('#add-form [name=folder]').isDisabled()), await text('#add-note'));
    await page.fill('#add-form [name=folder]', 'Pins\\Figures'); await page.fill('#add-form [name=source]', 'Pinterest');
    const addFits = await page.evaluate(() => { const d = document.querySelector('#dialog').getBoundingClientRect(); return d.left >= 0 && d.right <= innerWidth + 1 && d.top >= 0 && d.bottom <= innerHeight + 1; });
    check(`${label}: add: the form fits the screen`, addFits && await sideways() <= 1);
    await shot('10-add');
    await press('#add-form [value=add]');
    const addFirst = await outcome();
    check(`${label}: add: two pictures go in, and the file that is not a picture is named with the reason`, addFirst.head === '2 pictures added to “Pins/Figures”' && /1 file could not be added/.test(addFirst.said)
      && /notes\.txt: not a picture this app can read/.test(addFirst.said), JSON.stringify(addFirst));
    await shot('11-added');
    await press('#add-form [value=close]'); await closedAgain(); await page.waitForSelector('.tile');
    const addShown = { lead: await text('.lead'), tiles: await page.locator('.tile').count(), badges: await page.locator('.badge').allInnerTexts(), tags: await text('#set-view .quiet'),
      open: await page.getAttribute('.set[data-set="Pins"]', 'aria-pressed'), files: readdirSync(pins).sort() };
    check(`${label}: add: the library shows them at once, in the new set, marked as not settled`, /21 pictures in 3 sets/.test(addShown.lead) && addShown.tiles === 2 && addShown.badges.every(b => b === 'Not settled yet')
      && /Figures \(2\)/.test(addShown.tags) && addShown.open === 'true', JSON.stringify(addShown));
    check(`${label}: add: they are copies in the library folder, byte for byte, each with the ending that fits what it is`, addShown.files.join('|') === 'pin one.png|pin two.png'
      && readFileSync(path.join(pins, 'pin one.png')).equals(pinA) && readFileSync(path.join(pins, 'pin two.png')).equals(pinB), addShown.files.join('|'));
    await press('.tile >> nth=0'); await page.waitForSelector('#details');
    check(`${label}: add: where they came from was written down for each`, await page.inputValue('#details [name=source]') === 'Pinterest' && await page.inputValue('#details [name=rights]') === 'unknown');
    await page.keyboard.press('Escape'); await closedAgain();

    // Again, this time by letting the files go over the form: two that are there already and one new.
    await press('#add'); await page.waitForSelector('#add-form');
    const addSecond = await page.evaluate(() => ({ place: document.querySelector('#add-form [name=place]').value, nameHidden: document.querySelector('#new-place').hidden }));
    check(`${label}: add: the place used last time is offered first`, addSecond.place === 'Pins/Figures' && addSecond.nameHidden, JSON.stringify(addSecond));
    const dragged = await asDrop([{ name: 'pin one.png', mimeType: 'image/png', buffer: pinA }, { name: 'pin two (1).png', mimeType: 'image/png', buffer: pinB }, { name: 'pin three.png', mimeType: 'image/png', buffer: pinC }]);
    await page.dispatchEvent('#add-form', 'dragover', { dataTransfer: dragged });
    const litUp = await page.evaluate(() => document.querySelector('#drop').classList.contains('over'));
    await page.dispatchEvent('#add-form', 'drop', { dataTransfer: dragged });
    check(`${label}: add: files held over the form light it up, and letting go chooses them`, litUp && /^3 files chosen/.test(await text('#chosen')) && await page.evaluate(() => !document.querySelector('#drop').classList.contains('over')), await text('#chosen'));
    await page.selectOption('#add-form [name=place]', 'Second set');
    const rightsThere = await page.inputValue('#add-form [name=rights]');
    await page.selectOption('#add-form [name=place]', 'Pins/Figures');
    check(`${label}: add: “may they be shown” starts from what the chosen folder already says`, rightsThere === 'open' && await page.inputValue('#add-form [name=rights]') === 'unknown', rightsThere);
    await press('#add-form [value=add]');
    const addAgain = await outcome();
    check(`${label}: add: a picture that is already there is left alone, whatever the file is called`, addAgain.head === '1 picture added to “Pins/Figures”' && /2 pictures were already there, and were left as they are/.test(addAgain.said)
      && readdirSync(pins).sort().join('|') === 'pin one.png|pin three.png|pin two.png', JSON.stringify(addAgain));
    await press('#add-more'); await page.waitForSelector('#add-form [name=place]');
    check(`${label}: add: “Add more” starts afresh`, await page.locator('#add-form [value=add]').isDisabled() && /Drop pictures here/.test(await text('#chosen')));
    await press('#add-form [value=close]'); await closedAgain();
    check(`${label}: add: the count is right afterwards`, /22 pictures in 3 sets/.test(await text('.lead')) && await page.locator('.tile').count() === 3, await text('.lead'));

    // Files let go anywhere on the page open the same form, already holding them.
    await page.dispatchEvent('.page.library', 'drop', { dataTransfer: await asDrop([{ name: 'loose.png', mimeType: 'image/png', buffer: pinC }]) });
    await page.waitForSelector('#add-form');
    check(`${label}: add: a file let go on the page opens the form with it`, /^1 file chosen: loose\.png$/.test(await text('#chosen')));
    await press('#add-form [value=close]'); await closedAgain();
    check(`${label}: add: cancelling adds nothing`, readdirSync(pins).length === 3 && !existsSync(path.join(library, 'details.json.writing')));
    check(`${label}: library: still no sideways scroll`, await sideways() <= 1);
    await shot('12-library-after');

    /* ---------- about, and the start page again ---------- */
    await page.goto(base + '/#/about'); await page.waitForSelector('.about');
    check(`${label}: about: the keys, the nine paints and what is kept`, await page.locator('.keys dt').count() === 11 && /Titanium white/.test(await text('.about')) && /Nothing is sent anywhere/.test(await text('.about')) && /2 sessions/.test(await text('.about')), '');
    await page.goto(base + '/#/'); await page.waitForSelector('.set');
    check(`${label}: start: the log line is there on coming back, and the last choices are kept`, /Drawn today/.test(await text('.lead')) && await page.getAttribute('.set[data-set="Basic forms"]', 'aria-pressed') === 'true' && await page.inputValue('[name=seconds]') === '10');
    /* ---------- pictures from the internet (the stand-in above: nothing real is asked) ---------- */
    check(`${label}: internet: the categories are offered, Random first, nothing chosen from them yet`, await page.locator('[data-online]').count() === 7
      && await page.getAttribute('[data-online-random]', 'aria-pressed') === 'false' && /from Openverse/.test(await text('.online-head')));
    await press('[data-online="Hands"]');
    check(`${label}: internet: choosing Hands lets go of the library’s sets and says what will happen`, await page.getAttribute('[data-online="Hands"]', 'aria-pressed') === 'true'
      && await page.getAttribute('.set[data-set="Basic forms"]', 'aria-pressed') === 'false' && await page.locator('#tags').isHidden()
      && /^From the internet: Hands\. New pictures are searched for each session, and only clean ones are shown/.test(await text('#match')), await text('#match'));
    await shot('13-internet-start');
    await press('#go'); await page.waitForSelector('.frame:not([hidden])', { timeout: 20000 });
    await page.waitForFunction(() => { const i = document.querySelector('.frame img'); return i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 }).catch(() => {});
    const credit = page.locator('.stage-credit');
    check(`${label}: internet: a picture shows, and names its work, maker and licence, via Openverse`, await loaded() && await credit.isVisible()
      && /“Made-up .+” by A Made-up Maker \d, CC BY 2\.0, via Openverse/.test(await credit.innerText())
      && await page.getAttribute('.stage-credit a[href^="https://www.flickr.com/people"]', 'rel') === 'noopener noreferrer'
      && /^\/online\/openverse-jr-/.test(await page.getAttribute('.frame img', 'src')), await credit.innerText().catch(() => ''));
    await shot('14-internet-session');
    await awake(); if (!(await page.locator('[data-act=study]').isVisible())) await press('[data-act=more]');
    await press('[data-act=study]'); await page.waitForSelector('.study-frame:not([hidden])', { timeout: 20000 });
    await page.waitForFunction(() => (document.querySelector('.study-status')?.textContent || '').length > 0, null, { timeout: 15000 }).catch(() => {});
    const studied = await page.evaluate(() => ({ wait: document.querySelector('.study-wait').hidden, status: document.querySelector('.study-status').textContent,
      read: (() => { const c = document.querySelector('.study canvas.base'); if (!c?.width) return false; const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[3] > 0; })() }));
    check(`${label}: internet: the study tools read the picture, and the credit stays`, /via Openverse/.test(await text('.study-name')) && studied.wait && studied.read && !/could not/.test(studied.status), JSON.stringify(studied));
    await press('.study-top a'); await page.waitForSelector('.frame:not([hidden])', { timeout: 20000 });
    await wait(1600);
    await page.keyboard.press('Escape'); await page.waitForSelector('.sheet', { timeout: 10000 });
    check(`${label}: internet: the sheet credits each picture drawn`, await page.locator('.sheet-credit').count() === await page.locator('.sheet-item').count() && await page.locator('.sheet-credit').count() > 0);
    const seen = await page.evaluate(() => JSON.parse(localStorage.getItem('skilled.drawn') || '[]').filter(id => id.startsWith('openverse-')));
    const passedOver = await page.evaluate(() => JSON.parse(localStorage.getItem('skilled.passed-over') || '[]')), number = id => Number(id.replace(/\D/g, ''));
    check(`${label}: internet: busy pictures are passed over, and only clean ones are drawn`, passedOver.length > 0 && passedOver.every(id => number(id) % 4 === 0)
      && seen.length > 0 && seen.every(id => number(id) % 4 !== 0), `passed over ${passedOver.join(',')} | drawn ${seen.join(',')}`);
    await page.goto(base + '/'); await page.waitForSelector('[data-online]');
    await press('#go'); await page.waitForSelector('.frame:not([hidden])', { timeout: 20000 });
    const nextOne = await page.getAttribute('.frame img', 'src');
    check(`${label}: internet: the next session brings pictures not drawn before`, seen.length > 0 && !seen.some(id => nextOne.endsWith(id)), `${nextOne} | ${seen.join(',')}`);
    await page.keyboard.press('Escape'); await page.waitForSelector('.sheet', { timeout: 10000 });

    await page.goto(base + '/#/library'); await page.waitForSelector('#online-card');
    check(`${label}: internet: the library says where they come from, and how to switch on Unsplash`, /come from Openverse/.test(await text('#online-now')) && /Openverse does not endorse/.test(await text('#online-card'))
      && await page.locator('#online-card a[href="https://unsplash.com/oauth/applications"]').count() === 1);
    await press('#unsplash-form button[type=submit]');
    check(`${label}: internet: saving with no key says what to do`, /Paste the Access Key first/.test(await text('#unsplash-note')));
    await page.fill('#unsplash-form [name=key]', KEY); await press('#unsplash-form button[type=submit]');
    await page.waitForFunction(() => /come from Unsplash/.test(document.querySelector('#online-now')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
    check(`${label}: internet: a key Unsplash accepts switches it on, kept on this computer only`, /come from Unsplash/.test(await text('#online-now'))
      && JSON.parse(readFileSync(path.join(work, 'settings.json'), 'utf8')).unsplashKey === KEY && !(await page.content()).includes(KEY));
    await shot('15-internet-library');
    await press('#unsplash-remove');
    await page.waitForFunction(() => /come from Openverse/.test(document.querySelector('#online-now')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
    check(`${label}: internet: the key can be taken away`, /come from Openverse/.test(await text('#online-now')));
    check(`${label}: internet: no sideways scroll`, await sideways() <= 1);
    await page.goto(base + '/'); await page.waitForSelector('.set');
    await press('[data-random]');

    check(`${label}: nothing went wrong on the way: no script errors, failed requests or refusals`, troubles.length === 0, troubles.slice(0, 6).join(' | '));
  } catch (error) { check(`${label}: the journey ran to its end`, false, error.stack || error.message); await shot('failed').catch(() => {}); }
  finally { await browser.close(); await app.close(); rmSync(work, { recursive: true, force: true, maxRetries: 5 }); }
}

await run('desktop', { width: 1440, height: 900 }, {});
await run('phone', { width: 390, height: 844 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
console.log(`\n${passed} passed, ${failed} failed (${engine}). Pictures: ${out}`);
process.exit(failed ? 1 : 0);
