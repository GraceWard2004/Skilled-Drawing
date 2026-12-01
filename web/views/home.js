// The start page: choose what to draw and for how long, then start.
import { $, $$, api, escape, pictureUrl, toast } from '../ui.js';
import { prefs, savePrefs, practiceLog, drawnBefore, live } from '../state.js';
import { PRESETS, LIMITS, customSteps, totalSeconds, spoken, logLine, dayKey, shuffle } from '../core/session-core.js';
import { cleanSession } from '../online.js';

const count = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

export async function mount(main, { isCurrent }) {
  main.innerHTML = '<section class="page home"><p class="loading">Reading your library…</p></section>';
  const [library, online] = await Promise.all([api('/library'), api('/online').catch(() => null)]);
  if (!isCurrent()) return;
  if (!online && prefs.from === 'online') prefs.from = 'library';

  if (!library.total) {
    main.innerHTML = `<section class="page narrow">
      <h1>Your library is empty</h1>
      <p class="lead">Skilled Drawing draws from pictures you put on this computer yourself.</p>
      ${(library.notices || []).map(text => `<p class="notice">${escape(text)}</p>`).join('')}
      ${library.canEdit ? `<ol class="plain-steps">
        <li>Open the <b>Library</b> page and press <b>Add pictures</b>.</li>
        <li>Choose picture files from this computer, and name a set for them (for example <em>Figure</em>, <em>Hands</em>, <em>Objects</em>).</li>
        <li>Come back here to draw.</li>
      </ol>
      <p class="quiet">The library is an ordinary folder, <code>${escape(library.folder)}</code>: you can also put folders of pictures straight into it.</p>`
      : '<p>Pictures are added on the computer that runs the app: open its <b>Library</b> page there and press <b>Add pictures</b>.</p>'}
      <p><a class="button primary" href="#/library">Go to the library</a></p>
    </section>`;
    return;
  }

  // Choices left from last time that no longer exist are dropped quietly.
  const known = new Set(library.sets.map(s => s.id));
  prefs.sets = prefs.sets.filter(id => known.has(id));
  if (!PRESETS.some(p => p.id === prefs.rhythm) && prefs.rhythm !== 'custom') prefs.rhythm = PRESETS[0].id;

  const line = logLine(practiceLog(), dayKey(new Date()));
  // "Random" is no set of its own: it is choosing none, which mixes every set (the sets take turns, so a large one
  // does not crowd out a small one). Offered when there is more than one set to mix.
  const covers = library.sets.slice(0, 4);
  const random = library.sets.length > 1 ? `
          <button type="button" class="set random" data-random aria-pressed="false">
            <span class="set-cover mosaic n${covers.length}">${covers.map(set => `<img src="${pictureUrl(set.cover)}" alt="" loading="lazy">`).join('')}</span>
            <span class="set-name">Random</span>
            <span class="set-count">A mix of every set</span>
          </button>` : '';
  main.innerHTML = `<section class="page home">
    <header class="page-head">
      <h1>What will you draw today?</h1>
      <p class="lead">Random pictures from your library, each for a set time.${line ? ` <span class="log-line">${escape(line)}.</span>` : ''}</p>
    </header>
    ${(library.notices || []).map(text => `<p class="notice">${escape(text)}</p>`).join('')}
    <form id="start" class="start" novalidate>
      <fieldset class="step">
        <legend><span class="num" aria-hidden="true">1</span> What to draw</legend>
        <div class="sets">${random}${library.sets.map(set => `
          <button type="button" class="set" data-set="${escape(set.id)}" aria-pressed="false">
            <span class="set-cover"><img src="${pictureUrl(set.cover)}" alt="" loading="lazy" width="${set.coverWidth}" height="${set.coverHeight}"></span>
            <span class="set-name">${escape(set.title)}</span>
            <span class="set-count">${count(set.count, 'picture')}</span>
          </button>`).join('')}
        </div>
        <div class="tags" id="tags" hidden></div>
        ${online ? `<div class="online-choice">
          <p class="online-head"><b>From the internet</b> <span class="quiet">· new photographs every session, never the same twice, from ${escape(online.provider)}</span></p>
          <div class="chips" role="group" aria-label="Categories from the internet">
            <button type="button" class="chip" data-online-random aria-pressed="false">Random</button>${online.sets.map(set => `
            <button type="button" class="chip" data-online="${escape(set.id)}" aria-pressed="false">${escape(set.title)}</button>`).join('')}
          </div>
        </div>` : ''}
        <p class="hint" id="match" role="status"></p>
      </fieldset>
      <fieldset class="step">
        <legend><span class="num" aria-hidden="true">2</span> How long</legend>
        <div class="rhythms">${PRESETS.map(p => `
          <label class="rhythm"><input type="radio" name="rhythm" value="${p.id}"><span class="rhythm-name">${escape(p.label)}</span><span class="rhythm-detail">${escape(p.detail)}</span></label>`).join('')}
          <label class="rhythm own"><input type="radio" name="rhythm" value="custom"><span class="rhythm-name">My own</span>
            <span class="rhythm-detail"><input type="number" name="seconds" inputmode="numeric" min="${LIMITS.minSeconds}" max="${LIMITS.maxSeconds}" step="5" aria-label="Seconds for each picture"> s ×
            <input type="number" name="count" inputmode="numeric" min="1" max="${LIMITS.maxCount}" aria-label="Number of pictures"></span></label>
        </div>
        <p class="hint" id="sum" role="status"></p>
      </fieldset>
      <fieldset class="step">
        <legend><span class="num" aria-hidden="true">3</span> And</legend>
        <label class="check"><input type="checkbox" name="freshFirst"> Pictures I have not drawn lately come first</label>
        <label class="check"><input type="checkbox" name="sound"> A soft tick when each picture ends</label>
      </fieldset>
      <div class="start-bar">
        <button class="button primary big" type="submit" id="go">Start drawing</button>
        <span class="form-note" id="note" role="status"></span>
      </div>
    </form>
  </section>`;

  const form = $('#start', main), tagsBox = $('#tags', main);
  form.elements.rhythm.value = prefs.rhythm;
  form.elements.seconds.value = prefs.customSeconds;
  form.elements.count.value = prefs.customCount;
  form.elements.freshFirst.checked = prefs.freshFirst;
  form.elements.sound.checked = prefs.sound;

  const steps = () => {
    if (form.elements.rhythm.value !== 'custom') return PRESETS.find(p => p.id === form.elements.rhythm.value).steps;
    return customSteps(form.elements.seconds.value, form.elements.count.value);
  };

  let matchTurn = 0, matching = library.total;
  async function paint() {
    const internet = prefs.from === 'online';
    for (const button of $$('.set[data-set]', main)) button.setAttribute('aria-pressed', String(!internet && prefs.sets.includes(button.dataset.set)));
    $('[data-random]', main)?.setAttribute('aria-pressed', String(!internet && !prefs.sets.length));
    for (const chip of $$('[data-online]', main)) chip.setAttribute('aria-pressed', String(internet && prefs.onlineSets.includes(chip.dataset.online)));
    $('[data-online-random]', main)?.setAttribute('aria-pressed', String(internet && !prefs.onlineSets.length));
    // Tags are offered when one set is chosen, so that the list stays short and means one thing.
    const only = !internet && prefs.sets.length === 1 ? library.sets.find(s => s.id === prefs.sets[0]) : null;
    if (only?.tags.length) {
      prefs.tags = prefs.tags.filter(tag => only.tags.some(t => t.name === tag));
      tagsBox.hidden = false;
      tagsBox.innerHTML = `<span class="tags-label">Only:</span>` + only.tags.map(t => `<button type="button" class="chip" data-tag="${escape(t.name)}" aria-pressed="${prefs.tags.includes(t.name)}">${escape(t.name)} <span class="chip-n">${t.count}</span></button>`).join('');
    } else { prefs.tags = []; tagsBox.hidden = true; tagsBox.innerHTML = ''; }

    const plan = steps();
    $('#sum', main).textContent = `${count(plan.length, 'picture')}, ${spoken(totalSeconds(plan))} in all.`;
    if (internet) {
      ++matchTurn;
      $('#match', main).textContent = `From the internet: ${prefs.onlineSets.length ? prefs.onlineSets.join(', ') : 'every category, mixed'}. New pictures are searched for each session, and only clean ones are shown: one subject on a plain ground.`;
      return;
    }

    const mine = ++matchTurn, query = new URLSearchParams({ limit: '1' });
    for (const set of prefs.sets) query.append('set', set);
    for (const tag of prefs.tags) query.append('tag', tag);
    try {
      matching = (await api('/pictures?' + query)).total;
      if (mine !== matchTurn || !isCurrent()) return;
      $('#match', main).textContent = (prefs.sets.length ? `${count(matching, 'picture')} to draw from.` : `Random: ${count(matching, 'picture')} from every set, mixed.`) + (matching < plan.length ? ' Fewer than this rhythm asks for, so some will come round again.' : '');
    } catch { /* the count is only a hint */ }
  }

  main.addEventListener('click', event => {
    const set = event.target.closest('.set[data-set]'), tag = event.target.closest('.chip[data-tag]'), category = event.target.closest('[data-online]');
    if (event.target.closest('[data-random]')) { prefs.from = 'library'; prefs.sets = []; prefs.tags = []; savePrefs(); paint(); }
    if (set) {
      const id = set.dataset.set, now = prefs.from === 'online' ? [] : prefs.sets;
      prefs.from = 'library'; prefs.sets = now.includes(id) ? now.filter(s => s !== id) : [...now, id]; savePrefs(); paint();
    }
    if (event.target.closest('[data-online-random]')) { savePrefs({ from: 'online', onlineSets: [] }); paint(); }
    if (category) {
      const id = category.dataset.online, now = prefs.from === 'online' ? prefs.onlineSets : [];
      savePrefs({ from: 'online', onlineSets: now.includes(id) ? now.filter(s => s !== id) : [...now, id] }); paint();
    }
    if (tag) { const name = tag.dataset.tag; prefs.tags = prefs.tags.includes(name) ? prefs.tags.filter(t => t !== name) : [...prefs.tags, name]; savePrefs(); paint(); }
  });
  form.addEventListener('input', event => {
    if (['seconds', 'count'].includes(event.target.name)) form.elements.rhythm.value = 'custom';
    const custom = customSteps(form.elements.seconds.value, form.elements.count.value);
    savePrefs({ rhythm: form.elements.rhythm.value, customSeconds: custom[0].seconds, customCount: custom.length, freshFirst: form.elements.freshFirst.checked, sound: form.elements.sound.checked });
    paint();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('#go', main), note = $('#note', main), plan = steps().map(s => ({ ...s }));
    button.disabled = true; note.textContent = 'Choosing pictures…';
    try {
      const seed = String(Date.now()), internet = prefs.from === 'online' && online;
      if (internet) note.textContent = 'Looking for clean pictures on the internet…';
      // From the internet, pictures drawn before are always left out (there are always new ones), and only clean ones
      // are kept: one subject, near the middle, on a plain ground.
      const chosen = internet
        ? await cleanSession({ sets: prefs.onlineSets, count: plan.length, seed, seen: drawnBefore().filter(id => /^(unsplash|openverse)-/.test(id)),
          judged: new Set(online.sets.filter(s => s.clean).map(s => s.id)), progress: looked => { note.textContent = `Looking for clean pictures on the internet… ${looked} looked at`; } })
        : await api('/session', { method: 'POST', body: { sets: prefs.sets, tags: prefs.tags, count: plan.length, seed, avoid: prefs.freshFirst ? drawnBefore() : [] } });
      if (!chosen.pictures.length) throw new Error('No clean pictures were found just now. Try again in a moment, or choose another category.');
      if (chosen.note) toast(chosen.note);
      // A library smaller than the rhythm: the pictures come round again, in a new order each time.
      const pictures = chosen.pictures.slice();
      for (let round = 1; pictures.length < plan.length; round++) pictures.push(...shuffle(chosen.pictures, seed + round).slice(0, plan.length - pictures.length));
      live.session = { steps: plan, pictures, index: 0, remaining: plan[0].seconds, drawn: [], finished: false,
        sets: internet ? (prefs.onlineSets.length ? prefs.onlineSets.map(s => s + ' (internet)') : ['Random from the internet'])
          : prefs.sets.length ? prefs.sets.slice() : ['Random'], tools: {} };
      location.hash = '#/draw';
    } catch (error) { note.textContent = error.message; toast(error.message); button.disabled = false; }
  });

  paint();
}
