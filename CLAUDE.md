# Skilled Drawing: working notes

Timed drawing practice from the owner's own reference pictures, with study tools (values, lines, colour mixing).
A separate app from The Artist's Archive. **Read `docs/HANDOFF.md` first**, then `docs/CONCEPT.md`.

## The owner

Not a programmer. Windows, Node.js v26, an iPhone. She starts things by double-clicking and reads plain language.

Her standing rules:

- Spend no money: no purchases, subscriptions, trials, paid services. Do not create accounts for her.
- Truth before completeness: never say something was tested when it was not; never call unfinished work finished.
- Her pictures and what she wrote about them are not replaceable. Copy before anything risky. Checks use a
  temporary library and made-up pictures, never hers.
- Respect other people's rights and sites' terms. No scraping. Nothing fetches pictures from other sites.
- Nothing is published without her say.
- Keep her name, email and project out of requests to outside services.

## The code

- No libraries, no build step, no database. Plain JavaScript modules. Keep it that way unless she agrees otherwise.
- `web/core/form-engine.js` and `web/core/pigments.js` were carried over from the Archive unchanged. Treat them as a
  library: use them, test around them, do not restyle them.
- Paths inside the library always use forward slashes (she is on Windows; the checks also run there).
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
