// The library page: what pictures the app sees, set by set, and for each picture where it came from and whether it
// may be shown to other people. The pictures themselves are files in a folder on the computer; this page never
// moves or changes them.
import { $, $$, api, escape, pictureUrl, pictureAlt, toast, openDialog, RIGHTS_LABEL } from '../ui.js';

const PAGE = 60;
const count = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

export async function mount(main, { isCurrent }) {
  main.innerHTML = '<section class="page library"><p class="loading">Reading your library…</p></section>';
  let library = await api('/library');
  if (!isCurrent()) return;
  let open = null, shown = [], total = 0;

  function frame() {
    const r = library.rights, settled = r.own + r.licensed + r.open;
    main.innerHTML = `<section class="page library">
      <header class="page-head">
        <h1>Library</h1>
        <p class="lead">${library.total ? `${count(library.total, 'picture')} in ${count(library.sets.length, 'set')}.` : 'No pictures yet.'}</p>
      </header>
      <div class="card how">
        <h2>Adding pictures</h2>
        <p>Pictures are ordinary files in a folder on this computer${library.folder ? `: <code>${escape(library.folder)}</code>` : ''}. Each folder directly inside it is a <b>set</b> (Figure, Hands, Objects…); folders inside a set become <b>tags</b> (Standing, Seated…). JPEG, PNG, WebP and GIF are read.</p>
        ${library.canEdit ? '<p><button class="button" type="button" id="rescan">Look for new pictures</button> <span class="form-note" id="rescan-note" role="status"></span></p>' : '<p class="quiet">Pictures are added on the computer that holds the library.</p>'}
        ${library.problemCount ? `<details class="problems"><summary>${count(library.problemCount, 'file')} could not be read</summary><ul>${library.problems.map(p => `<li><code>${escape(p.file)}</code>: ${escape(p.why)}</li>`).join('')}</ul></details>` : ''}
      </div>
      ${library.total ? `<div class="card rights">
        <h2>May they be shown to other people?</h2>
        <p>For your own practice any picture will do. For an app that other people use, each picture needs to be yours, licensed to you, or openly licensed. ${settled === library.total ? 'Every picture here is settled.' : `<b>${count(library.total - settled, 'picture')}</b> ${library.total - settled === 1 ? 'is' : 'are'} not settled yet.`}</p>
        <ul class="rights-list">${library.rightsKinds.map(kind => `<li><b>${r[kind].toLocaleString('en')}</b> ${escape(RIGHTS_LABEL[kind])}</li>`).join('')}</ul>
      </div>
      <h2 class="section-title">Sets</h2>
      <div class="sets">${library.sets.map(set => `
        <button type="button" class="set" data-set="${escape(set.id)}" aria-pressed="false">
          <span class="set-cover"><img src="${pictureUrl(set.cover)}" alt="" loading="lazy" width="${set.coverWidth}" height="${set.coverHeight}"></span>
          <span class="set-name">${escape(set.title)}</span>
          <span class="set-count">${count(set.count, 'picture')}${set.publishable < set.count ? ` · ${set.count - set.publishable} not settled` : ''}</span>
        </button>`).join('')}
      </div>
      <div id="set-view"></div>` : ''}
    </section>`;
    if (open && library.sets.some(s => s.id === open)) showSet(open, true);
  }

  async function showSet(id, keep = false) {
    open = id;
    for (const button of $$('.set', main)) button.setAttribute('aria-pressed', String(button.dataset.set === id));
    const set = library.sets.find(s => s.id === id), view = $('#set-view', main);
    if (!keep) { shown = []; total = 0; }
    view.innerHTML = `<div class="set-head">
        <h2>${escape(set.title)}</h2>
        ${library.canEdit ? `<button type="button" class="button" data-folder="${escape(set.id)}">Details for the whole set</button>` : ''}
      </div>
      ${set.tags.length ? `<p class="quiet">Tags: ${set.tags.map(t => `${escape(t.name)} (${t.count})`).join(', ')}</p>` : ''}
      <ul class="grid" id="grid"></ul>
      <p class="more"><button type="button" class="button" id="more" hidden>Show more</button></p>`;
    if (!shown.length) await more(); else paintGrid();
  }

  async function more() {
    const page = await api(`/pictures?set=${encodeURIComponent(open)}&offset=${shown.length}&limit=${PAGE}`);
    if (!isCurrent()) return;
    shown.push(...page.pictures); total = page.total;
    paintGrid();
  }

  function paintGrid() {
    const grid = $('#grid', main);
    if (!grid) return;
    grid.innerHTML = shown.map(p => `<li><button type="button" class="tile" data-picture="${p.id}" aria-label="${escape(pictureAlt(p))}: details">
        <img src="${pictureUrl(p.id)}" alt="" loading="lazy" width="${p.width}" height="${p.height}">
        <span class="badge ${p.rights}">${escape(RIGHTS_LABEL[p.rights])}</span>
      </button></li>`).join('');
    $('#more', main).hidden = shown.length >= total;
  }

  /** The form for one picture, or for a whole folder of them. */
  async function editDetails({ picture, folder }) {
    const values = picture || library.folderDetails?.[folder] || {}, can = library.canEdit;
    const field = (name, label, hint = '') => `<label class="field">${label}<input name="${name}" maxlength="${name === 'source' ? 500 : 200}" value="${escape(values[name] || '')}" placeholder="${escape(hint)}"${can ? '' : ' readonly'}></label>`;
    const closed = openDialog(`<form method="dialog" class="details" id="details">
      <h2 id="dialog-title">${picture ? 'Picture details' : `Details for everything in “${escape(folder)}”`}</h2>
      ${picture ? `<div class="details-picture"><img src="${pictureUrl(picture.id)}" alt="${escape(pictureAlt(picture))}"></div>
        <p class="quiet">${escape(picture.file || picture.name)} · ${picture.width} × ${picture.height}</p>`
      : '<p class="quiet">What you write here holds for every picture in this folder that has nothing of its own written.</p>'}
      ${field('source', 'Where it came from', 'A web address, a book, “my own photograph”')}
      ${field('credit', 'Who made it', 'The photographer or artist')}
      <label class="field">May it be shown to other people?
        <select name="rights"${can ? '' : ' disabled'}>${library.rightsKinds.map(kind => `<option value="${kind}"${(values.rights || 'unknown') === kind ? ' selected' : ''}>${escape(RIGHTS_LABEL[kind])}</option>`).join('')}</select></label>
      ${field('licence', 'Licence or permission', 'For example: CC0, or “email from the photographer, March 2026”')}
      <label class="field">Notes<textarea name="notes" maxlength="1000" rows="2"${can ? '' : ' readonly'}>${escape(values.notes || '')}</textarea></label>
      <p class="form-note" id="details-note" role="status">${can ? '' : 'Details can be changed on the computer that holds the library.'}</p>
      <div class="actions">
        ${can ? '<button class="button primary" type="submit" value="save">Save</button>' : ''}
        <button class="button" type="submit" value="close" formnovalidate>${can ? 'Cancel' : 'Close'}</button>
        ${picture ? `<a class="text-link" href="#/study/${encodeURIComponent(picture.id)}?from=library">Study this picture</a>` : ''}
      </div>
    </form>`);
    const form = $('#details');
    form.addEventListener('submit', async event => {
      if (event.submitter?.value !== 'save') return;
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form)), note = $('#details-note');
      try {
        note.textContent = 'Saving…';
        const answer = await api('/details', { method: 'PUT', body: picture ? { target: 'picture', id: picture.id, values: data } : { target: 'folder', folder, values: data } });
        if (picture) Object.assign(shown.find(p => p.id === picture.id) || {}, answer.picture);
        else shown = []; // every picture in the folder may read differently now
        $('#dialog').close('saved');
        library = await api('/library');
        if (!isCurrent()) return;
        frame(); toast('Saved.');
      } catch (error) { note.textContent = error.message; }
    });
    await closed;
  }

  main.addEventListener('click', async event => {
    const set = event.target.closest('.set'), tile = event.target.closest('[data-picture]'), folder = event.target.closest('[data-folder]');
    try {
      if (set) await showSet(set.dataset.set);
      else if (tile) await editDetails({ picture: shown.find(p => p.id === tile.dataset.picture) });
      else if (folder) await editDetails({ folder: folder.dataset.folder });
      else if (event.target.id === 'more') await more();
      else if (event.target.id === 'rescan') {
        const note = $('#rescan-note', main); note.textContent = 'Looking…'; event.target.disabled = true;
        const before = library.total;
        await api('/rescan', { method: 'POST', body: {} });
        library = await api('/library');
        if (!isCurrent()) return;
        shown = []; frame();
        $('#rescan-note', main).textContent = library.total === before ? 'Nothing new was found.' : `${count(Math.abs(library.total - before), 'picture')} ${library.total > before ? 'added' : 'fewer than before'}.`;
      }
    } catch (error) { toast(error.message); }
  });

  frame();
}
