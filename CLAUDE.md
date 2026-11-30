# Skilled Drawing: working notes

Timed drawing practice from the owner's own reference pictures, with study tools (values, lines, colour mixing).
A separate app from The Artist's Archive. **Read `docs/HANDOFF.md` first**, then `docs/CONCEPT.md`.

## How to work here

The app is for someone who is not a programmer: it starts with a double-click on Windows, phones matter, and
anything asked of the owner is explained in plain language first.

Standing rules:

- Spend no money: no purchases, subscriptions, trials, paid services. No accounts created on the owner's behalf.
- Truth before completeness: never say something was tested when it was not; never call unfinished work finished.
- The owner's pictures and notes are not replaceable. Copy before anything risky. Checks use a temporary library
  and made-up pictures, never the real one.
- Respect other people's rights and sites' terms. No scraping. Nothing fetches pictures from other sites.
  Pinterest was asked for and checked on 30 November 2026: its robots.txt, terms and developer rules all close off
  collecting pins by a program (quotes and links in `docs/LIBRARY.md`). Pictures come in through the owner's own
  hands: a site's own download button, then **Add pictures** in the app.
- Nothing is published without the owner's say.
- **This repository is public.** Never commit the owner's pictures or `library/details.json` (both are ignored
  on purpose), or anything personal.

## The code

- No libraries, no build step, no database. Plain JavaScript modules. Keep it that way unless the owner agrees otherwise.
- `web/core/form-engine.js` and `web/core/pigments.js` were carried over from the Archive unchanged. Treat them as a
  library: use them, test around them, do not restyle them.
- Paths inside the library always use forward slashes (the owner is on Windows; the checks also run there).
- The app never changes, moves, renames or removes a picture that is in the library. `addPicture` only ever writes
  a new file under a name that was free. Keep both true.
- The site's content policy allows no inline styles or scripts: set styles through classes or `style.setProperty`.
- Not the Archive's name, logo, colours or look.

## Before saying something is done

```bash
npm test
```

```bash
npm run journey
```

The second needs the `playwright` package and a browser (see the top of `tools/journey.mjs`). Look at the pictures
it takes. Update `docs/HANDOFF.md` when what is true changes.
