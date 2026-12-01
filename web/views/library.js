// The library page: what pictures the app sees, set by set, and for each picture where it came from and whether it
// may be shown to other people. The pictures themselves are files in a folder on the computer; this page never
// moves, changes or removes one. "Add pictures" puts copies of files the owner chooses into that folder.
import { $, $$, api, escape, keep, pictureUrl, pictureAlt, toast, openDialog, RIGHTS_LABEL } from '../ui.js';

const PAGE = 60, REFUSALS_SHOWN = 8;
const count = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;
const hasFiles = event => [...(event.dataTransfer?.types || [])].includes('Files');

export async function mount(main, { isCurrent }) {
  main.innerHTML = '<section class="page library"><p class="loading">Reading your library…</p></section>';
  let [library, online] = await Promise.all([api('/library'), api('/online').catch(() => null)]);
  if (!isCurrent()) return;
  let open = null, shown = [], total = 0;

  function frame() {
    const r = library.rights, settled = r.own + r.licensed + r.open;
    main.innerHTML = `<section class="page library">
      <header class="page-head">
        <h1>Library</h1>
        <p class="lead">${library.total ? `${count(library.total, 'picture')} in ${count(library.sets.length, 'set')}.` : 'No pictures yet.'}</p>
      </header>
      ${(library.notices || []).map(text => `<p class="notice">${escape(text)}</p>`).join('')}
      <div class="card how">
        <h2>Adding pictures</h2>
        ${library.canEdit ? `<p>Choose picture files that are on this computer, or drop them onto this page. A copy of each goes into your library, in the set you name.</p>
        <p><button class="button primary" type="button" id="add">Add pictures</button></p>
        <p class="quiet">The library is an ordinary folder on this computer: <code>${escape(library.folder)}</code>. Each folder directly inside it is a <b>set</b> (Figure, Hands, Objects…); folders inside a set become <b>tags</b> (Standing, Seated…). JPEG, PNG, WebP and GIF are read. If you put pictures into that folder yourself, press this afterwards:</p>
        <p class="buttons"><button class="button" type="button" id="open-folder">Open the library folder</button> <button class="button" type="button" id="rescan">Look for new pictures</button> <span class="form-note" id="rescan-note" role="status"></span></p>`
        : `<p>The library is a folder of pictures on the computer that runs the app. Each folder directly inside it is a <b>set</b> (Figure, Hands, Objects…); folders inside a set become <b>tags</b> (Standing, Seated…).</p>
        <p class="quiet">Pictures are added on the computer that holds the library.</p>`}
        ${library.problemCount ? `<details class="problems"><summary>${count(library.problemCount, 'file')} could not be read</summary><ul>${library.problems.map(p => `<li><code>${escape(p.file)}</code>: ${escape(p.why)}</li>`).join('')}</ul></details>` : ''}
      </div>
      ${online ? onlineCard() : ''}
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

  /** Pictures from the internet: where they come from now, and (on this computer) the Unsplash key. */
  function onlineCard() {
    const u = online.unsplash;
    return `<div class="card online-card" id="online-card">
      <h2>Pictures from the internet</h2>
      <p>On the Draw page, <b>From the internet</b> searches for new photographs at every session, so they never run out. Nothing is downloaded in bulk: each picture is fetched when it is shown, and named with its maker.</p>
      <p id="online-now">${u.ready ? `They come from <b>Unsplash</b>${u.from === 'start' ? ' (a key given when the app was started)' : ''}.`
        : 'They come from <b>Openverse</b> (free, no sign-up, results are mixed). Openverse does not endorse this app. For better photographs, add an Unsplash key.'}</p>
      ${online.canEdit && u.ready && u.from !== 'start' ? '<p class="buttons"><button class="button" type="button" id="unsplash-remove">Take the key away</button></p>' : ''}
      ${online.canEdit && u.from !== 'start' ? `<details class="unsplash-steps"${u.ready ? '' : ' open'}><summary>${u.ready ? 'Change the Unsplash key' : 'Switch on Unsplash (a free key)'}</summary>
        <ol class="plain-steps">
          <li>Open <a class="text-link" href="https://unsplash.com/join" target="_blank" rel="noopener noreferrer">unsplash.com/join</a> and make a free account, or log in.</li>
          <li>Open <a class="text-link" href="https://unsplash.com/oauth/applications" target="_blank" rel="noopener noreferrer">unsplash.com/oauth/applications</a> and press <b>New Application</b>. Tick the boxes to accept Unsplash’s API rules.</li>
          <li>Give it a name and a line about it, for example <i>Drawing practice</i> and <i>Timed drawing practice for my own use</i>. (Unsplash does not allow its own name in it.) Create it.</li>
          <li>On its page, under <b>Keys</b>, copy the <b>Access Key</b> (not the Secret key) and paste it here.</li>
        </ol>
        <form class="unsplash-form" id="unsplash-form" novalidate>
          <label class="field">Unsplash Access Key<input name="key" autocomplete="off" spellcheck="false" placeholder="${u.ready ? 'A key ending in …' + escape(u.ending) + ' is kept' : 'Paste the Access Key here'}"></label>
          <p class="buttons"><button class="button primary" type="submit">Save the key</button></p>
          <p class="form-note" id="unsplash-note" role="status"></p>
        </form>
        <p class="quiet">The key stays on this computer. Free keys may ask Unsplash 50 times an hour, plenty for drawing: each search brings up to 30 pictures.</p>
      </details>` : ''}
    </div>`;
  }

  async function saveKey(key) {
    const note = $('#unsplash-note', main);
    note.textContent = key ? 'Asking Unsplash…' : 'Taking the key away…';
    try {
      const answer = await api('/online/key', { method: 'PUT', body: { key } });
      online = { ...answer, canEdit: online.canEdit };
      if (!isCurrent()) return;
      frame();
      toast(key ? 'Unsplash is on.' : 'The key is gone. Pictures come from Openverse.');
    } catch (error) { note.textContent = error.message; }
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
      ${/^https?:\/\/\S+$/i.test(values.source || '') ? `<p class="field-link"><a class="text-link" href="${escape(values.source)}" target="_blank" rel="noopener noreferrer">Open ${/pinterest\./i.test(values.source) ? 'the pin on Pinterest' : 'that address'}</a></p>` : ''}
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

  /**
   * Copies of picture files the owner chose (or dropped) go into a folder of the library, one after the other.
   * The server looks at each file itself and never replaces anything; this only asks, and says what happened.
   */
  async function addPictures(first = []) {
    const remembered = keep.read('add', {}), folders = library.folders || [], limit = library.addLimit || Infinity;
    const sources = [...new Set(['Pinterest', ...(Array.isArray(remembered.sources) ? remembered.sources : [])])].slice(0, 6);
    const dialog = $('#dialog'), ending = new AbortController();
    let files = [], running = false, stop = false;
    const closed = openDialog(`<form method="dialog" class="details add" id="add-form">
      <h2 id="dialog-title">Add pictures</h2>
      <p class="quiet">Choose picture files that are on this computer. A copy of each is put into your library; your own files stay where they are.</p>
      <div class="drop" id="drop">
        <p id="chosen" role="status">Drop pictures here, or</p>
        <button type="button" class="button" id="choose">Choose pictures…</button>
        <input type="file" id="add-files" class="sr" multiple accept="image/*" tabindex="-1" aria-label="Picture files to add">
      </div>
      <label class="field">Add them to
        <select name="place">${folders.map(f => `<option value="${escape(f)}"${f === remembered.place ? ' selected' : ''}>${escape(f.split('/').join(' / '))}</option>`).join('')}
          <option value=""${folders.includes(remembered.place) ? '' : ' selected'}>A new set or folder…</option></select></label>
      <label class="field" id="new-place">Name of the new set
        <input name="folder" maxlength="200" autocomplete="off" placeholder="Figure">
        <span class="field-hint">For a folder inside a set, write both, like this: Figure/Standing</span></label>
      <label class="field">Where they came from (if you want it noted)
        <input name="source" maxlength="500" autocomplete="off" list="add-sources" placeholder="Pinterest, a book, “my own photographs”">
        <datalist id="add-sources">${sources.map(text => `<option value="${escape(text)}"></option>`).join('')}</datalist></label>
      <label class="field">May they be shown to other people?
        <select name="rights">${library.rightsKinds.map(kind => `<option value="${kind}"${kind === 'unknown' ? ' selected' : ''}>${escape(RIGHTS_LABEL[kind])}</option>`).join('')}</select></label>
      <p class="form-note" id="add-note" role="status"></p>
      <div class="actions">
        <button class="button primary" type="submit" value="add" disabled>Add</button>
        <button class="button" type="submit" value="close" formnovalidate>Cancel</button>
      </div>
    </form>`);
    const form = $('#add-form'), fields = form.elements, note = $('#add-note'), drop = $('#drop'), input = $('#add-files');
    const add = form.querySelector('[value=add]'), cancel = form.querySelector('[value=close]');

    const choose = list => {
      files = [...list];
      $('#chosen').textContent = files.length ? `${count(files.length, 'file')} chosen: ${files.slice(0, 3).map(f => f.name).join(', ')}${files.length > 3 ? ` and ${files.length - 3} more` : ''}` : 'Drop pictures here, or';
      $('#choose').textContent = files.length ? 'Choose others…' : 'Choose pictures…';
      add.disabled = !files.length; note.textContent = '';
    };
    // What the folders of a place already say about their pictures: the starting point for pictures added there.
    const saidFor = folder => folder.split('/').reduce((said, part, i, parts) => library.folderDetails?.[parts.slice(0, i + 1).join('/')]?.rights || said, 'unknown');
    let rightsChosen = false;
    const placeChanged = () => {
      $('#new-place').hidden = fields.place.value !== '';
      if (!rightsChosen) fields.rights.value = fields.place.value ? saidFor(fields.place.value) : 'unknown';
    };
    fields.rights.addEventListener('change', () => { rightsChosen = true; });
    const busy = on => {
      running = on;
      for (const field of fields) field.disabled = on && field !== cancel;
      if (!on) add.disabled = !files.length;
      cancel.textContent = on ? 'Stop' : 'Cancel';
    };
    fields.place.addEventListener('change', placeChanged); placeChanged();
    form.addEventListener('input', () => { if (!running) note.textContent = ''; });   // what was said about the last try no longer holds
    $('#choose').addEventListener('click', () => input.click());
    input.addEventListener('change', () => { if (input.files.length) choose(input.files); input.value = ''; });
    form.addEventListener('dragover', event => { if (!hasFiles(event) || running) return; event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; drop.classList.add('over'); });
    form.addEventListener('dragleave', event => { if (!form.contains(event.relatedTarget)) drop.classList.remove('over'); });
    form.addEventListener('drop', event => { drop.classList.remove('over'); if (!hasFiles(event) || running) return; event.preventDefault(); choose(event.dataTransfer.files); });
    // While files are going in, Escape and "Stop" end the run after the file in hand; they do not cut one in half.
    dialog.addEventListener('cancel', event => { if (running) { event.preventDefault(); stop = true; } }, { signal: ending.signal });
    dialog.addEventListener('close', () => { stop = true; ending.abort(); }, { signal: ending.signal });

    form.addEventListener('submit', async event => {
      if (event.submitter?.value !== 'add') { if (running) { event.preventDefault(); stop = true; note.textContent = 'Stopping after this one…'; } return; }
      event.preventDefault();
      if (running || !files.length) return;
      const folder = (fields.place.value || fields.folder.value).trim(), source = fields.source.value.trim(), rights = fields.rights.value;
      if (!folder) { note.textContent = 'Give the new set a name.'; fields.folder.focus(); return; }
      busy(true); stop = false;
      const result = { added: 0, same: 0, refused: [], unnoted: 0, folder: '', trouble: '', tried: 0 };
      for (const file of files) {
        if (stop) break;
        note.textContent = `Adding ${result.tried + 1} of ${files.length}…`;
        let bytes, answer;
        if (file.size > limit) { result.tried++; result.refused.push({ name: file.name, why: `larger than ${Math.round(limit / 1048576)} MB` }); continue; }
        try { bytes = await file.arrayBuffer(); }
        catch { result.tried++; result.refused.push({ name: file.name, why: 'it could not be opened (a folder cannot be added: open it and choose the pictures inside)' }); continue; }
        try { answer = await api('/pictures?' + new URLSearchParams({ folder, name: file.name, source, rights }), { method: 'POST', bytes }); }
        catch (error) { result.trouble = error.message; break; }
        if (answer.status === 'unusable') { result.trouble = answer.why; result.unusable = true; break; }
        result.tried++;
        if (answer.status === 'added') { result.added++; result.folder = answer.folder; if (answer.noted === false) result.unnoted++; }
        else if (answer.status === 'same') { result.same++; result.folder ||= answer.folder; }
        else result.refused.push({ name: file.name, why: answer.why || 'it was not taken' });
      }
      // The place itself cannot be used, and nothing has gone in: back to the form, to put it right.
      if (result.unusable && !result.tried && dialog.open) {
        busy(false); note.textContent = result.trouble;
        if (!fields.place.value) fields.folder.focus();
        return;
      }
      await finish(result, files.length - result.tried, { folder, source });
    });

    /** Reads the library again so the new pictures show, then says what happened. */
    async function finish(result, left, asked) {
      const place = result.folder || asked.folder;
      if (result.added) {
        keep.write('add', { place, sources: [...new Set([asked.source, ...sources].filter(text => text && text !== 'Pinterest'))].slice(0, 5) });
        try {
          await api('/rescan', { method: 'POST', body: {} });
          library = await api('/library');
          if (isCurrent()) { open = place.split('/')[0]; shown = []; frame(); }
        } catch (error) { result.trouble ||= error.message; }
      }
      const head = result.added ? `${count(result.added, 'picture')} added to “${place}”` : 'No pictures were added';
      if (!dialog.open || !form.isConnected) { toast(`${head}.`); return; }
      const one = result.same === 1, lines = [];
      if (result.same) lines.push(`<li>${count(result.same, 'picture')} ${one ? 'was' : 'were'} already there, and ${one ? 'was' : 'were'} left as ${one ? 'it is' : 'they are'}.</li>`);
      if (result.refused.length) lines.push(`<li>${count(result.refused.length, 'file')} could not be added:<ul>${result.refused.slice(0, REFUSALS_SHOWN).map(r => `<li><code>${escape(r.name)}</code>: ${escape(r.why)}</li>`).join('')}${result.refused.length > REFUSALS_SHOWN ? `<li>and ${result.refused.length - REFUSALS_SHOWN} more</li>` : ''}</ul></li>`);
      if (result.unnoted) lines.push(`<li>Where they came from could not be written down for ${count(result.unnoted, 'picture')}. You can write it on the picture’s own details.</li>`);
      if (result.trouble) lines.push(`<li>${escape(result.trouble)}</li>`);
      if (left > 0) lines.push(`<li>${count(left, 'file')} ${left === 1 ? 'was' : 'were'} not tried.</li>`);
      form.innerHTML = `<h2 id="dialog-title">${escape(head)}</h2>
        ${lines.length ? `<ul class="add-result">${lines.join('')}</ul>` : ''}
        ${result.added ? '<p class="quiet">Your own files are still where they were. These are copies.</p>' : ''}
        <div class="actions">
          <button class="button primary" type="submit" value="close">Done</button>
          <button class="button" type="button" id="add-more">Add more</button>
        </div>`;
      running = false;
      form.querySelector('[value=close]').focus();
      $('#add-more').addEventListener('click', () => { ending.abort(); addPictures().catch(error => toast(error.message)); });
    }

    if (first.length) choose(first);
    await closed;
  }

  // Picture files let go anywhere on this page open the same form, already holding them.
  main.addEventListener('dragover', event => { if (library.canEdit && hasFiles(event)) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } });
  main.addEventListener('drop', event => {
    if (!library.canEdit || !hasFiles(event)) return;
    event.preventDefault();
    addPictures(event.dataTransfer.files).catch(error => toast(error.message));
  });

  main.addEventListener('submit', event => {
    if (event.target.id !== 'unsplash-form') return;
    event.preventDefault();
    const key = event.target.elements.key.value.trim();
    if (!key) { $('#unsplash-note', main).textContent = 'Paste the Access Key first.'; return; }
    saveKey(key);
  });

  main.addEventListener('click', async event => {
    const set = event.target.closest('.set'), tile = event.target.closest('[data-picture]'), folder = event.target.closest('[data-folder]');
    try {
      if (set) await showSet(set.dataset.set);
      else if (event.target.id === 'add') await addPictures();
      else if (tile) await editDetails({ picture: shown.find(p => p.id === tile.dataset.picture) });
      else if (folder) await editDetails({ folder: folder.dataset.folder });
      else if (event.target.id === 'more') await more();
      else if (event.target.id === 'unsplash-remove') await saveKey('');
      else if (event.target.id === 'open-folder') {
        const answer = await api('/open-folder', { method: 'POST', body: {} });
        $('#rescan-note', main).textContent = answer.opened ? 'The folder opens in a window of its own.' : `It could not be opened from here. The folder is ${answer.folder}`;
      }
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
