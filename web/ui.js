// Small helpers every page uses: finding elements, safe text, talking to the server, remembering things on this device.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Text made safe to place inside HTML. Everything that comes from a file name or from typed details goes through this. */
export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Asks the server. Resolves with the answer; rejects with an Error whose message is the server's own plain sentence.
 * `body` is sent as JSON; `bytes` (a file's contents) are sent as they are.
 */
export async function api(path, { method = 'GET', body, bytes } = {}) {
  let response;
  try {
    response = await fetch('/api' + path, bytes ? { method, headers: { 'Content-Type': 'application/octet-stream' }, body: bytes }
      : { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch { throw Object.assign(new Error('The app on your computer is not answering. Is its window still open?'), { unreachable: true }); }
  let data;
  try { data = await response.json(); } catch { throw new Error('The answer did not arrive in full. Try again.'); }
  if (!response.ok) throw Object.assign(new Error(data.error || 'That did not work. Try again.'), { status: response.status });
  return data;
}

/** Things remembered in this browser only. A browser that refuses storage (private windows do) simply forgets. */
export const keep = {
  read(key, fallback) { try { const text = localStorage.getItem('skilled.' + key); return text === null ? fallback : JSON.parse(text); } catch { return fallback; } },
  write(key, value) { try { localStorage.setItem('skilled.' + key, JSON.stringify(value)); } catch { /* forgotten when the page closes */ } },
  text(key) { try { return localStorage.getItem('skilled.' + key); } catch { return null; } },
};

let toastTimer = 0;
export function toast(message) {
  const box = $('#toast');
  if (!box) return;
  box.textContent = message;
  box.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('visible'), 4200);
}

/** The address of a picture file. */
export const pictureUrl = id => '/pictures/' + encodeURIComponent(id);

/** Where a picture is shown from: its file in the library, or for a picture from the internet the address it came with. */
export const pictureSrc = picture => picture.src || pictureUrl(picture.id);

/** A picture shown from another site (Unsplash): the study tools must ask for it in the way that lets them read it. */
export const fromElsewhere = picture => /^https?:\/\//.test(picture?.src || '');

/** What a screen reader says for a picture: its place and file name, or for one from the internet its title and maker. */
export const pictureAlt = picture => picture.online ? `${picture.set}: ${picture.name}, by ${picture.credit}`
  : `${[picture.set, ...(picture.tags || [])].join(', ')}: ${picture.name}`;

/**
 * The credit a picture from the internet carries wherever it is shown, as its source asks: Unsplash wants the
 * photographer and Unsplash named, with links; Openverse's pictures name the work, its maker and its licence.
 */
export function creditHtml(picture) {
  if (!picture?.online) return '';
  const link = (href, text) => (/^https?:\/\//.test(href || '') ? `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(text)}</a>` : escape(text));
  if (picture.provider === 'Unsplash') return `Photo by ${link(picture.creditUrl, picture.credit)} on ${link(picture.providerUrl, 'Unsplash')}`;
  return `${link(picture.sourceUrl, '“' + picture.name + '”')} by ${link(picture.creditUrl, picture.credit)}, ${link(picture.licenceUrl, picture.licence)}, via ${link(picture.providerUrl, 'Openverse')}`;
}

export const RIGHTS_LABEL = {
  own: 'My own picture',
  licensed: 'Licensed or permitted',
  open: 'Open licence or public domain',
  unknown: 'Not settled yet',
};

/** Opens the page's one dialog with this content; resolves when it closes. */
export function openDialog(html) {
  const dialog = $('#dialog');
  dialog.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true }));
}
