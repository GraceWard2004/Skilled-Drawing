// The drawing session: one picture at a time, each for its set time.
//
// Keys: space pause · ← → back and skip · F flip · G grey · B squint (blur) · V values · D grid · I name · T tick
//       S full screen · Esc finish. On a touch screen a tap on the picture hides and shows the controls, and a
//       sideways swipe goes back or on.
import { $, $$, escape, pictureSrc, pictureAlt, creditHtml } from '../ui.js';
import { prefs, savePrefs, recordSession, live } from '../state.js';
import { clock, spoken, gridLines, GRIDS } from '../core/session-core.js';

const VALUES = [0, 2, 3, 5];
const GROUNDS = ['grey', 'white', 'black'];
const IDLE_AFTER = 3200;

export async function mount(main, { isCurrent }) {
  const session = live.session;
  if (!session) {
    main.innerHTML = '<section class="page narrow"><h1>No session is running</h1><p class="lead">A session ends when the page is reloaded or closed.</p><p><a class="button primary" href="#/">Choose what to draw</a></p></section>';
    return;
  }
  if (session.finished) { location.replace('#/done'); return; }

  const tools = Object.assign({ flip: false, grey: false, squint: false, values: 0, grid: 'off', info: false, more: false }, session.tools);
  session.tools = tools;

  main.innerHTML = `<div class="stage" data-ground="${escape(prefs.ground)}" role="region" aria-label="Drawing session" tabindex="-1">
    <div class="stage-top">
      <span class="stage-count"></span>
      <span class="stage-credit" hidden></span>
      <span class="stage-clock" role="timer" aria-live="off"><span class="stage-paused" hidden>Paused</span><span class="stage-time">0:00</span></span>
    </div>
    <div class="stage-progress" aria-hidden="true"><i></i></div>
    <div class="stage-ground">
      <div class="frame" hidden><img alt="" draggable="false"><svg class="frame-grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg></div>
      <p class="stage-wait" role="status">Opening the picture…</p>
    </div>
    <p class="stage-caption" hidden></p>
    <div class="stage-bar" role="toolbar" aria-label="Session controls">
      <div class="bar-extra" id="bar-more" hidden>
        <button type="button" data-act="study" aria-label="Pause and study this picture">Study this</button>
        <button type="button" data-act="info" aria-pressed="false" aria-label="Show which picture this is (I)">Name</button>
        <button type="button" data-act="ground" aria-label="Background: grey">Ground</button>
        <button type="button" data-act="sound" aria-pressed="false" aria-label="A soft tick when each picture ends (T)">Tick</button>
        <button type="button" data-act="full" aria-label="Full screen (S)">Full screen</button>
      </div>
      <div class="bar-row">
        <div class="bar-main">
          <button type="button" data-act="back" aria-label="Previous picture (left arrow)">Back</button>
          <button type="button" data-act="pause" aria-pressed="false" aria-label="Pause (space)">Pause</button>
          <button type="button" data-act="skip" aria-label="Next picture (right arrow)">Skip</button>
        </div>
        <div class="bar-tools">
          <button type="button" data-act="flip" aria-pressed="false" aria-label="Flip left to right (F)">Flip</button>
          <button type="button" data-act="grey" aria-pressed="false" aria-label="Grey (G)">Grey</button>
          <button type="button" data-act="squint" aria-pressed="false" aria-label="Squint: blur the picture (B)">Squint</button>
          <button type="button" data-act="values" aria-pressed="false" aria-label="Values: off (V)">Values</button>
          <button type="button" data-act="grid" aria-pressed="false" aria-label="Grid: off (D)">Grid</button>
        </div>
        <div class="bar-end">
          <button type="button" data-act="more" aria-expanded="false" aria-controls="bar-more" aria-label="More controls">More</button>
          <button type="button" data-act="finish" class="strong" aria-label="Finish the session (Escape)">Finish</button>
        </div>
      </div>
    </div>
    <p class="sr" role="status" aria-live="polite"></p>
  </div>`;

  const stage = $('.stage', main), frame = $('.frame', stage), img = $('img', frame), gridLayer = $('.frame-grid', frame), wait = $('.stage-wait', stage);
  const timeEl = $('.stage-time', stage), pausedEl = $('.stage-paused', stage), progress = $('.stage-progress i', stage), say = $('.sr', stage);
  const button = act => $(`[data-act=${act}]`, stage);
  if (!document.fullscreenEnabled) button('full').hidden = true;
  document.documentElement.classList.add('in-session');
  stage.focus({ preventScroll: true });

  let running = false, paused = false, last = performance.now(), timer = 0, idleTimer = 0, turn = 0, wake = null, audio = null, ended = false;
  const step = () => session.steps[session.index], picture = () => session.pictures[session.index];
  const drawnEntry = () => (session.drawn[session.index] ??= { picture: picture(), seconds: 0 });

  /* ---------- what the picture looks like ---------- */
  function paintTools() {
    frame.classList.toggle('is-flip', tools.flip);
    frame.classList.toggle('is-grey', tools.grey);
    frame.classList.toggle('is-squint', tools.squint);
    frame.dataset.values = String(tools.values);
    for (const act of ['flip', 'grey', 'squint']) button(act).setAttribute('aria-pressed', String(tools[act]));
    const values = button('values');
    values.setAttribute('aria-pressed', String(tools.values > 0));
    values.textContent = tools.values ? `${tools.values} values` : 'Values';
    values.setAttribute('aria-label', `Values: ${tools.values ? tools.values + ' flat tones' : 'off'} (V)`);

    const grid = GRIDS.find(g => g.id === tools.grid) || GRIDS[0], lines = gridLines(grid.id, { width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    const draw = cls => lines.map(([x1, y1, x2, y2]) => `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join('');
    gridLayer.innerHTML = draw('under') + draw('over');
    button('grid').setAttribute('aria-pressed', String(grid.id !== 'off'));
    button('grid').textContent = grid.id === 'off' ? 'Grid' : grid.label;
    button('grid').setAttribute('aria-label', `Grid: ${grid.label.toLowerCase()} (D)`);

    const caption = $('.stage-caption', stage), p = picture(), credit = $('.stage-credit', stage);
    // A picture from the internet always names its maker and where it is from (its source asks for that).
    const said = creditHtml(p);
    if (credit.dataset.for !== p?.id) { credit.innerHTML = said; credit.dataset.for = p?.id || ''; }
    credit.hidden = !said;
    caption.hidden = !tools.info || !p;
    if (p) caption.textContent = [p.set, ...p.tags, p.name].join(' · ') + (p.credit ? ` · ${p.credit}` : '');
    button('info').setAttribute('aria-pressed', String(tools.info));
    button('sound').setAttribute('aria-pressed', String(!!prefs.sound));
    stage.dataset.ground = prefs.ground;
    button('ground').setAttribute('aria-label', `Background: ${prefs.ground}`);
    button('more').setAttribute('aria-expanded', String(tools.more));
    $('#bar-more', stage).hidden = !tools.more;
    stage.classList.toggle('more-open', tools.more);
  }

  /* ---------- time ---------- */
  const paintTime = () => {
    timeEl.textContent = clock(session.remaining);
    progress.style.setProperty('--done', String(Math.max(0, Math.min(1, 1 - session.remaining / (step()?.seconds || 1)))));
  };
  function tickSound(last) {
    if (!prefs.sound) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume?.();
      const at = audio.currentTime, tone = audio.createOscillator(), gain = audio.createGain();
      tone.type = 'sine'; tone.frequency.value = last ? 392 : 587;
      gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.09, at + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
      tone.connect(gain).connect(audio.destination); tone.start(at); tone.stop(at + 0.45);
    } catch { /* no sound on this device */ }
  }
  async function keepAwake() {
    try {
      if (navigator.wakeLock && !wake && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
    } catch { wake = null; }
  }
  function update() {
    const now = performance.now(), passed = (now - last) / 1000;
    last = now;
    if (!running) return;
    session.remaining -= passed;
    drawnEntry().seconds += passed;
    if (session.remaining <= 0) { tickSound(session.index === session.steps.length - 1); show(session.index + 1); return; }
    paintTime();
  }

  /* ---------- moving through the pictures ---------- */
  const load = p => new Promise(done => { const probe = new Image(); probe.onload = () => done(true); probe.onerror = () => done(false); probe.src = pictureSrc(p); });

  async function show(index, { keepTime = false } = {}) {
    const mine = ++turn;
    clearInterval(timer); running = false;
    if (index >= session.steps.length) return finish();
    session.index = Math.max(0, index);
    if (!keepTime) session.remaining = step().seconds;
    $('.stage-count', stage).textContent = `${session.index + 1} of ${session.steps.length}`;
    const p = picture(), ok = await load(p);
    if (mine !== turn || ended || !isCurrent()) return;
    if (!ok) {
      // The file has gone since the library was read: leave it out and carry on.
      session.pictures.splice(session.index, 1); session.steps.splice(session.index, 1); session.drawn.splice(session.index, 1);
      return session.steps.length ? show(Math.min(session.index, session.steps.length - 1)) : finish();
    }
    img.src = pictureSrc(p);
    img.alt = `${pictureAlt(p)}. Picture ${session.index + 1} of ${session.steps.length}.`;
    frame.style.setProperty('--ar', String(p.width / p.height));
    frame.hidden = false; wait.hidden = true;
    tools.info = false;
    drawnEntry();
    paintTools(); paintTime();
    last = performance.now(); running = !paused;
    timer = setInterval(update, 200);
    say.textContent = `Picture ${session.index + 1} of ${session.steps.length}, ${spoken(step().seconds)}.`;
    const next = session.pictures[session.index + 1];
    if (next) load(next); // fetched now, so the change is instant
  }

  function pause(on = !paused) {
    paused = on; running = !on && !frame.hidden; last = performance.now();
    const b = button('pause');
    b.textContent = on ? 'Resume' : 'Pause'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', (on ? 'Resume' : 'Pause') + ' (space)');
    pausedEl.hidden = !on; stage.classList.toggle('is-paused', on);
    poke();
  }

  function finish() {
    if (ended) return;
    ended = true; clearInterval(timer); running = false;
    const drawn = session.drawn.filter(d => d && d.seconds >= 1);
    session.finished = true;
    session.early = session.index < session.steps.length - 1 || session.remaining > 1;
    // Only what is new since this session was last written down (a session can be carried on after finishing early).
    const seconds = drawn.reduce((sum, d) => sum + d.seconds - (d.loggedSeconds || 0), 0);
    if (seconds >= 1) recordSession({ seconds, pictures: drawn.filter(d => !d.loggedSeconds).map(d => d.picture), sets: session.sets });
    for (const d of drawn) d.loggedSeconds = d.seconds;
    location.hash = '#/done';
  }

  /* ---------- controls: they fade while you draw and return on any movement ---------- */
  const poke = () => { stage.classList.remove('idle'); clearTimeout(idleTimer); if (!paused) idleTimer = setTimeout(() => stage.classList.add('idle'), IDLE_AFTER); };
  const cycle = (list, current) => list[(list.indexOf(current) + 1) % list.length];

  function act(name) {
    if (name === 'back') { if (session.index === 0) { session.remaining = step().seconds; paintTime(); } else show(session.index - 1); }
    else if (name === 'skip') show(session.index + 1);
    else if (name === 'pause') pause();
    else if (name === 'flip' || name === 'grey' || name === 'squint' || name === 'info' || name === 'more') tools[name] = !tools[name];
    else if (name === 'values') tools.values = cycle(VALUES, tools.values);
    else if (name === 'grid') tools.grid = cycle(GRIDS.map(g => g.id), tools.grid);
    else if (name === 'ground') savePrefs({ ground: cycle(GROUNDS, prefs.ground) });
    else if (name === 'sound') { savePrefs({ sound: !prefs.sound }); if (prefs.sound) tickSound(false); }
    else if (name === 'full') { try { if (document.fullscreenElement) document.exitFullscreen(); else stage.requestFullscreen?.(); } catch { /* not allowed here */ } }
    else if (name === 'study') { pause(true); location.hash = `#/study/${encodeURIComponent(picture().id)}?from=draw`; return; }
    else if (name === 'finish') return finish();
    paintTools(); poke();
  }

  let wasIdle = false, swipeX = null, swipeY = 0;
  const onPointerDown = () => { wasIdle = stage.classList.contains('idle'); poke(); };
  const onClick = event => {
    const b = event.target.closest('[data-act]');
    if (b) return act(b.dataset.act);
    if (event.target.closest('.stage-bar')) return;
    // Touch screens have no "move the mouse": a tap on the picture hides the controls, the next tap brings them back.
    if (!wasIdle && matchMedia('(hover: none)').matches) { clearTimeout(idleTimer); stage.classList.add('idle'); }
  };
  const onTouchStart = event => { if (event.touches.length === 1 && !event.target.closest('.stage-bar')) { swipeX = event.touches[0].clientX; swipeY = event.touches[0].clientY; } else swipeX = null; };
  const onTouchEnd = event => {
    if (swipeX == null) return;
    const t = event.changedTouches[0], dx = t.clientX - swipeX, dy = t.clientY - swipeY; swipeX = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { act(dx < 0 ? 'skip' : 'back'); }
  };
  const KEYS = { ' ': 'pause', ArrowLeft: 'back', ArrowRight: 'skip', f: 'flip', g: 'grey', b: 'squint', v: 'values', d: 'grid', i: 'info', t: 'sound', s: 'full', Escape: 'finish' };
  const onKey = event => {
    if (event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
    const name = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!name) return;
    // Space and Enter on a focused button already press it.
    if (event.key === ' ' && event.target.closest('button')) return;
    event.preventDefault(); act(name);
  };
  const onVisible = () => { if (document.visibilityState === 'visible') { last = performance.now(); keepAwake(); } };

  stage.addEventListener('pointerdown', onPointerDown, true);
  stage.addEventListener('pointermove', poke);
  stage.addEventListener('click', onClick);
  stage.addEventListener('touchstart', onTouchStart, { passive: true });
  stage.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisible);

  keepAwake();
  await show(session.index, { keepTime: true });
  poke();

  return () => {
    ended = true; clearInterval(timer); clearTimeout(idleTimer);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisible);
    document.documentElement.classList.remove('in-session');
    try { wake?.release(); } catch { /* already released */ }
    try { audio?.close(); } catch { /* already closed */ }
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* not in full screen */ }
  };
}
