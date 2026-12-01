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
- Nothing is published without the owner's say.
- **This repository is public.** Never commit the owner's pictures or `library/details.json` (both are ignored
  on purpose), or anything personal.

Not one of the owner's rules, and not to be called one: **the app fetches no pictures from other sites.** These
notes used to list "no scraping" among the owner's rules. The owner never set it for this app and has no rule
against collecting pictures by a program (said on 30 November 2026); the line had been carried over from the brief
for The Artist's Archive. The limit that remains is the sites' own. Pinterest's robots.txt and terms close the site
to programs it has not approved, and its terms ask for Pinterest's own permission, which is not the owner's or an
assistant's to give (quotes and links in `docs/LIBRARY.md`). So pictures come in through the owner's own hands: a
site's own download button, then **Add pictures** in the app. Before answering differently, read the site's
rules again as they stand that day.

## The code

- No libraries, no build step, no database. Plain JavaScript modules. Keep it that way unless the owner agrees otherwise.
- `web/core/form-engine.js` and `web/core/pigments.js` were carried over from the Archive unchanged. Treat them as a
  library: use them, test around them, do not restyle them.
- The library lives in `Skilled Drawing library` in the user's own folder (`server/home.mjs`), not in the app's
  folder; the repository's `library/` holds only the starter set that is copied there the first time.
- Paths inside the library always use forward slashes (the owner is on Windows; the checks also run there).
- Pictures from the internet (`server/online.mjs`, `web/online.js`): only clean ones are shown (`web/core/clean.js`,
  judged in the browser from a tiny copy; the owner wants clean, centred references, not snapshots). Unsplash's are
  shown from Unsplash's own addresses (its rule:
  never stored or passed through), each picture is credited wherever it appears, Openverse is asked for photograph
  sites only (no museums: the owner's rule) and licences that allow changes, and requests carry no name, address or
  project. The Unsplash key lives in the user's folder (`.skilled-drawing/settings.json`), never in the repository
  or a page.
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
