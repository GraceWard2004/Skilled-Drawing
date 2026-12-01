// The about page: what the app does, what its tools can and cannot tell you, and what it keeps where.
import { api, escape } from '../ui.js';
import { PIGMENTS } from '../core/pigments.js';
import { practiceLog } from '../state.js';
import { totals, spoken } from '../core/session-core.js';

export async function mount(main, { isCurrent }) {
  const health = await api('/health').catch(() => null);
  if (!isCurrent()) return;
  const done = totals(practiceLog());
  main.innerHTML = `<section class="page narrow about">
    <header class="page-head"><h1>About Skilled Drawing</h1>
      <p class="lead">Practice for the hand and the eye: random pictures from your own library, each for a set time, and tools for looking harder at any one of them.</p></header>

    <h2>A session</h2>
    <p>Choose one or more sets, choose a rhythm, start. Each picture stays for its time and then gives way to the next. At the end a sheet shows what you drew and for how long.</p>
    <dl class="keys">
      <dt><kbd>Space</kbd></dt><dd>pause and resume</dd>
      <dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>back and skip (or swipe sideways)</dd>
      <dt><kbd>F</kbd></dt><dd>flip left to right</dd>
      <dt><kbd>G</kbd></dt><dd>grey</dd>
      <dt><kbd>B</kbd></dt><dd>squint: blur the picture</dd>
      <dt><kbd>V</kbd></dt><dd>values: two, three or five flat tones</dd>
      <dt><kbd>D</kbd></dt><dd>grid</dd>
      <dt><kbd>I</kbd></dt><dd>which picture this is</dd>
      <dt><kbd>T</kbd></dt><dd>a soft tick when each picture ends</dd>
      <dt><kbd>S</kbd></dt><dd>full screen</dd>
      <dt><kbd>Esc</kbd></dt><dd>finish</dd>
    </dl>
    <p>The controls fade while you draw. Move the mouse, or tap the picture, to bring them back.</p>

    <h2>The study tools, and what they are not</h2>
    <p><b>Values</b> gathers the picture into a few flat tones, and <b>Lines</b> finds the edges a drawing would start from. Both are read from the picture’s light and dark alone. They do not know what the picture shows, so a shadow edge and the edge of a form look the same to them.</p>
    <p><b>Colour</b> tells you the colour at a place, how light it is on a scale of ten, and a way to mix it from these nine oil paints: ${PIGMENTS.map(p => escape(p.name)).join(', ')}. The mixing is a rough model made for study. It is not measured from real paint, and a screen does not show paint as paint looks. Use it as a direction: mix a little, hold it against the picture, adjust.</p>

    <h2>What is kept, and where</h2>
    <p>Your pictures are files in a folder on your computer. The app reads them and never changes, moves or removes one. <b>Add pictures</b> on the <a href="#/library">Library</a> page puts copies of files you choose into that folder; your own files stay where they are. What you write about a picture (where it came from, who made it) is kept beside them in <code>details.json</code>.</p>
    <p><b>From the internet</b> searches Unsplash (once you add a free key on the <a href="#/library">Library</a> page) or else Openverse for new photographs at every session. Each picture is fetched when it is shown and not kept, and it names its maker. Openverse does not endorse this app. The Unsplash key stays on this computer.</p>
    <p>Your choices, your practice log and the list of pictures you drew lately are kept in this browser, on this device. Nothing is sent anywhere, and there are no accounts.${done.sessions ? ` So far on this device: ${done.sessions} session${done.sessions === 1 ? '' : 's'}, ${done.pictures} picture${done.pictures === 1 ? '' : 's'}, ${escape(spoken(done.seconds))}.` : ''}</p>

    <h2>Other people’s pictures</h2>
    <p>A picture found on the web belongs to whoever made it. Drawing from it for your own practice is one thing; putting it in an app that other people use is another, and needs the maker’s permission or an open licence. The <a href="#/library">Library</a> page keeps count of which pictures are settled.</p>
    <p>The app does not fetch pictures from Pinterest or any other site: those sites’ rules do not allow collecting by a program. Save a picture with the site’s own download button, then add the file.</p>

    <p class="quiet">Skilled Drawing ${escape(health?.version || '')}</p>
  </section>`;
}
