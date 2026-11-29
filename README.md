# Skilled Drawing

Practice for the hand and the eye. The app shows you random pictures from your own library of references, each
for a set time, and gives you tools for looking harder at any one of them: its big value shapes, its simple
lines, its colours and a way to mix them, a grid.

**This is a first working version (0.1, 29 November 2026): the idea in a form that runs.** It runs on your own
computer. Nothing is published, there are no accounts, and nothing is sent anywhere.

> Continuing this work in a new chat? Read **[docs/HANDOFF.md](docs/HANDOFF.md)** first.

## Start it

**On Windows:** double-click `Start Skilled Drawing.cmd`. Your browser opens by itself. Keep the black window
open while you draw; close it to stop.

To draw from a **phone or tablet** propped beside your paper, double-click `Start for my phone or tablet.cmd`
instead and type the address the window shows into the phone’s browser. Both devices must be on the same Wi-Fi.

You need [Node.js](https://nodejs.org) 22 or newer (free). Nothing else is installed: the app has no libraries.

On a Mac or Linux: `npm start` (or `npm run wifi`).

## Put your pictures in

Open the `library` folder. Make a folder for each kind of subject (`Figure`, `Hands`, `Objects`…) and put pictures
in them. Then open **Library** in the app and press **Look for new pictures**.
More in [docs/LIBRARY.md](docs/LIBRARY.md), including what may and may not be shown to other people.
Your pictures stay on your computer: this project leaves everything in `library` out of GitHub except the
starter set.

The folder `Basic forms` came with the app: fifteen plain forms under one light, made by the app’s own code, so
there is something to draw from the first time.

## What it does today

- **Timed sessions.** Choose one or more sets (and tags inside a set), choose a rhythm (30 seconds × 10, a
  life-class warm-up, or your own), start. Pictures you have not drawn lately come first.
- **While drawing:** pause, skip, go back; flip, grey, squint (blur), two/three/five flat values, grids; a soft
  tick; full screen. The controls fade while you draw. Keyboard, mouse and touch.
- **At the end:** a sheet of what you drew and for how long. Carry on, draw the same pictures again, or study one.
- **Study a picture:** *Values* (two to five flat tones, with how much of the picture each covers), *Lines* (the
  edges a drawing would start from), *Colour* (the colour at a place, its value out of ten, and a mixing
  suggestion from nine oil paints), grid and flip.
- **Library:** your folders are the sets. For each picture or folder you can write where it came from, who made
  it and whether it may be shown to other people; the page keeps count.
- **A practice log** on your device: days in a row, minutes this week.

## What it is not yet

- Not a website or a store app. It runs where you start it.
- Not checked on a real phone, in Safari or Firefox, or by hand on Windows (see the hand-off page for what was checked).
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
library/     your pictures (and details.json, written by the app)
tools/       the starter-picture maker and the browser journey
tests/       the unit tests
docs/        the idea, the library guide, the hand-off page
```
