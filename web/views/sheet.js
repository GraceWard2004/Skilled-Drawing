// The sheet at the end of a session: what was drawn and for how long, and where to go next.
import { $, escape, pictureSrc, pictureAlt, creditHtml } from '../ui.js';
import { practiceLog, live } from '../state.js';
import { spoken, logLine, dayKey } from '../core/session-core.js';

export async function mount(main) {
  const session = live.session;
  if (!session || !session.finished) {
    main.innerHTML = '<section class="page narrow"><h1>Nothing drawn yet</h1><p class="lead">The sheet shows the pictures of the session you have just finished.</p><p><a class="button primary" href="#/">Choose what to draw</a></p></section>';
    return;
  }
  const drawn = session.drawn.filter(d => d && d.seconds >= 1), seconds = drawn.reduce((sum, d) => sum + d.seconds, 0);
  const left = session.steps.length - 1 - session.index + (session.remaining > 1 ? 1 : 0);
  const line = logLine(practiceLog(), dayKey(new Date()));

  main.innerHTML = `<section class="page sheet">
    <header class="page-head">
      <h1>${drawn.length ? 'Session finished' : 'Nothing drawn this time'}</h1>
      <p class="lead">${drawn.length ? `${drawn.length} picture${drawn.length === 1 ? '' : 's'}, ${escape(spoken(seconds))} of drawing.` : 'No time was spent on a picture.'}${line ? ` <span class="log-line">${escape(line)}.</span>` : ''}</p>
    </header>
    <div class="actions">
      ${session.early && left > 0 ? `<button class="button primary" type="button" id="carry-on">Carry on (${left} left)</button>` : ''}
      <a class="button${session.early && left > 0 ? '' : ' primary'}" href="#/">New session</a>
      ${drawn.length ? '<button class="button" type="button" id="again">Draw these again</button>' : ''}
    </div>
    <ul class="sheet-grid">${drawn.map(d => `
      <li class="sheet-item">
        <a class="sheet-picture" href="#/study/${encodeURIComponent(d.picture.id)}?from=done"><img src="${escape(pictureSrc(d.picture))}" alt="${escape(pictureAlt(d.picture))}" loading="lazy" width="${d.picture.width}" height="${d.picture.height}"></a>
        <span class="sheet-time">${escape(spoken(d.seconds))}</span>
        <a class="text-link" href="#/study/${encodeURIComponent(d.picture.id)}?from=done">Study</a>
        ${d.picture.online ? `<span class="sheet-credit">${creditHtml(d.picture)}</span>` : ''}
      </li>`).join('')}
    </ul>
  </section>`;

  $('#carry-on', main)?.addEventListener('click', () => {
    session.finished = false;
    if (session.remaining <= 1) { session.index += 1; session.remaining = session.steps[session.index].seconds; }
    location.hash = '#/draw';
  });
  $('#again', main)?.addEventListener('click', () => {
    // The same pictures, each for the time it had.
    const kept = session.drawn.map((d, i) => ({ d, i })).filter(({ d }) => d && d.seconds >= 1);
    const pictures = kept.map(k => k.d.picture), steps = kept.map(k => ({ ...session.steps[k.i] }));
    live.session = { steps, pictures, index: 0, remaining: steps[0].seconds, drawn: [], finished: false, sets: session.sets, tools: {} };
    location.hash = '#/draw';
  });
}
