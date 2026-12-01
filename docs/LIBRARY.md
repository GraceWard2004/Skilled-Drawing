# The picture library

The library is one folder on your computer, `Skilled Drawing library`, in your own user folder:

- Windows: `C:\Users\<your name>\Skilled Drawing library`
- Mac: `/Users/<your name>/Skilled Drawing library`

Every copy of the app uses that same folder, so a newer version unpacked into a new folder finds your pictures by
itself. The first start makes the folder, with the starter set in it. The app reads the pictures in it and never
changes, moves or removes one. On the **Library** page, **Open the library folder** opens it in File Explorer (or
Finder).

It is in your user folder rather than in Documents because on many Windows computers Documents is kept in OneDrive,
where a large library would fill the free space and pictures can be left "online only".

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

1. In the library folder, make a folder for each **set**.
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
- **Your pictures stay on your computer.** The library folder is not inside the app's folder, and the project on
  GitHub (which is public) holds only the starter set. Nothing you put in the library folder is uploaded.
- The pictures can live somewhere else. Start the app with `LIBRARY_DIR` set to another folder.

### Pictures that come with the app

When the app starts, it copies whatever is in the `library` folder inside its own folder (apart from the starter
set) into your library folder: pictures, folder notes (`_folder.json`), and `details.json` if your library has none
yet. Each file once, and nothing in your library is ever replaced. The app's own folder is not changed. A picture you
delete from your library afterwards is not brought back by the same copy of the app.

### Coming from version 0.2

Before 0.3 the pictures were in a folder named `library` inside the app's own folder. To bring them across, once:

1. Unpack the new version as usual. **Before** starting it, open your **old** app folder, then its `library` folder.
   Select everything in it (**Ctrl+A**) and copy it (**Ctrl+C**).
2. Open the **new** app folder, then its `library` folder, and paste (**Ctrl+V**). If Windows says that
   `Basic forms` or `How to add pictures.txt` is already there, choose **Skip these files**.
3. Double-click **Start Skilled Drawing.cmd**. The pictures are copied into your library folder, and the first page
   says how many.

Your old folder stays as it was. (Pasting straight into the library folder, through **Open the library folder** on
the Library page, works too; then press **Look for new pictures**.)
- HEIC photographs straight from an iPhone are not read. Save them as JPEG first.

## Pictures from the internet

On the **Draw** page, under **From the internet**, choose a category (Portrait, Figure, Action, Hands, Animals,
Landscape, Objects) or **Random** for all of them. Each session searches the internet for new photographs, so they
never run out:

- Nothing is downloaded in bulk. Each picture is fetched when it is its turn, and not kept.
- A picture you have drawn does not come back: this device remembers which ones you had.
- Each picture names its maker and where it is from, on the drawing screen, the end sheet and the study page. The
  study tools work on them too.
- They are searched with studio words for each category ("dancer studio", "ballet dancer studio", "martial arts
  studio" for Action, and so on), on result pages chosen at random.
- **Only clean pictures are shown**: one subject, near the middle, on a plain ground, like a good reference pin.
  Before a session the app looks at a tiny copy of each picture found and passes over the busy ones (it is strict:
  some good pictures are passed over too, never shown afterwards). Landscapes are not judged this way.
- At most two pictures of one photographer in a session, so one photo shoot does not fill it.
- From Openverse, a picture must also say in its own title or tags that it shows the category's subject (a hand, a
  person, a dancer…), because Openverse finds by loose tags: without this, wristwatches came up for Hands and bees
  for Portrait. Even so, Openverse gets things wrong now and then. Unsplash's own search is much better.

Where they come from:

- **Openverse**, until you add an Unsplash key. Free, no sign-up. Openly licensed pictures, from photograph sites
  only (Flickr, StockSnap, the WordPress photo directory, Nappy), no museums or archives, nothing marked as mature,
  and only licences that allow use in an app and changes. The results are mixed, and without a key Openverse pages
  through at most 240 results a search and does not answer if asked too often. Openverse does not endorse this app.
- **Unsplash**, once you add a free key. Millions of photographs, most of them very good. Unsplash's rules: the
  photographs are shown from Unsplash itself (that is why nothing is downloaded), and each names its photographer
  with a link. A free key may ask 50 times an hour; each search brings up to 30 pictures, which the app keeps in
  memory for the next sessions, so an hour of drawing needs only a few.

### Switching on Unsplash (a free key)

This needs a free Unsplash account, which only you can make.

1. Open [unsplash.com/join](https://unsplash.com/join) and make a free account, or log in.
2. Open [unsplash.com/oauth/applications](https://unsplash.com/oauth/applications) and press **New Application**.
   Tick the boxes to accept Unsplash's API rules.
3. Give it a name and a line about it, for example *Drawing practice* and *Timed drawing practice for my own use*.
   (Unsplash does not allow its own name in it.) Create it.
4. On its page, under **Keys**, copy the **Access Key** (not the Secret key).
5. In Skilled Drawing, open **Library**, find **Pictures from the internet**, paste the key and press **Save the key**.
   The app asks Unsplash once to check it.

The key is kept on this computer, in `.skilled-drawing\settings.json` in your user folder, so newer copies of the
app find it too. It is never in the app's pages or on GitHub. **Take the key away** removes it.

For a website or app that other people use, Unsplash must approve a higher limit (1,000 an hour) after looking at
the app, and its rules forbid apps that copy Unsplash itself (wallpaper apps, for example).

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
- A pin keeps its number in its file name when it is saved by a board download (`…_256353403785313352.jpg`):
  `https://www.pinterest.com/pin/` followed by that number finds it again.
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

### A whole board, sorted into sets

On 1 December 2026 you downloaded your whole drawing-reference board yourself (1,740 pins) and gave it to Claude, which
sorted a copy into seven sets by looking at the pictures: **Portrait, Figure, Action, Hands, Animals, Landscape,
Objects**, each with a folder `Pinterest` inside. They come inside the app's ZIP (`Skilled Drawing 0.3.1 with your
pins.zip`, in its `library` folder): unpack it, double-click **Start Skilled Drawing.cmd**, and the first start copies
them into your library (see "Pictures that come with the app" above). If you already have a set with one of these
names, the pins go into it, in its own `Pinterest` folder; nothing of yours is replaced.

The sorting is a best guess: some pictures could go either way (a dancer standing still, a rider). Move any you
disagree with into another set's `Pinterest` folder.

Each `Pinterest` folder carries a note, `_folder.json`, with the link to every pin in it and the pin's title and
first website where Pinterest gave them. The Library page shows these under "Where it came from", with a link
**Open the pin on Pinterest**. Every pin stays **Not settled yet**. What you write on the Library page counts above
the note. If you move a pin to another folder, the note no longer reaches it, but the pin's number stays in its file
name.

On **Draw**, **Random** mixes all your sets; choose one set to draw only from it.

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
(A folder can also carry a small note of its own, `_folder.json`, saying the same things for everything in it,
and under `"pictures"` the same for single pictures in it, by file name. The starter set has one; so does each
`Pinterest` folder of a sorted board. The app never writes these notes. What you write in the app always counts
above them.)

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
- **Collecting pins from Pinterest.** Not built, on purpose: see above. (Pictures from the internet come from
  Openverse and Unsplash, whose rules allow it.)
- **Your own search words** for the categories from the internet. They are fixed in the app for now.
