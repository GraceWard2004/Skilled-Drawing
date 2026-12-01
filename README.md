# Skilled Drawing

Practice for the hand and the eye. The app shows you random pictures from your own library of references, each
for a set time, and gives you tools for looking harder at any one of them: its big value shapes, its simple
lines, its colours and a way to mix them, a grid.

**This is an early working version (0.5, 1 December 2026): the idea in a form that runs.** It runs on your own
computer. Nothing is published, there are no accounts, and nothing is sent anywhere.

> Continuing this work in a new chat? Read **[docs/HANDOFF.md](docs/HANDOFF.md)** first.

## Start it

**On Windows:** double-click `Start Skilled Drawing.cmd`. Your browser opens by itself. Keep the black window
open while you draw; close it to stop.

To draw from a **phone or tablet** propped beside your paper, double-click `Start for my phone or tablet.cmd`
instead and type the address the window shows into the phone’s browser. Both devices must be on the same Wi-Fi.

You need [Node.js](https://nodejs.org) 22 or newer (free). Nothing else is installed: the app has no libraries.

**Where your pictures live:** in one folder that every copy of the app uses, `Skilled Drawing library` in your own
user folder (on Windows `C:\Users\<your name>\Skilled Drawing library`). The first start makes it, with the starter
set in it. A newer copy of the app, unpacked into a new folder, finds your pictures there by itself. On the
**Library** page, **Open the library folder** opens it in File Explorer.

**Pictures can come with the app.** Anything in the `library` folder inside the app's own folder (apart from the
starter set) is copied into your library folder when the app starts, once, without replacing anything. That is how
a ZIP of the app can bring pictures with it, and how a library from version 0.2 comes across: put the contents of
the old `library` folder into the new one before you start (see
[docs/LIBRARY.md](docs/LIBRARY.md#coming-from-version-02)). The app only copies; it never moves or deletes.

On a Mac or Linux: `npm start` (or `npm run wifi`).

## Put your pictures in

Open **Library** in the app and press **Add pictures**. Choose picture files that are on your computer (or drop
them onto the page) and say which set they belong to: `Figure`, `Hands`, `Objects`… The app puts a copy of each
into your library folder. Your own files stay where they are, and nothing already in the library is ever
replaced.

The library is an ordinary folder, so you can also arrange it by hand: make a folder for each set, put pictures
in, then press **Look for new pictures** on the Library page.

**Pictures from Pinterest** come in the same way, after you save each one with Pinterest's own *Download image*.
The app does not collect pins for you. [docs/LIBRARY.md](docs/LIBRARY.md) has the steps and the reasons, and says
what may and may not be shown to other people.

Your pictures stay on your computer. They are not in this project's folder at all, and this project leaves
everything in its own `library` folder out of GitHub except the starter set.

The folder `Basic forms` came with the app: fifteen plain forms under one light, made by the app’s own code, so
there is something to draw from the first time.

## What it does today

- **Pictures from the internet that never run out.** On the start page, **From the internet** offers Portrait,
  Figure, Action, Hands, Animals, Landscape, Objects (or Random). Each session searches for new photographs, one at a
  time, nothing downloaded in bulk, each named with its maker. Only clean ones are shown: one subject, near the
  middle, on a plain ground (the app looks at a tiny copy of each first). They come from Openverse (free, no sign-up) or, once
  you add a free key on the Library page, from Unsplash, whose photographs are much better. See
  [docs/LIBRARY.md](docs/LIBRARY.md#pictures-from-the-internet).
- **Timed sessions.** Choose **Random** (a mix of every set), or one or more sets (and tags inside a set), choose a rhythm (30 seconds × 10, a
  life-class warm-up, or your own), start. Pictures you have not drawn lately come first.
- **While drawing:** pause, skip, go back; flip, grey, squint (blur), two/three/five flat values, grids; a soft
  tick; full screen. The controls fade while you draw. Keyboard, mouse and touch.
- **At the end:** a sheet of what you drew and for how long. Carry on, draw the same pictures again, or study one.
- **Study a picture:** *Values* (two to five flat tones, with how much of the picture each covers), *Lines* (the
  edges a drawing would start from), *Colour* (the colour at a place, its value out of ten, and a mixing
  suggestion from nine oil paints), grid and flip.
- **Library:** your folders are the sets. **Add pictures** copies files you choose into a set, checks that each
  really is a picture, and leaves alone any picture that is already there. For each picture or folder you can
  write where it came from, who made it and whether it may be shown to other people; the page keeps count.
- **A practice log** on your device: days in a row, minutes this week.

## What it is not yet

- Not a website or a store app. It runs where you start it.
- Not checked on a real phone, in Safari or Firefox, or by hand on Windows (see the hand-off page for what was checked).
- Pictures are added on the computer that runs the app, not from a phone.
- No small copies of pictures: a library page shows the full files, which is slow for a very large library.
- The study tools read light and dark only. They do not know what a picture shows.
- The paint mixing is a rough model for study, not a measured match.

## Checks

```bash
npm test
```

runs the unit tests (no installs needed).

```bash
npm run journey
```

walks through the whole app in a real browser at desktop and phone size. It needs the `playwright` package and
a browser for it, which the app itself does not use; the first lines of `tools/journey.mjs` say how.

## Where things are

```
server/      the small server: reads the library, hands the pages to the browser
web/         the pages (plain JavaScript, no build step)
web/core/    the arithmetic: sessions, value groups and lines, paint mixing
library/     the starter set, copied into your library folder the first time (your pictures are not here)
tools/       the starter-picture maker and the browser journey
tests/       the unit tests
docs/        the idea, the library guide, the hand-off page
```
