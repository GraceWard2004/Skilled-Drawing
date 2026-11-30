// The page shell: which page is showing (the part of the address after #), and the bits every page shares.
//
//   #/                the start page: choose what to draw and for how long
//   #/draw            the session in progress
//   #/done            the sheet at the end of a session
//   #/study/<id>      one picture with the study tools
//   #/library         the picture library and where each picture came from
//   #/about           how the app works and what it keeps
import { $, $$ } from './ui.js';
import { valueSteps } from './core/session-core.js';

const pages = {
  '': () => import('./views/home.js'),
  draw: () => import('./views/session.js'),
  done: () => import('./views/sheet.js'),
  study: () => import('./views/study.js'),
  library: () => import('./views/library.js'),
  about: () => import('./views/about.js'),
};
const NAV = { '': 'draw', draw: 'draw', done: 'draw', study: 'draw', library: 'library', about: 'about' };

/** "#/study/p123?from=draw" → { name: 'study', rest: 'p123', query: URLSearchParams } */
export function currentRoute() {
  const [pathPart, queryPart = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [name = '', ...rest] = pathPart.split('/');
  return { name: name in pages ? name : '', rest: decodeURIComponent(rest.join('/')), query: new URLSearchParams(queryPart) };
}

export const go = address => { if (location.hash === address) render(); else location.hash = address; };

let leave = null, turn = 0;
async function render() {
  const mine = ++turn, route = currentRoute(), main = $('#main');
  try { leave?.(); } catch { /* a page that fails to tidy up must not block the next one */ }
  leave = null;
  document.body.dataset.route = route.name || 'home';
  for (const link of $$('[data-nav]')) { if (link.dataset.nav === NAV[route.name]) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); }
  $('#dialog').open && $('#dialog').close();
  try {
    const page = await pages[route.name]();
    if (mine !== turn) return;
    // Every page gets an element of its own, so whatever it listens for goes away with it.
    const view = document.createElement('div');
    view.className = 'view';
    main.replaceChildren(view);
    window.scrollTo(0, 0);
    leave = (await page.mount(view, { route, isCurrent: () => mine === turn })) || null;
    if (mine !== turn) { try { leave?.(); } catch { /* as above */ } leave = null; }
  } catch (error) {
    if (mine !== turn) return;
    console.error(error);
    main.innerHTML = '<section class="page narrow"><h1>This page could not open</h1><p class="lead"></p><p><a class="button" href="#/">Back to the start</a></p></section>';
    $('.lead', main).textContent = error.message || 'Something went wrong.';
  }
}

/** Flat-tone filters for the session's quick value view: "values-2" is black and white, "values-3" adds a middle grey, and so on. */
function buildFilters() {
  const grey = '0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0';
  $('#filters').innerHTML = [2, 3, 5].map(levels => {
    const table = valueSteps(levels).join(' ');
    return `<filter id="values-${levels}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${grey}"/><feComponentTransfer><feFuncR type="discrete" tableValues="${table}"/><feFuncG type="discrete" tableValues="${table}"/><feFuncB type="discrete" tableValues="${table}"/></feComponentTransfer></filter>`;
  }).join('');
}

// A file let go anywhere but a place made for it would otherwise replace the app with that file, session and all.
for (const kind of ['dragover', 'drop']) {
  addEventListener(kind, event => {
    if (event.defaultPrevented || ![...(event.dataTransfer?.types || [])].includes('Files')) return;
    event.preventDefault();
    if (kind === 'dragover') event.dataTransfer.dropEffect = 'none';
  });
}

buildFilters();
addEventListener('hashchange', render);
render();
