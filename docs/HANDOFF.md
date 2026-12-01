# Hand-off: where Skilled Drawing stands

*Written 29 November 2026, brought up to date 1 December 2026 at version 0.5.0, for whoever continues this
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

On 1 December the owner answered the first three questions of [CONCEPT.md](CONCEPT.md): the app is for other
artists too, as a website and a phone app one day; the pictures come from online; the library is organised in
categories. The first two pull against each other (pictures found online cannot be handed to other people), and
the owner has not yet chosen between the ways out set out in CONCEPT.md. The same day the owner downloaded their
whole drawing-reference board themselves (1,740 pins, with the download tool's `pins.csv` listing each pin's link)
and uploaded it. Claude sorted a copy into seven categories by looking at the pictures, and gave it back for the
owner's library; it was never committed. Version 0.3 moved the library out of the app's folder (decision 14), added
**Random** (15) and per-picture notes in a folder's `_folder.json` (16). The owner then found two ZIPs and a copying
step too much ("give me everything in one folder and double click app"), so 0.3.1 copies pictures that come inside
the app's own `library` folder into the library at the start, and the owner got one ZIP of the app with the sorted
pins inside (built outside the repository, never committed). Then the owner asked for "an endless supply from the
internet" without a huge download, from searches, so that people never run out. Version 0.4 adds **From the
internet** (decision 18): categories searched on Openverse (no sign-up) or Unsplash (the owner's free key), one
picture at a time, each credited. Google (closed to new users of its search service, which ends on 1 January 2027)
and Pinterest (its rules) were ruled out. Seeing Openverse's results, the owner said: "i dont want stupid random and
not helpful photos, i want photos like the ones i gave you from pintrest, clean, centered objects/things". Version
0.5 shows only clean pictures (decision 19).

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
| `server/start.mjs` | Starts the app, picks a free port from 4250, opens the browser. `--wifi` also listens on the local network. Makes the library folder the first time, and copies in what came in the app's own `library` folder. |
| `server/home.mjs` | Where the library lives: `Skilled Drawing library` in the user's own folder (`homeLibrary`), made once with a copy of the starter set (`prepareLibrary`). `bringIn` copies what came in the app's own `library` folder into it: once per file (remembered in `data/brought-in.json`), never replacing anything. |
| `server/server.mjs` | The whole server (`createApp`): the app's pages, the picture files, and nine small API routes listed at the top of the file (the ninth opens the library folder in File Explorer), and three for pictures from the internet plus `/online/<id>`. |
| `server/library.mjs` | Reads the library folder: sets, tags, sizes, ids; reads a folder's own `_folder.json` (for the folder, and under `"pictures"` for single pictures by name); reads and writes `details.json`; puts a copy of a chosen picture into a folder (`addPicture`). |
| `server/image-size.mjs` | Width and height of JPEG, PNG, WebP, GIF from the file's first bytes. |
| `web/core/clean.js` | How clean a picture is as a reference: plain edges (the three plainest), more going on in the middle, weight near the centre; `clean` when the score is above 0. Pure arithmetic; the browser runs it on a tiny copy. |
| `web/online.js` | A session's pictures from the internet: candidates from the server (three per picture wanted, up to three rounds), each judged from its tiny copy, the busy ones remembered as passed over, at most two per photographer. |
| `server/online.mjs` | Pictures from the internet: the seven categories and their search words (`ONLINE_SETS`), the Unsplash and Openverse searches, what a search brought kept in memory for later sessions, the Unsplash key (checked, then kept in the settings file), Openverse pictures passed through (only ones it was given). |
| `web/app.js` | The page shell and the router (the part of the address after `#`). Each page gets its own element. |
| `web/views/` | `home` (choose and start, with **Random** and **From the internet**), `session` (the timed drawing), `sheet` (the end), `study`, `library` (with **Add pictures**, **Open the library folder** and the Unsplash key), `about`. Pictures from the internet carry their credit everywhere (`creditHtml` in `web/ui.js`). |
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

- **Unit tests: 59, all passing** at 0.3.1 on Node 22.23 (Linux build machine); 53 of them passed at 0.2 on Node
  24.22 and Node 26.13. New at 0.3: the library folder made once with the starter set and never touched after (even
  empty, even without the starter set), pictures that came in the app's folder copied in (pictures, notes and a
  first details.json only; byte for byte; never over anything; each once, so a deleted picture stays deleted; the
  app's folder unchanged), a folder note naming single
  pictures (a pin stays unsettled inside a folder the owner calls their own; the owner's word stands above the
  note; names that lead elsewhere are passed over; the note is never written), opening the folder (this computer
  only, not from another site or device). They cover picture sizes,
  the library reader, choosing pictures, the log, grids, the study arithmetic, the two carried-over engines on
  pictures with known answers, and the server started for real on a spare port (including attempts to read
  files outside the app, requests under a foreign host name, and requests from another site). For adding
  pictures: names and folders as people type them, never replacing a file, recognising a picture that is already
  there, refusing what is not a picture, places outside the library, and a second device on the network being
  refused (tried through the machine's own network address).
- **The safety rules of adding were each broken on purpose** in a scratch copy (a taken name is written over;
  any device may add; anything is taken as a picture; a folder may lead out of the library). The tests failed
  every time, so they do guard those rules.
- **Browser journey: 145 checks, all passing** at 0.3, in Chromium at 1440×900 and at 390×844 with touch: the start
  page (with **Random** chosen, let go and chosen again, and a sentence about the library shown), a whole session (pause, tools, skip, fade, a picture running out, stepping out to study and back),
  the end sheet, every study tool, the library with details saved for a picture and for a folder, adding
  pictures (chosen and dropped, a new set, a file that is not a picture, the same files twice, a folder name
  that cannot be used), a picture whose folder note names its pin (with the link back), **Open the library
  folder** (with a stand-in that records the call: no window is opened by the checks), the about page. It also fails on any script error, failed request or refusal.
- **Pictures from the internet (0.4)**: 8 more unit tests (67 in all) against a stand-in for Unsplash and Openverse,
  with no real request: what is asked (Openverse's photograph sites only, licences that allow changes, nothing
  mature; a neutral User-Agent), what is shown and credited, categories taking turns, pictures seen before left
  out, leftovers used before a new search, at most 4 searches a Random session, the key checked and kept (never
  in an answer, a refused key never replacing one kept), Unsplash refusing falling back to Openverse, no internet
  said in words, only pictures it was given passed through, the key refused to other devices and other sites,
  and the page's content policy allowing images.unsplash.com and nothing else. The browser journey (167 checks)
  draws from the internet with the stand-in: the categories, a session with the credit and its links, the study
  tools reading the picture, the sheet's credits, a second session with new pictures, and the key saved and taken
  away on the Library page. **Unsplash itself was never asked**: there is no key here, and only the owner can
  make one. Its answers are built from its documentation. **Openverse itself was asked** from the build machine (Linux, through its
  proxy), once with the app's own code: four pictures for Action came back with their makers and CC BY 2.0
  licences, and one passed through the app as a 321 KB JPEG. A first try minutes before was refused (429, asked too
  often: the build machine's address is shared), and the app said so in words.
- **Clean pictures only (0.5)**: 74 unit tests (the score on made-up pictures: a disc on light and on dark ground,
  a head and shoulders running off the bottom, a busy jumble, an empty picture, a whole scene, a subject in a
  corner; the subject words; at most three per photographer), 169 browser checks (a stand-in internet where every
  fourth picture is a busy jumble: those are passed over and never drawn). Against the real Openverse from the build
  machine: Hands, Portrait and Action sessions of 10, about 30 pictures looked at each, the ones kept put on a sheet
  for the owner. They were clean, and mostly the right subject; Openverse still sent a few wrong ones (hands
  holding money or a banana; microphones for Action, now ruled out).
- **A library of 1,740 made-up pictures** (225 MB, laid out like the sorted board, with a note per folder) on
  the build machine, browser and app on the same machine: read in 0.3 s the first time and 0.08 s after; start
  page ready in about 0.1 s; a Random session's first picture in 0.06 s; the Library page's first 60 pictures of a
  748-picture set in 0.24 s, the next 60 in 0.35 s, about 15 MB of picture data for those pages. Over Wi-Fi to a
  phone those 15 MB will take noticeably longer; that was not tried.
- **Starting an unpacked app folder** with 1,740 made-up pictures in its own `library` folder, `start.mjs` run for
  real with a stand-in home folder (Linux): the library folder was made, all 1,740 were copied in, the first page
  said so, the app showed 1,755 pictures in 8 sets; a second start copied nothing and showed the same.
- **The sorted board** (the owner's own pins, a copy in the build machine's scratch space, never committed): every
  one of the 1,740 files was opened and its ending checked against what it is; each folder note names exactly the
  pictures in its folder; 1,738 carry their pin link (two had none in `pins.csv`). The app itself was not run on
  the owner's pictures: the owner's rule is to test with made-up pictures.
- **On Windows:** the unit tests run on GitHub's Windows machine as well as its Linux one at every upload of
  code. Every upload so far passed on both; the latest, 0.3, with 59 of 59 on each and none skipped (so the
  check that a second device on the network is refused ran on Windows too). Nothing else has been tried on
  Windows.

**Not checked anywhere:**

- By hand on Windows: the two `.cmd` files, the browser opening by itself, a library with spaces and accents in
  its names, Windows Firewall's question in Wi-Fi mode. New at 0.3 and also never tried on Windows: the library
  folder being made in `C:\Users\<name>`, **Open the library folder** (it runs `explorer.exe` with the folder),
  copying the old library across, unpacking the 330 MB ZIP with the pins inside, and how long the first start
  takes there to copy them (seconds on the Linux build machine; Windows' virus scanner may slow it).
- **Add pictures** with a person at the keyboard: Windows' own file chooser, dragging from File Explorer, files
  as Pinterest really names and stores them (the checks use made-up pictures, one of them named `.jfif`), and
  batches of hundreds.
- A real phone or tablet. The Wi-Fi mode was tried against the build machine's own network address only (it
  answers there, serves the pictures, and refuses changes); never from a second device.
- Safari and Firefox. The session's quick "values" view uses an SVG filter named from a style sheet, and the
  frames are sized with container units; both are fine in Chromium and unproven elsewhere.
- A large library on a real computer or phone. 1,740 made-up pictures were tried on the build machine only.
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

14. **The library lives outside the app's folder** (owner's choice, 1 December 2026), in `Skilled Drawing library`
    in the user's own folder, so a newer version unpacked into a new folder finds it. The owner was offered
    Documents; the user folder was chosen instead because Documents is often kept in OneDrive on Windows, where a
    large library fills the free space and files can be "online only". Easy to move if the owner prefers Documents.
    The first start makes it with a copy of the starter set (`fs.cp` without overwriting); a folder that is there
    is never touched by that step. Since 0.3.1 (owner: "everything in one folder and double click app") whatever
    is in the app's own `library` folder besides the starter set is copied in at the start (`bringIn`): copy only,
    never over anything, each file once. That carries the sorted pins inside the app's ZIP, and a 0.2 library
    pasted into the new app folder. `LIBRARY_DIR` still names another folder.
15. **Random is choosing no set** (owner's choice): a card first among the sets that clears the choice, so the
    sets take turns as before. Not a folder.
16. **A folder's own note can speak for single pictures** (`_folder.json`, `"pictures"`: file name → details). This
    carries each pin's link with the sorted board without writing `details.json`, so copying the board into a
    library never replaces the owner's own notes. Keyed by name inside its folder: a picture moved elsewhere
    loses it (its pin number stays in its file name). Order: folders (outermost first), the note's word for the
    picture, then what the owner wrote for the picture. The app never writes these notes.
17. **The owner's board was sorted by looking** (owner's choice): four helpers each took a quarter of 22 numbered
    contact sheets with the same written rules; Claude checked samples of every category. Sets: Portrait (251),
    Figure (748), Action (254), Hands (39), Animals (282), Landscape (130), Objects (36); about 100 were close
    calls, kept at the best guess. Each set holds them in a `Pinterest` folder, so they never mix with the
    owner's own pictures or their notes, and each pin says "not settled" for itself (decision 13), so a set the
    owner calls their own does not count the pins as theirs.
18. **Pictures from the internet come from Openverse and Unsplash** (owner's choice, 1 December 2026, after the
    rules were read that day). Google: its Custom Search JSON API is "closed to new customers" and ends on
    1 January 2027; its terms bar automated access against its pages' instructions. Pinterest: decision 12.
    Pexels: its API page said new keys were paused. Wikimedia Commons: no key, but it wants a contact in every
    request (the owner keeps their details out of requests) and is full of museum scans (no museum content: the
    owner's rule); not used. **Unsplash**: free key from the owner's own developer account (an account only the
    owner can make); demo limit 50 requests an hour, 1,000 after Unsplash approves an app; its photographs must be
    shown from its own addresses ("hotlinked"), credited with the photographer and Unsplash, linked with utm
    tags; no Unsplash name in the app's name; not "a similar or competing service", not "the core user experience
    of Unsplash". Changes such as the study tools are allowed by its licence; they are done in the browser on the
    hotlinked picture (images.unsplash.com allows that: `Access-Control-Allow-Origin: *`). **Openverse**: no key;
    without one it pages through at most 240 results a search and answers 429 when asked often; its terms ask for
    credit and for saying the app is not endorsed by Openverse; asked only for `flickr, stocksnap, wordpress,
    nappy` (its other sources are mostly museums and archives), `license_type=commercial,modification`,
    `mature=false`. Its pictures come through this server (`/online/<id>`, only ids it gave), so the study tools can
    read them. Each session searches a few words of its categories at random pages, at most 4 searches (Openverse)
    or 6 (Unsplash) a session; what a search brought and was not used waits in memory for later sessions. Pictures
    drawn are remembered by the browser and left out. Requests say `drawing-practice-app/0.4` and nothing else
    about who asks.
19. **Only clean pictures from the internet** (owner, 1 December 2026: "clean, centered objects/things", like their
    pins). Three things together. (a) Studio search words ("portrait black background", "hands isolated", "dancer
    studio"…); on Openverse these alone raised the share of clean results a great deal (for example "dancer studio"
    against "dancer"). (b) `web/core/clean.js` judges each candidate from a tiny copy in the browser (Unsplash allows
    reading its pictures there; Openverse's come through this server) and only clean ones are shown; Landscape is
    not judged. The app's own subject finder (`subjectMask`) was tried first: right when it says yes, but it turns
    down plain grounds with grain or texture and every head-and-shoulders crop, so a simpler score was written and
    set by looking at 275 of the owner's pins (copies, read only, in the build machine's scratch space) and 240
    Openverse pictures: its top-scored pictures were clean and centred, its bottom ones clutter. It is strict on
    purpose: some good pictures are passed over. (c) Openverse finds by loose tags (wristwatches for Hands, bees and
    a single photo shoot for Portrait, boxer dogs and microphones for Action), so its pictures must name the
    subject in their own title or tags (`SUBJECT_WORDS`, `about`), and a session takes at most three of one
    photographer from the server and keeps at most two. Openverse still gets some wrong; Unsplash's search is the
    real answer to relevance.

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
- **The library from 0.2 is copied across by hand, once** (LIBRARY.md has the steps). After that every new
  version finds it.
- **Pictures that came with the app take space twice** (in the app's folder and in the library) until the owner
  deletes that copy of the app.
- **A pin moved to another folder loses its link** in the app (decision 16); the pin's number stays in its name.
- **A folder inside a settled folder cannot be marked "not settled"**, and the form for a folder shows what
  that folder says itself, not what it takes from the folder above.
- Accessibility has had care (labels, focus, keys, contrast) and no audit.

## Suggested next steps

In the order that seems most useful; the owner decides.

1. **The owner adds an Unsplash key** and draws from the internet: are the search words right for each category?
   They are fixed in `ONLINE_SETS` for now; the owner may want to write their own.
2. **The owner's choice between A, B and C** in [CONCEPT.md](CONCEPT.md) (each artist brings their own pictures, a
   shared library of pictures that may be shared, or both), then the five questions still open there.
3. **Have the owner try it with real pictures** on Windows and say what is wrong. Nothing replaces that.
   That includes the road from Pinterest (download by hand, then **Add pictures**): if it is too slow for the
   number of pins, the honest options are fewer, better-chosen pictures, or adding from the phone (which means
   letting another device write to the computer: a pairing code at the least, and the owner's say).
4. **Small copies of pictures**: not needed for 1,740 pictures on the computer itself (see the timings above), likely
   needed for a phone over Wi-Fi and for anything hosted.
5. **Better organisation** if folders are not enough: tags written in the app, and filters by them.
6. **The tools the owner asks for** (see question 4 in the concept page).
7. Only then: phone app or website, with everything that brings (accounts, hosting, rights enforced). The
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
