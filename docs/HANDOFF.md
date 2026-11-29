# Hand-off: where Skilled Drawing stands

*Written 29 November 2026 at version 0.1.0, for whoever continues this work, person or assistant. Read this
first, then [CONCEPT.md](CONCEPT.md). Keep this page true: change it when the facts change.*

## In one paragraph

The owner asked for a new app, separate from The Artist's Archive, built around timed drawing from random
reference pictures plus study tools (values, simple lines, colour mixing). Her words: "an app specifically for
artists to get better at drawing and study images… the database is not going to be the museum stuff but better
and more organized figure and objects that I will get from Pinterest and other sites." She asked for the repo to
be filled with "the basic idea" so she can hone it in another chat. This is that: a small app that runs, with
the core loop working end to end, and the questions she has not answered yet written down.

## The owner, and her rules

She is not a programmer. She uses Windows (Node.js v26, PowerShell) and an iPhone, and starts things by
double-clicking. Explain in plain language; say what a step does before asking her to take it.

She gave these rules for The Artist's Archive. Nothing she has said suggests they stop here, so treat them as
standing until she says otherwise:

- **Spend no money.** No purchases, subscriptions, trials, paid services or payment details. Do not create
  accounts for her; tell her when a sign-up would be needed.
- **Truth before completeness.** Never report something as tested if it was not. Do not call unfinished work finished.
- **Her data is not replaceable.** Before anything that could lose her pictures or what she wrote about them,
  make a copy. Checks use made-up pictures and a temporary library, never hers.
- **Respect other people's rights and sites' terms.** No scraping, no pretending to be a browser.
- **Nothing is published without her say.**
- Keep her name, email and project out of requests to outside services.

## What exists

| Where | What |
|---|---|
| `server/start.mjs` | Starts the app, picks a free port from 4250, opens the browser. `--wifi` also listens on the local network. |
| `server/server.mjs` | The whole server (`createApp`): the app's pages, the picture files, and seven small API routes listed at the top of the file. |
| `server/library.mjs` | Reads the library folder: sets, tags, sizes, ids; reads and writes `details.json`. |
| `server/image-size.mjs` | Width and height of JPEG, PNG, WebP, GIF from the file's first bytes. |
| `web/app.js` | The page shell and the router (the part of the address after `#`). Each page gets its own element. |
| `web/views/` | `home` (choose and start), `session` (the timed drawing), `sheet` (the end), `study`, `library`, `about`. |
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

- **Unit tests: 43, all passing**, on Node 24.22 and Node 26.13 (Linux build machine). They cover picture sizes,
  the library reader, choosing pictures, the log, grids, the study arithmetic, the two carried-over engines on
  pictures with known answers, and the server started for real on a spare port (including attempts to read
  files outside the app, requests under a foreign host name, and requests from another site).
- **Browser journey: 97 checks, all passing**, in Chromium at 1440×900 and at 390×844 with touch: the start
  page, a whole session (pause, tools, skip, fade, a picture running out, stepping out to study and back),
  the end sheet, every study tool, the library with details saved for a picture and for a folder, the about
  page. It also fails on any script error, failed request or refusal.
- **On Windows:** WINDOWS_RESULT

**Not checked anywhere:**

- By hand on Windows: the two `.cmd` files, the browser opening by itself, a library with spaces and accents in
  its names, Windows Firewall's question in Wi-Fi mode.
- A real phone or tablet. The Wi-Fi mode was tried against the build machine's own network address only (it
  answers there, serves the pictures, and refuses changes); never from a second device.
- Safari and Firefox. The session's quick "values" view uses an SVG filter named from a style sheet, and the
  frames are sized with container units; both are fine in Chromium and unproven elsewhere.
- A large library. Nothing beyond a few dozen pictures has been tried. See "Known limits".
- Real photographs. The analysis engine was developed on museum photographs in the Archive; here it has only
  met the starter forms and flat test pictures.

## Decisions so far, and why

1. **A local app first.** It runs on her computer and reads a folder. She can use it today, with any pictures,
   and no question about publishing has to be answered first.
2. **Folders are the organisation.** Top folders are sets, deeper folders are tags. She can organise with the
   tool she already knows. The price: a picture's identity is its path (decision 5).
3. **Rights are recorded from the start** (`own`, `licensed`, `open`, `unknown`, per picture or per folder).
   She plans to take pictures from Pinterest and other sites. Those belong to their makers, which is fine for
   private practice and not for a public app. Recording it now costs little; reconstructing it for thousands of
   pictures later would cost a great deal. **Nothing in the app enforces it yet**: it counts and shows.
4. **No fetching of pictures from other sites.** See the rules above. She adds files herself.
5. **A picture's id is a hash of its path** inside the library. Fast and stable across restarts. Moving or
   renaming a file makes it a new picture. A hash of the file's contents would survive moves but means reading
   every file in full; worth revisiting when the library is large and sorted.
6. **No accounts, no database.** The practice log and "drawn lately" live in the browser, per device. Details
   live in `library/details.json`. Enough for one person; not enough for a public service.
7. **The session's quick tools are filters; the study page computes.** Flip, grey, blur and flat values in a
   session are instant CSS and SVG filters (the values use fixed thresholds). The study page analyses the
   picture properly, at 640 pixels on the long side, on the main thread.
8. **Its own look.** Neutral greys, one blue accent, system fonts, a stand-in icon. Nothing from the Archive's
   branding. All of it is a placeholder for her to replace.
9. **Changing things is for the computer that holds the library.** Details and rescans are refused for other
   devices on the Wi-Fi, and for requests that do not come from the app's own pages.

## Known limits

- **No small copies of pictures.** Grids load the full files. This is the first thing to fix before a library of
  thousands or any hosting. Without a library, options are: let the browser make them once and hand them to the
  server to keep, or accept one dependency (for example `sharp`).
- **Lines** include the edges of cast shadows, and **the subject's outline** needs a plain background and takes
  the cast shadow with it.
- **Values in a session** split at fixed levels, so a very light or very dark picture shows little. The study
  page adapts to the picture.
- **The mixing model** is nine oil paints and rough. A palette of her own paints is an obvious next step.
- **The session is lost on reload** (it lives in memory). The log is not.
- A session with fewer pictures than its rhythm repeats pictures to fill it.
- Accessibility has had care (labels, focus, keys, contrast) and no audit.

## Suggested next steps

In the order that seems most useful; the owner decides.

1. **Get her answers** to the eight questions in [CONCEPT.md](CONCEPT.md). The first two (who is it for, where do
   pictures come from) change the plan more than anything else.
2. **Let her try it with her own pictures** on Windows and tell you what is wrong. Nothing replaces that.
3. **Small copies of pictures**, then a library of a few thousand to see what breaks.
4. **Better organisation** if folders are not enough: tags written in the app, and filters by them.
5. **The tools she asks for** (see question 4 in the concept page).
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
