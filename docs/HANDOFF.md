# Hand-off: where Skilled Drawing stands

*Written 29 November 2026, brought up to date 30 November 2026 at version 0.2.0, for whoever continues this
work, person or assistant. Read this first, then [CONCEPT.md](CONCEPT.md). Keep this page true: change it when
the facts change.*

## In one paragraph

The owner asked for a new app, separate from The Artist's Archive, built around timed drawing from random
reference pictures plus study tools (values, simple lines, colour mixing). It is for artists who want to get
better at drawing. Its pictures are not a museum catalogue but a better-organised library of figures and objects
gathered by the owner, from Pinterest and other sites among others. The request was to fill the repository
with the basic idea, to be honed in another chat. This is that: a small app that runs, with the core loop
working end to end, and the questions that are still open written down.

On 30 November the owner asked for all the pins of a Pinterest profile to be added to the app. A program may
not collect them (decision 12 has what was checked). What was built instead is **Add pictures**: the owner saves
pins with Pinterest's own download button and the app takes the saved files in, a batch at a time. Whether that
is quick enough in practice is a question for the owner.

**This repository is public.** Anything committed here can be seen by anyone. See decision 10.

## How to work on this

The app has to suit someone who is not a programmer: it starts with a double-click on Windows, phones matter
(an iPhone in particular), and every step asked of the owner is explained in plain language first.

These rules were given for The Artist's Archive. Nothing suggests they stop here, so they stand until the owner
says otherwise:

- **Spend no money.** No purchases, subscriptions, trials, paid services or payment details. No accounts are
  created on the owner's behalf; say so when a sign-up would be needed.
- **Truth before completeness.** Never report something as tested if it was not. Do not call unfinished work finished.
- **The owner's pictures and notes are not replaceable.** Before anything that could lose them, make a copy.
  Checks use made-up pictures and a temporary library, never the real one.
- **Nothing is published without the owner's say.**
- Keep personal details and the project out of requests to outside services.

One line stood in this list until 30 November 2026 that was not the owner's for this app: "respect sites' terms,
no scraping". It was written in the Archive's brief, for museum sources, and was carried over here without the
owner being asked. The owner has said it is not a rule of theirs. Taking it out changes nothing about Pinterest,
because that limit is Pinterest's own (decision 12). Do not present it to the owner as their rule.

## What exists

| Where | What |
|---|---|
| `server/start.mjs` | Starts the app, picks a free port from 4250, opens the browser. `--wifi` also listens on the local network. |
| `server/server.mjs` | The whole server (`createApp`): the app's pages, the picture files, and eight small API routes listed at the top of the file. |
| `server/library.mjs` | Reads the library folder: sets, tags, sizes, ids; reads a folder's own `_folder.json`; reads and writes `details.json`; puts a copy of a chosen picture into a folder (`addPicture`). |
| `server/image-size.mjs` | Width and height of JPEG, PNG, WebP, GIF from the file's first bytes. |
| `web/app.js` | The page shell and the router (the part of the address after `#`). Each page gets its own element. |
| `web/views/` | `home` (choose and start), `session` (the timed drawing), `sheet` (the end), `study`, `library` (with the **Add pictures** form), `about`. |
| `web/core/session-core.js` | Pure arithmetic: choosing pictures, rhythms, clock text, practice log, grids. Used by the server too. |
| `web/core/study.js` | Pure arithmetic for the study tools: picking a colour, value out of ten, main colours, recipe in parts. |
| `web/core/form-engine.js` | **Carried over unchanged from The Artist's Archive.** Value groups, lines, subject outline. Dense; treat as a library. Its depth-based parts are unused here. |
| `web/core/pigments.js` | **Carried over unchanged.** The nine-paint mixing model. A rough model; its wording says so. |
| `web/state.js` | What is remembered in the browser: choices, practice log, pictures drawn lately, the session in progress. |
| `tools/make-starter-forms.mjs` | A small ray tracer that made `library/Basic forms`. Same numbers, same files, byte for byte. |
| `tools/journey.mjs` | The browser journey (needs the `playwright` package; the app itself needs nothing). |
| `tests/` | Unit tests, `node --test`. |
| `.github/workflows/checks.yml` | Runs the unit tests on Linux and on Windows at every upload to `main`. |

No libraries, no build step, no database. Plain JavaScript modules, read by the browser as they are.

## What was checked, and where

- **Unit tests: 53, all passing**, on Node 24.22 and Node 26.13 (Linux build machine). They cover picture sizes,
  the library reader, choosing pictures, the log, grids, the study arithmetic, the two carried-over engines on
  pictures with known answers, and the server started for real on a spare port (including attempts to read
  files outside the app, requests under a foreign host name, and requests from another site). For adding
  pictures: names and folders as people type them, never replacing a file, recognising a picture that is already
  there, refusing what is not a picture, places outside the library, and a second device on the network being
  refused (tried through the machine's own network address).
- **The safety rules of adding were each broken on purpose** in a scratch copy (a taken name is written over;
  any device may add; anything is taken as a picture; a folder may lead out of the library). The tests failed
  every time, so they do guard those rules.
- **Browser journey: 133 checks, all passing**, in Chromium at 1440×900 and at 390×844 with touch: the start
  page, a whole session (pause, tools, skip, fade, a picture running out, stepping out to study and back),
  the end sheet, every study tool, the library with details saved for a picture and for a folder, adding
  pictures (chosen and dropped, a new set, a file that is not a picture, the same files twice, a folder name
  that cannot be used), the about page. It also fails on any script error, failed request or refusal.
- **On Windows:** the unit tests run on GitHub's Windows machine as well as its Linux one at every upload of
  code. Every upload so far passed on both; the latest, 0.2, with 53 of 53 on each and none skipped (so the
  check that a second device on the network is refused ran on Windows too). Nothing else has been tried on
  Windows.

**Not checked anywhere:**

- By hand on Windows: the two `.cmd` files, the browser opening by itself, a library with spaces and accents in
  its names, Windows Firewall's question in Wi-Fi mode.
- **Add pictures** with a person at the keyboard: Windows' own file chooser, dragging from File Explorer, files
  as Pinterest really names and stores them (the checks use made-up pictures, one of them named `.jfif`), and
  batches of hundreds.
- A real phone or tablet. The Wi-Fi mode was tried against the build machine's own network address only (it
  answers there, serves the pictures, and refuses changes); never from a second device.
- Safari and Firefox. The session's quick "values" view uses an SVG filter named from a style sheet, and the
  frames are sized with container units; both are fine in Chromium and unproven elsewhere.
- A large library. Nothing beyond a few dozen pictures has been tried. See "Known limits".
- Real photographs. The analysis engine was developed on museum photographs in the Archive; here it has only
  met the starter forms and flat test pictures.

## Decisions so far, and why

1. **A local app first.** It runs on the owner's computer and reads a folder. It can be used today, with any pictures,
   and no question about publishing has to be answered first.
2. **Folders are the organisation.** Top folders are sets, deeper folders are tags. The owner can organise with
   a tool already familiar: folders. The price: a picture's identity is its path (decision 5).
3. **Rights are recorded from the start** (`own`, `licensed`, `open`, `unknown`, per picture or per folder).
   The plan is to take pictures from Pinterest and other sites. Those belong to their makers, which is fine for
   private practice and not for a public app. Recording it now costs little; reconstructing it for thousands of
   pictures later would cost a great deal. **Nothing in the app enforces it yet**: it counts and shows.
4. **No fetching of pictures from other sites.** See the rules above. The owner adds files by hand.
5. **A picture's id is a hash of its path** inside the library. Fast and stable across restarts. Moving or
   renaming a file makes it a new picture. A hash of the file's contents would survive moves but means reading
   every file in full; worth revisiting when the library is large and sorted.
6. **No accounts, no database.** The practice log and "drawn lately" live in the browser, per device. Details
   live in `library/details.json`. Enough for one person; not enough for a public service.
7. **The session's quick tools are filters; the study page computes.** Flip, grey, blur and flat values in a
   session are instant CSS and SVG filters (the values use fixed thresholds). The study page analyses the
   picture properly, at 640 pixels on the long side, on the main thread.
8. **Its own look.** Neutral greys, one blue accent, system fonts, a stand-in icon. Nothing from the Archive's
   branding. All of it is a placeholder for the owner to replace.
9. **Changing things is for the computer that holds the library.** Details, rescans and adding pictures are
   refused for other devices on the Wi-Fi, and for requests that do not come from the app's own pages.
10. **The owner's pictures never go into the repository.** The repository is public, and the library is to be gathered
    from Pinterest and other sites: committing them would publish them. `.gitignore` leaves out
    everything in `library/` except the starter set and the guide, and `details.json` with it (it holds the owner's
    notes). The starter set carries its own note (`library/Basic forms/_folder.json`), which any folder may do.
    The price: a session working from a fresh copy of the repository sees only the starter set. If the library
    ever has to travel, that needs its own answer (and settled rights), not a commit.
11. **Pictures come in through the owner's own hands, and the app only ever adds.** **Add pictures** takes
    files the owner chose, one request per file, and writes a copy under a name that was free (`addPicture`,
    opened so that an existing file makes it fail rather than be replaced). The app never changes, moves,
    renames or removes a picture. Each file is judged by its bytes, not its name. A picture already in that
    folder is recognised (same bytes) and left out. What cannot be done as asked comes back as an ordinary answer
    with a sentence (`refused` for one file, `unusable` for the place), so only real faults are errors.
12. **No Pinterest importer: where the assistant stopped, not a rule of the owner's.** Asked for on 30 November
    2026 and checked on Pinterest's own pages: its robots.txt closes the site to every program it does not list;
    its terms forbid collecting "by using automated means (without our express prior permission)"; its developer
    rules forbid storing what the official interface returns. Driving a browser to press *Download image* is the
    same collecting. The owner has no rule against it. The assistant still did not collect the pins, and did
    not write a collector for the owner to run: the permission that is missing is Pinterest's, and a collector
    could not have been tried without doing the collecting. The profile itself was never opened by a
    program. The quotes and links are in [LIBRARY.md](LIBRARY.md). If it is asked again, read Pinterest's rules
    again first; they may have changed.
    **The official interface was looked at too.** A personal app may use it with the owner's own key (the
    guidelines call this "bring-your-own-key"), after the owner applies with a Pinterest business account and
    Pinterest approves the request. Such an app may not keep what it gets, must link each pin back, and may not
    "cover or obscure" pins or "apply filters" to them. That could show the owner's boards live for timed
    drawing; it could not fill the library or feed the value, grey and line tools. Not built: it needs the
    owner's sign-up and say.
13. **One picture can be "not settled" inside a settled folder.** Before 0.2 the choice was silently dropped and
    the folder's word stood, which would have counted a found picture as the owner's own. It is now written down
    for the picture whenever its folders say something else. A folder inside a settled folder still cannot say
    "not settled" (see the limits).

## Known limits

- **No small copies of pictures.** Grids load the full files. This is the first thing to fix before a library of
  thousands or any hosting. Without a library, options are: let the browser make them once and hand them to the
  server to keep, or accept one dependency (for example `sharp`).
- **Lines** include the edges of cast shadows, and **the subject's outline** needs a plain background and takes
  the cast shadow with it.
- **Values in a session** split at fixed levels, so a very light or very dark picture shows little. The study
  page adapts to the picture.
- **The mixing model** is nine oil paints and rough. A palette of the owner's own paints is an obvious next step.
- **The session is lost on reload** (it lives in memory). The log is not.
- A session with fewer pictures than its rhythm repeats pictures to fill it.
- **Adding is from the computer only**, files only (a dropped folder is not walked), one file at a time held
  whole in memory (40 MB each at most).
- **A newer copy of the app is a new folder with an empty library.** The owner unpacks each ZIP into a new
  folder, so the pictures have to be copied across by hand. Keeping the library outside the app's folder by
  default would end that; it needs the owner's say, and care with the library already made.
- **A folder inside a settled folder cannot be marked "not settled"**, and the form for a folder shows what
  that folder says itself, not what it takes from the folder above.
- Accessibility has had care (labels, focus, keys, contrast) and no audit.

## Suggested next steps

In the order that seems most useful; the owner decides.

1. **Get the owner's answers** to the eight questions in [CONCEPT.md](CONCEPT.md). The first two (who is it for, where do
   pictures come from) change the plan more than anything else.
2. **Have the owner try it with real pictures** on Windows and say what is wrong. Nothing replaces that.
   That includes the road from Pinterest (download by hand, then **Add pictures**): if it is too slow for the
   number of pins, the honest options are fewer, better-chosen pictures, or adding from the phone (which means
   letting another device write to the computer: a pairing code at the least, and the owner's say).
3. **Small copies of pictures**, then a library of a few thousand to see what breaks.
4. **Better organisation** if folders are not enough: tags written in the app, and filters by them.
5. **The tools the owner asks for** (see question 4 in the concept page).
6. Only then: phone app or website, with everything that brings (accounts, hosting, rights enforced). The
   Artist's Archive repository has working examples of all of it: an Expo shell, a container, a private preview.

## Commands

```bash
npm start
```

starts the app (Windows: the `.cmd` files do the same).

```bash
npm test
```

runs the unit tests.

```bash
npm run journey
```

runs the browser journey; its first lines say what it needs.

```bash
npm run forms
```

makes the starter pictures again.

Settings, all optional: `PORT`, `LIBRARY_DIR` (another folder of pictures), `DATA_DIR` (where the size cache is kept).
