// One picture with the study tools: the big value shapes, simple lines, colour and how to mix it, a grid.
//
// Everything is worked out in this browser from the picture itself (at a working size of 640 pixels on the long
// side). Nothing is sent anywhere. The value groups and the lines come from core/form-engine.js, the mixing
// suggestion from core/pigments.js, which says plainly that it is a rough model and not a measured match.
import { $, $$, api, escape, keep, pictureSrc, pictureAlt, creditHtml, fromElsewhere } from '../ui.js';
import * as F from '../core/form-engine.js';
import { PIGMENTS, suggestMix } from '../core/pigments.js';
import { analysisSize, sampleColour, valueOf, describeColour, mainColours, wholeParts, paintGroups, spreadTones, groupShares, greyOf } from '../core/study.js';
import { gridLines, GRIDS } from '../core/session-core.js';

const TOOLS = [['picture', 'Picture'], ['values', 'Values'], ['lines', 'Lines'], ['colour', 'Colour']];
const DEFAULTS = { tool: 'values', flip: false, grey: false, grid: 'off', cells: 6, groups: 3, simplify: 3, tones: 'picture', outlines: false, detail: 5, weight: 2, under: 'paper', subject: true };
const BACK = { draw: ['#/draw', 'Back to the session'], done: ['#/done', 'Back to the sheet'], library: ['#/library', 'Back to the library'] };
const paintName = id => PIGMENTS.find(p => p.id === id)?.name || id;
const percent = share => `${Math.round(share * 100)}%`;

export async function mount(main, { route, isCurrent }) {
  const [backTo, backLabel] = BACK[route.query.get('from')] || ['#/', 'Back to the start'];
  const set = { ...DEFAULTS, ...keep.read('study', {}) };
  if (!TOOLS.some(([id]) => id === set.tool)) set.tool = DEFAULTS.tool;
  const remember = () => keep.write('study', set);

  main.innerHTML = `<section class="study" data-tool="${set.tool}">
    <div class="study-top"><a class="text-link" href="${backTo}">← ${backLabel}</a><span class="study-name"></span></div>
    <div class="study-body">
      <div class="study-stage">
        <div class="study-frame" hidden>
          <canvas class="layer base"></canvas>
          <canvas class="layer raster"></canvas>
          <svg class="layer lines" preserveAspectRatio="none" aria-hidden="true"></svg>
          <svg class="layer grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
          <span class="marker" hidden></span>
        </div>
        <p class="study-wait" role="status">Opening the picture…</p>
      </div>
      <aside class="study-panel" aria-label="Study tools">
        <div class="tabs" role="tablist" aria-label="Study tools">${TOOLS.map(([id, label]) => `<button type="button" role="tab" id="tab-${id}" data-tool="${id}" aria-controls="panel-${id}" aria-selected="false" tabindex="-1">${label}</button>`).join('')}</div>

        <div class="panel" role="tabpanel" id="panel-picture" aria-labelledby="tab-picture" hidden>
          <p class="panel-hint">The picture as it is. Flipping it shows mistakes you have stopped seeing.</p>
          <label class="check"><input type="checkbox" data-set="flip"> Flip left to right</label>
          <label class="check"><input type="checkbox" data-set="grey"> Grey</label>
          <label class="field">Grid <select data-set="grid">${GRIDS.map(g => `<option value="${g.id}">${g.label}</option>`).join('')}</select></label>
          <label class="field" id="cells-field">Squares along the short side <input type="range" data-set="cells" min="2" max="12" step="1"><output></output></label>
        </div>

        <div class="panel" role="tabpanel" id="panel-values" aria-labelledby="tab-values" hidden>
          <p class="panel-hint">The picture gathered into a few flat tones: the big shapes of light and dark.</p>
          <div class="field"><span id="groups-label">How many values</span>
            <div class="segments" role="radiogroup" aria-labelledby="groups-label">${[2, 3, 4, 5].map(n => `<label><input type="radio" name="groups" value="${n}"><span>${n}</span></label>`).join('')}</div></div>
          <label class="field">Simplify <input type="range" data-set="simplify" min="0" max="6" step="1"><output></output></label>
          <div class="field"><span id="tones-label">Tones</span>
            <div class="segments wide" role="radiogroup" aria-labelledby="tones-label"><label><input type="radio" name="tones" value="picture"><span>As in the picture</span></label><label><input type="radio" name="tones" value="spread"><span>Dark to light</span></label></div></div>
          <label class="check"><input type="checkbox" data-set="outlines"> Outline the shapes</label>
          <ul class="shares" id="shares" aria-label="How much of the picture each value covers"></ul>
        </div>

        <div class="panel" role="tabpanel" id="panel-lines" aria-labelledby="tab-lines" hidden>
          <p class="panel-hint">The edges a drawing would start from, found from the picture’s light and dark.</p>
          <label class="field">Detail <input type="range" data-set="detail" min="1" max="10" step="1"><output></output></label>
          <label class="field">Line weight <input type="range" data-set="weight" min="1" max="5" step="1"><output></output></label>
          <div class="field"><span id="under-label">Drawn on</span>
            <div class="segments wide" role="radiogroup" aria-labelledby="under-label"><label><input type="radio" name="under" value="paper"><span>Paper</span></label><label><input type="radio" name="under" value="picture"><span>The picture, faded</span></label></div></div>
          <label class="check"><input type="checkbox" data-set="subject"> <span id="subject-label">Outline of the subject</span></label>
        </div>

        <div class="panel" role="tabpanel" id="panel-colour" aria-labelledby="tab-colour" hidden>
          <p class="panel-hint">Tap a place in the picture, or one of its main colours, to see the colour and a way to mix it.</p>
          <div class="swatches" id="main-colours" aria-label="Main colours of this picture"></div>
          <div class="picked" id="picked" hidden></div>
        </div>

        <button type="button" class="button" id="peek" hidden>Hold to see the picture</button>
        <p class="study-status" role="status" aria-live="polite"></p>
      </aside>
    </div>
  </section>`;

  const section = $('.study', main), frame = $('.study-frame', main), base = $('.base', main), raster = $('.raster', main), linesLayer = $('.lines', main), gridLayer = $('.grid', main), marker = $('.marker', main);
  const status = text => { $('.study-status', main).textContent = text; };

  /* ---------- the picture ---------- */
  let picture, an = null;
  try {
    picture = await api('/pictures/' + encodeURIComponent(route.rest));
    if (!isCurrent()) return;
    const image = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('This picture could not be opened.'));
      // A picture shown from another site is asked for so that its pixels may be read here (Unsplash allows it).
      if (fromElsewhere(picture)) i.crossOrigin = 'anonymous';
      i.src = pictureSrc(picture); });
    if (!isCurrent()) return;
    // What is shown: at most 1600 pixels on the long side. What is measured: at most 640.
    const shown = analysisSize(image.naturalWidth, image.naturalHeight, 1600), work = analysisSize(image.naturalWidth, image.naturalHeight, 640);
    base.width = shown.width; base.height = shown.height;
    base.getContext('2d').drawImage(image, 0, 0, shown.width, shown.height);
    const scratch = document.createElement('canvas'); scratch.width = work.width; scratch.height = work.height;
    const context = scratch.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, work.width, work.height);
    const rgba = context.getImageData(0, 0, work.width, work.height).data;
    an = { width: work.width, height: work.height, rgba, L: F.lightness(rgba, work.width, work.height), cache: new Map(), subject: undefined, colours: null };
    raster.width = work.width; raster.height = work.height;
    linesLayer.setAttribute('viewBox', `0 0 ${work.width} ${work.height}`);
    frame.style.setProperty('--ar', String(image.naturalWidth / image.naturalHeight));
    frame.setAttribute('role', 'img'); frame.setAttribute('aria-label', pictureAlt(picture));
    frame.hidden = false; $('.study-wait', main).hidden = true;
    if (picture.online) $('.study-name', main).innerHTML = `${escape(picture.set)} · ${creditHtml(picture)}`;
    else $('.study-name', main).textContent = [picture.set, ...picture.tags, picture.name].join(' · ');
  } catch (error) {
    if (!isCurrent()) return;
    $('.study-wait', main).textContent = error.message;
    return;
  }

  /* ---------- working things out (kept, so going back to a setting is instant) ---------- */
  const once = (key, make) => { if (!an.cache.has(key)) an.cache.set(key, make()); return an.cache.get(key); };
  const subject = () => (an.subject === undefined ? (an.subject = (() => { try { const found = F.subjectMask(an.rgba, an.width, an.height); return found.ground && found.mask ? found.mask : null; } catch { return null; } })()) : an.subject);
  const values = () => once(`values|${set.groups}|${set.simplify}`, () => {
    const found = F.valueGroups(an.L, an.width, an.height, { groups: set.groups, smoothing: set.simplify });
    return { ...found, shares: groupShares(found.labels, found.groups) };
  });
  const lines = () => once(`lines|${set.detail}`, () => {
    const keen = set.detail / 10;
    return F.cannyLines(an.L, an.width, an.height, { sigma: 2.6 - set.detail * 0.16, low: 0.06 - keen * 0.045, high: 0.15 - keen * 0.11, minLength: Math.max(5, Math.min(an.width, an.height) * 0.03) });
  });
  const outline = () => once('outline', () => { const mask = subject(); return mask ? F.silhouette(mask, an.width, an.height) : []; });

  /* ---------- drawing the layers ---------- */
  const strokeWidth = (factor = 1) => ((Math.max(an.width, an.height) / 520) * set.weight * factor).toFixed(2);
  const pathOf = (list, cls, factor) => (list.length ? `<path class="${cls}" d="${F.pathData(list)}" stroke-width="${strokeWidth(factor)}"/>` : '');

  function paint() {
    section.dataset.tool = set.tool;
    section.dataset.under = set.tool === 'lines' ? set.under : 'picture';
    frame.classList.toggle('is-flip', set.flip);
    base.classList.toggle('is-grey', set.grey);
    for (const tab of $$('[role=tab]', main)) { const on = tab.dataset.tool === set.tool; tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1; }
    for (const panel of $$('.panel', main)) panel.hidden = panel.id !== 'panel-' + set.tool;
    $('#peek', main).hidden = !(set.tool === 'values' || set.tool === 'lines');
    marker.hidden = set.tool !== 'colour' || !marker.dataset.placed;

    // the controls show the settings
    for (const input of $$('[data-set]', main)) {
      if (input.type === 'checkbox') input.checked = !!set[input.dataset.set]; else input.value = set[input.dataset.set];
      const out = input.parentElement.querySelector('output'); if (out) out.textContent = input.value;
    }
    for (const name of ['groups', 'tones', 'under']) for (const radio of $$(`input[name=${name}]`, main)) radio.checked = radio.value === String(set[name]);
    $('#cells-field', main).hidden = set.grid !== 'squares';

    const grid = gridLines(set.grid, { width: an.width, height: an.height, cells: set.cells });
    const draw = cls => grid.map(([x1, y1, x2, y2]) => `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join('');
    gridLayer.innerHTML = draw('under') + draw('over');

    const rc = raster.getContext('2d'); rc.clearRect(0, 0, raster.width, raster.height); linesLayer.innerHTML = '';
    try {
      if (set.tool === 'values') {
        const v = values(), tones = set.tones === 'spread' ? spreadTones(v.groups) : v.tones;
        rc.putImageData(new ImageData(paintGroups(v.labels, v.groups, tones, an.width, an.height), an.width, an.height), 0, 0);
        if (set.outlines) linesLayer.innerHTML = pathOf(v.outlines, 'shape', 0.6);
        $('#shares', main).innerHTML = v.shares.map((share, i) => `<li><span class="share-tone" data-tone="${escape(greyOf(tones[i]))}"></span>${i === 0 ? 'Darkest' : i === v.groups - 1 ? 'Lightest' : 'Middle'} <b>${percent(share)}</b></li>`).join('');
        for (const dot of $$('.share-tone', main)) dot.style.setProperty('background-color', dot.dataset.tone);
        status(v.groups < set.groups ? (v.groups > 1 ? `Only ${v.groups} values can be told apart in this picture.` : 'This picture is close to a single value.') : `${v.groups} values.`);
      } else if (set.tool === 'lines') {
        const found = lines(), edge = set.subject ? outline() : [];
        linesLayer.innerHTML = pathOf(found, 'line', 0.75) + pathOf(edge, 'outline', 1.3);
        const none = !subject();
        $('#subject-label', main).textContent = none ? 'Outline of the subject (none found: it needs a plain background)' : 'Outline of the subject';
        $('[data-set=subject]', main).disabled = none;
        status(`${found.length} line${found.length === 1 ? '' : 's'}${edge.length ? ', and the outline' : ''}.`);
      } else if (set.tool === 'colour') {
        if (!an.colours) {
          an.colours = mainColours(an.rgba, an.width, an.height, 6);
          $('#main-colours', main).innerHTML = an.colours.map((c, i) => `<button type="button" class="swatch" data-colour="${i}" aria-label="Main colour ${i + 1}: ${escape(describeColour(c.rgb))}, ${percent(c.share)} of the picture"><i></i><span>${percent(c.share)}</span></button>`).join('');
          $$('#main-colours .swatch i', main).forEach((dot, i) => dot.style.setProperty('background-color', an.colours[i].hex));
        }
        status('');
      } else status('');
    } catch (error) { status('This study could not be worked out for this picture.'); console.error(error); }
  }

  /* ---------- colour ---------- */
  function showColour(rgb, hex) {
    const value = valueOf(rgb), box = $('#picked', main);
    let mix = null; try { mix = suggestMix(hex); } catch { /* shown without a recipe */ }
    const parts = mix ? wholeParts(mix.recipe) : [];
    const closeness = !mix ? '' : mix.error < 6 ? 'The model gets close to this colour.' : mix.error < 15 ? 'The model gets near this colour, not onto it.' : 'This colour is outside what the small model palette can reach: take the recipe as a direction only.';
    box.hidden = false;
    box.innerHTML = `
      <div class="picked-row">
        <span class="picked-swatch" data-fill="${hex}"></span>
        <div><b>${escape(describeColour(rgb))}</b><br><span class="quiet">Value ${value.step} of 10 <span class="picked-grey" data-fill="${value.grey}"></span> · ${hex}</span></div>
      </div>
      ${mix ? `<h3>A way to mix it</h3>
      <ul class="recipe">${parts.map(p => `<li>${p.touch ? 'a touch of' : `${p.parts} part${p.parts === 1 ? '' : 's'}`} <b>${escape(paintName(p.id))}</b></li>`).join('')}</ul>
      <div class="picked-row"><span class="picked-swatch small" data-fill="${hex}"></span><span class="picked-swatch small" data-fill="${mix.hex}"></span><span class="quiet">the colour · the mix, as the model sees it</span></div>
      <p class="quiet">${closeness} This is a rough model of nine oil paints, not a measured match: mix a little, hold it against the picture, adjust.</p>` : ''}`;
    for (const el of $$('[data-fill]', box)) el.style.setProperty('background-color', el.dataset.fill);
  }
  function pickAt(clientX, clientY) {
    const box = frame.getBoundingClientRect();
    let x = (clientX - box.left) / box.width; const y = (clientY - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    if (set.flip) x = 1 - x; // the frame is mirrored on screen; the pixels are not
    const picked = sampleColour(an.rgba, an.width, an.height, x * an.width, y * an.height, Math.max(2, Math.round(Math.min(an.width, an.height) * 0.008)));
    marker.style.setProperty('left', `${x * 100}%`); marker.style.setProperty('top', `${y * 100}%`);
    marker.dataset.placed = '1'; marker.hidden = false;
    showColour(picked.rgb, picked.hex);
  }

  /* ---------- controls ---------- */
  let timer = 0;
  const later = () => { clearTimeout(timer); status('Working…'); timer = setTimeout(() => { if (isCurrent()) paint(); }, 90); };
  const onInput = event => {
    const input = event.target;
    if (input.dataset.set) set[input.dataset.set] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
    else if (input.name === 'groups') set.groups = Number(input.value);
    else if (input.name === 'tones' || input.name === 'under') set[input.name] = input.value;
    else return;
    const out = input.parentElement.querySelector('output'); if (out) out.textContent = input.value;
    remember(); later();
  };
  const onClick = event => {
    const tab = event.target.closest('[role=tab]'), swatch = event.target.closest('[data-colour]');
    if (tab) { set.tool = tab.dataset.tool; remember(); paint(); }
    else if (swatch) { const c = an.colours[Number(swatch.dataset.colour)]; marker.hidden = true; delete marker.dataset.placed; showColour(c.rgb, c.hex); }
    else if (set.tool === 'colour' && event.target.closest('.study-frame')) pickAt(event.clientX, event.clientY);
  };
  // Arrow keys move between the tabs, as in any tab list.
  const onKey = event => {
    if (!event.target.matches?.('[role=tab]') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const at = TOOLS.findIndex(([id]) => id === set.tool), next = TOOLS[(at + (event.key === 'ArrowRight' ? 1 : TOOLS.length - 1)) % TOOLS.length][0];
    set.tool = next; remember(); paint(); $(`#tab-${next}`, main).focus();
  };
  const peek = $('#peek', main), showPicture = on => section.classList.toggle('peeking', on);
  const peekDown = () => showPicture(true), peekUp = () => showPicture(false);
  const peekKey = event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); showPicture(event.type === 'keydown'); } };
  main.addEventListener('input', onInput); main.addEventListener('click', onClick); main.addEventListener('keydown', onKey);
  peek.addEventListener('pointerdown', peekDown); peek.addEventListener('keydown', peekKey); peek.addEventListener('keyup', peekKey);
  addEventListener('pointerup', peekUp); addEventListener('pointercancel', peekUp);

  paint();
  return () => { clearTimeout(timer); removeEventListener('pointerup', peekUp); removeEventListener('pointercancel', peekUp); main.removeEventListener('input', onInput); main.removeEventListener('click', onClick); main.removeEventListener('keydown', onKey); };
}
