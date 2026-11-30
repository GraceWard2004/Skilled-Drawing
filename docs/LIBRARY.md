# The picture library

The library is a folder on your computer, named `library`, beside the app. The app reads the pictures in it and
never changes, moves or removes one.

## Adding pictures

### With the button

1. In the app, open **Library** and press **Add pictures**.
2. Choose picture files that are on your computer, or drop them onto the page. You can choose many at once.
3. Say which set they go into: one that is there already, or a new one. Each set is something you choose from
   when you start drawing: `Figure`, `Hands`, `Faces`, `Objects`. For a folder inside a set, write both:
   `Figure/Standing`.
4. If you like, write where they came from, and say whether they may be shown to other people.
5. Press **Add**.

What happens:

- A **copy** of each file goes into the library folder. Your own files stay where they are.
- **Nothing already in the library is ever replaced.** A picture whose name is taken gets a name of its own
  (`pose (2).jpg`).
- **A picture that is already in that folder is left alone**, whatever the new file is called. Adding the same
  downloads twice does no harm.
- Each file is looked at before it is taken. A file that is not a JPEG, PNG, WebP or GIF picture is not copied,
  and the page says which and why. A JPEG that a browser named `.jfif` is stored as `.jpg`.
- This works on the computer that runs the app, not from a phone or tablet on the Wi-Fi.

### By hand

The library is an ordinary folder, so you can arrange it yourself.

1. In `library`, make a folder for each **set**.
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
- **A newer copy of the app is a new folder with an empty library.** Copy your whole `library` folder across
  (it holds the pictures and `details.json`), or keep starting the app from the folder that has them.
- The pictures can live somewhere else. Start the app with `LIBRARY_DIR` set to another folder.
- HEIC photographs straight from an iPhone are not read. Save them as JPEG first.

## Pictures from Pinterest

**Save each pin with Pinterest's own *Download image*, then add the saved files with *Add pictures*.** The app
does not collect pins for you: Pinterest does not let a program do that (the reasons are below).

On a computer:

1. On pinterest.com, open a pin, press the **three dots**, then **Download image**. The file lands where your
   browser keeps downloads, usually the `Downloads` folder.
2. Do the same for the other pins you want from that board.
3. In the app: **Library**, **Add pictures**, choose those files, give the set a name (the board's name is a good
   one), and write `Pinterest` under where they came from.

Good to know:

- Pinterest's help page says "not all Pins can be downloaded", and that video pins cannot be downloaded at all.
- Downloading the same pin twice does no harm: the second copy is recognised and left out.
- Pins stay marked **Not settled yet**. They are other people's pictures: fine for your own practice, not for
  an app that other people use (see the next section).
- On an iPhone the same menu saves to Photos. Getting pictures from there to the computer is a step of its own,
  so the computer's browser is the shorter road.
- Pinterest also has **Request your data** (in its settings, under *Privacy and data*). Its help page does not
  say that the pictures of your pins are part of that, and it has not been tried here, so do not count on it
  for this.

### Why the app does not fetch pins itself

Asked for and checked on 30 November 2026, from Pinterest's own pages. Three separate doors, all closed:

1. **Its robots.txt**, the file in which a site tells programs what they may read, lists 313 crawlers by name
   (search engines and the like) and ends with `User-agent: *` / `Disallow: /`: every other program, nothing at
   all. Its first line says how to ask to be listed. Even the listed crawlers are kept out of the pages that list
   a person's pins (`/*/pins/`, `/*/_saved/*`).
2. **Its terms of service**: "In using Pinterest, you agree not to scrape, collect, search, copy or otherwise
   access data or content from Pinterest in unauthorized ways, such as by using automated means (without our
   express prior permission)". That is the rule the account holder agreed to.
3. **Its official programming interface** is no way round: the developer guidelines say "you may not store any
   information accessed through any Pinterest Materials including the API. Instead, call the API each time you
   need to access information", and forbid "any automated means or form of scraping or data extraction". An app
   that draws from pictures has to keep them.

   What that interface would allow is narrower: a personal app using your own key, which you get by applying
   with a Pinterest business account and being approved. It could show your boards live, each pin linked back to
   Pinterest, with nothing kept. The same guidelines say not to "cover or obscure content from Pinterest. For
   example, don't apply filters to Pins", so the grey, value and line tools could not be used on those pictures.
   This is not built.

Having a program press *Download image* for you is the same thing by another road: it is still collecting by
automated means.

Whose rule is this? Pinterest's. It is not a rule of this project's owner, and the owner's permission cannot
stand in for it: the terms ask for Pinterest's own.

And apart from Pinterest's rules: the pictures belong to the people who made them, and this project is public,
so they could never be stored in it.

Sources:

- <https://www.pinterest.com/robots.txt>
- <https://policy.pinterest.com/en/terms-of-service>
- <https://policy.pinterest.com/en/developer-guidelines>
- <https://help.pinterest.com/en/article/download-an-image>
- <https://help.pinterest.com/en/article/download-your-pinterest-data>
- <https://developers.pinterest.com/docs/getting-started/set-up-app/>
- <https://developers.pinterest.com/docs/getting-started/access-tiers/>

The same goes for other sites: read their rules before taking pictures from them, and use their own download
button.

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

What a folder says holds for every picture in it. One picture can say something else for itself, including
**Not settled yet** inside a folder that is settled: a found picture among your own stays counted as found.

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
- **Adding from a phone.** Only the computer that runs the app can add. Letting another device put files onto
  the computer is a decision of its own.
- **Adding a whole folder at once**, keeping its inner folders. Files are chosen; folders are not walked.
- **Finding the same picture twice** across the library. It is recognised only inside the folder it is added to.
- **Fetching pictures from other sites.** Not built, on purpose: see above.
