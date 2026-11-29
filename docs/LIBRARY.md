# The picture library

The library is a folder on your computer, named `library`, beside the app. The app reads the pictures in it and
never changes them.

## Adding pictures

1. In `library`, make a folder for each kind of subject. Each of these is a **set**: `Figure`, `Hands`, `Faces`,
   `Objects`. Sets are what you choose from when you start drawing.
2. Put pictures in them. JPEG, PNG, WebP and GIF files are read.
3. Folders inside a set become **tags**, so you can draw from one part of a set: `Figure\Standing`,
   `Figure\Seated`, `Figure\Foreshortened`. A picture in `Figure\Seated\Back view` has both tags.
4. In the app, open **Library** and press **Look for new pictures**.

Good to know:

- Names that begin with a dot or an underscore are passed over. A folder called `_later` is a handy place for
  pictures you have not sorted yet.
- **A picture is known by its place and its name.** If you move or rename a file, the app treats it as a new
  picture: what you wrote about it, and the note that you already drew it, do not follow. Sort first, write
  details afterwards.
- `Basic forms` came with the app. Delete it whenever you like.
- **Your pictures stay on your computer.** The project on GitHub is public, so it is set up to leave out
  everything in `library` except the starter set, and what you write about your pictures with it. Nothing you
  put in this folder is uploaded.
- The pictures can live somewhere else. Start the app with `LIBRARY_DIR` set to another folder.
- HEIC photographs straight from an iPhone are not read. Save them as JPEG first.

## Whose pictures are they?

On the **Library** page you can write, for one picture or for a whole folder: where it came from, who made it,
and **whether it may be shown to other people**:

| | Means |
|---|---|
| **My own picture** | You made it: your photograph, your drawing. |
| **Licensed or permitted** | You have a licence or written permission that covers using it in an app. Note which under "Licence or permission". |
| **Open licence or public domain** | Public domain, CC0, or another licence that allows passing it on. Note which. |
| **Not settled yet** | Everything else. This is what a picture is until you say otherwise. |

What you write is kept in `library/details.json`. The app writes that file; you do not need to open it.
(A folder can also carry a small note of its own, `_folder.json`, saying the same things for everything in it.
The starter set has one. What you write in the app always counts above it.)

### Why this is here from the first day

**For drawing on your own computer, none of this matters.** Use any picture you like.

It matters the day the app is for other people. A picture found on Pinterest, or anywhere on the web, belongs to
the photographer or artist who made it. Saving it does not make it yours to pass on, and Pinterest does not
give that right either. An app that hands those pictures to other people, on a website or in an app store, is
publishing them. Stores remove apps for it when the owners complain, and photographers do complain.

So the library keeps count, and the day you want to publish, the settled pictures are the ones that can go.
Pictures that can be settled, roughly from easiest to hardest:

- photographs you take yourself (of objects, casts, your own hands, a friend who agrees);
- pictures whose makers say in writing that you may use them this way;
- reference packs you buy, **if** their licence allows putting the pictures inside an app (many allow drawing
  from them and nothing more; read it);
- public domain and CC0 pictures.

This is a plain description, not legal advice. Before a public launch with other people's pictures, ask someone
who gives it.

## What is not built yet

- **Small copies.** The pages show the full picture files. That is fine for hundreds of pictures on your own
  computer and too heavy for thousands, or for a phone on a slow connection.
- **Tags that are not folders.** A picture cannot yet be "Seated" and "Back lit" unless its folders say so.
- **Sorting in the app.** Moving pictures between sets is done in the folder, not on the page.
- **Bringing pictures in.** There is no importer. Nothing fetches pictures from Pinterest or any other site,
  on purpose: Pinterest's terms do not allow automatic collecting, and pictures gathered that way arrive with no
  record of whose they are.
- **Finding the same picture twice.**
