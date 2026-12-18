# 🌙 The Nightstand

*A local-first book tracker. Your shelf, on your machine.*

The Nightstand keeps the books you have read, are reading, keep meaning to read, and
have formally abandoned. It lives in a SQLite file on your disk, talks to nothing by
default, and exports a plain JSON file for the website it feeds.

**No accounts. No telemetry. No hosted service. Just books.**

> This repository contains no reading data, no local database and no backup files. The
> shelf lives on your machine; snapshots go to a folder you choose.

![The shelf](docs/shots/shelf.png)

## What it does

- **Track the whole shelf** — title, author, status (reading / finished / want to read /
  dropped), start and finish dates, half-star ratings, page count, format, tags, a short
  review, and one saved quote.
- **Bulk import that actually works** — paste a loose list, one book per line, or drop in a
  Goodreads or StoryGraph CSV export. Every row lands in a review table first; doubtful
  rows are flagged, duplicates are marked to skip, and nothing saves until you say so.
- **Batch defaults** — set a finished date, a rating and tags for a whole pile. They fill
  only what a row is missing, and edits are yours.
- **Offline metadata** — look up a book by ISBN or title from Open Library. Results are
  cached in your own database, so the same lookup works with the wifi off.
- **Publish to your website** — writes `content/books.json` into a project folder you
  choose, with a reminder to commit and push. The app does not touch git.
- **A yearly summary** — books finished, average rating, pages read, busiest month, a
  month-by-month chart, and the formats they arrived in.
- **A shelf that reads nicely** — dark forest palette, warm serif headings, hand-drawn
  rules, creatures in the corners, and empty states that are honest about the situation.

![Bulk import review](docs/shots/import-review.png)

## Run it

Requirements: **Node.js 20+** (developed on 24). No database server, no build tooling beyond npm.

```bash
npm install
npm run dev
```

Open **http://localhost:5178**. Vite serves the interface and proxies to the local API on
port 4646. The app is a normal local web app — bookmark it.

For a production build:

```bash
npm run build
npm start
```

Open **http://127.0.0.1:4646**. The server serves the built interface and the API from the
same origin, and binds to loopback only.

### Mac app

The repo also builds a self-contained Mac desktop app. It runs the same local server inside
Electron, so the shelf, imports, lookups, and publishing all work exactly as above.

```bash
npm run app:build
open "release/mac-arm64/The Nightstand.app"
```

The app is unsigned (a local build, not a notarised download), so it is intended for this
machine. Drag it to `/Applications` or use:

```bash
ditto "release/mac-arm64/The Nightstand.app" "/Applications/The Nightstand.app"
```

The desktop app keeps its shelf in
`~/Library/Application Support/The Nightstand/data/nightstand.db`, separate from the web
app's `data/` folder. Settings shows the exact path. `NIGHTSTAND_DATA` overrides it if you
want to point the app at another folder.

### Where things live

| What | Where |
| --- | --- |
| SQLite database (web) | `data/nightstand.db` in the app folder |
| SQLite database (Mac app) | `~/Library/Application Support/The Nightstand/data/nightstand.db` |
| Override the data folder | `NIGHTSTAND_DATA=/path/to/folder npm start` |
| Override the port | `NIGHTSTAND_PORT=4700 npm start` |
| Website export | `<project folder>/content/books.json` |

The database is a single portable file. Copy it, back it up, move it between machines.
There is no sync service and no lock-in.

## Bulk import, in detail

**Pasted lists.** One book per line. These all work:

```
Piranesi - Susanna Clarke
The Fifth Season by N. K. Jemisin
Mistborn, Brandon Sanderson
The Left Hand of Darkness
The Hobbit, or There and Back Again
1. A Psalm for the Wild-Built
```

The parser handles dashes, “by”, commas, list numbering, trailing years, tabs, and author
initials. When it is unsure — a comma that might belong to the title, two possible “by”s,
no author at all — the row is flagged in the review table for you to fix. It does not
silently guess and hope.

**CSV exports.** Goodreads and StoryGraph columns are detected automatically:

- Goodreads: `My Books → Import/Export → Export Library`. Reads Title, Author, ISBN/ISBN13,
  My Rating, Number of Pages, Date Read, Bookshelves, Exclusive Shelf, My Review.
- StoryGraph: `Manage Account → Export StoryGraph Library`. Reads Title, Authors, ISBN/UID,
  Format, Read Status, Dates Read, Star Rating, Review, Tags (including half stars and
  DNF rows).
- Any other CSV with at least Title and Author columns is treated as a generic CSV.

Two sample files live in [`samples/`](samples/) for trying it out. They use invented
metadata; the reading opinions are real enough.

**Review before saving.** The review table shows every parsed row with its title, author,
status, finish date, rating and tags. Batch defaults fill blank fields only. Duplicates
are matched by normalised title and shown as “already shelved — skipped”. You can remove
any row, fix any field, then shelve the rest in one transaction.

## Backup & sync

**Settings → Backup & sync** takes a folder — Proton Drive, iCloud Drive, an external disk,
anything that syncs or leaves the house. After every change, the app writes two files there:

- `nightstand-backup.db` — a complete, consistent SQLite snapshot of the whole shelf.
- `books.json` — the same portable JSON the website gets, useful for reading and recovery.

The live database stays local. A sync client never sees SQLite mid-write, because the app
writes a finished snapshot to a temp file and swaps it into place. **Back up now** forces a
snapshot; **Restore from backup** replaces the shelf with the most recent one. The restore
keeps your folder settings.

![Backup settings](docs/shots/backup.png)

## Publishing to the website

In **Settings**, set the project folder of your website (for example
`/Users/you/Sites/personal-site`). The export path becomes
`<folder>/content/books.json`.

Press **Publish to website** (in the header or Settings). The app writes this shape:

```json
{
  "updated": "2026-12-18T15:32:56.207Z",
  "books": [
    {
      "title": "Piranesi",
      "author": "Susanna Clarke",
      "status": "finished",
      "started": "2026-01-28",
      "finished": "2026-02-11",
      "rating": 4.5,
      "pages": 245,
      "format": "paperback",
      "tags": ["fantasy", "favourites"],
      "review": "A house that is also a person.",
      "quote": "The Beauty of the House is immeasurable; its Kindness infinite."
    }
  ]
}
```

`status` is one of `reading`, `finished`, `want`, `dropped`. Dates are `YYYY-MM-DD` or
`null`; ratings are half-star steps or `null`. The file is written atomically (temp file,
then rename), so the website never sees a half-written shelf.

Then commit and push. The app will remind you, because it cannot do that part without
becoming the sort of app we both dislike.

The recipe for turning that file into a live reading widget — build-time stats and a small
client-side example — lives in [`docs/website-integration.md`](docs/website-integration.md).

## The year, counted

The **Year** tab counts what you actually finished: books, average rating, pages,
busiest month, a month-by-month bar chart, a format breakdown, and the receipts in order.
Only finish dates are counted, so a finished book with no date stays on the shelf but out
of the chart.

![The year in books](docs/shots/year.png)

## Privacy and the network

- The server binds to **127.0.0.1** only.
- There are **no accounts**, no analytics, no crash reporting, no update checks.
- Fonts, styles and illustrations are bundled. There are no CDN requests.
- The **only** outbound request is an Open Library search you explicitly trigger with
  “Look up”. Results (and failures) are cached in `metadata_cache` inside your database.
  Cached lookups keep working offline; the UI labels stale or cached results honestly.
- Exports and backups are plain file writes to folders you picked. The app never uploads
  anything itself; a sync client is what moves files.
- No book covers are downloaded, so nothing quietly breaks offline.

You can verify all of this with Little Snitch, Radio Silence, or by reading the small
server in [`server/`](server/). The short version is in [`PRIVACY.md`](PRIVACY.md).

## Development

```bash
npm run dev       # Vite + API with file watching
npm run build     # build the interface into dist/
npm start         # serve the built app + API
npm test          # parser, import, backup, export, summary and cache tests
npm run check     # TypeScript, no emit
```

```
server/
  app.js          Express API, SPA serving, publish/reveal endpoints
  db.js           SQLite schema, settings, lookup cache
  books.js        validation, tags, duplicates, stats, export payload
  parse.js        loose list + Goodreads/StoryGraph CSV parsers
  openlibrary.js  cache-first Open Library lookups
  export.js       atomic content/books.json writes
  backup.js       consistent SQLite snapshots + books.json mirror
electron/
  main.cjs        desktop wrapper; runs the server and opens the window
build/
  icon.icns       app icon, generated from icon.svg
src/
  App.tsx         shell, routing, publish flow, toasts
  views/          Shelf, AddBook, Import, YearView, Settings
  components/     forms, stars, creatures, wobbly rules, drawer, modal
  styles.css      the forest
test/             27 node:test cases
```

The import parser is pure and has no database access, which is why it is pleasant to test.
Deduplication happens in the API layer so the review table can show what will be skipped.

## The look

Dark forest, warm lamp, no glass and no gradients worth mentioning. Translucent panels of
`#13231E` over `#0C1613`, cream text, amber for the things you press, violet for the things
you finished. Lora for headings, Quicksand for the rest. Section rules are drawn slightly
wobbly on purpose. Small creatures — a moth, a frog, a snail, a fox, an owl — live in the
empty corners and the empty states. The copy is dry, but it is on your side.

The interface ships with a dark library backdrop (`public/background.jpg`), dimmed and
seen through flat semi-transparent surfaces — no blur, no glass. Every panel, row and
input is boxed with translucent fills so the room stays visible while the text stays
readable. An illustrated fallback lives at `public/background.svg`.

**To use your own image:** save it in the project as `public/background.png`,
`public/background.jpg`, or `public/background.webp`. The server picks the first one it
finds and Settings shows which file is in use; reload the page. In development that is
enough. For the built app, run `npm run build` once so the image is copied into `dist/`
(or let the server serve it from `public/`).

<p align="center">
  <img src="docs/shots/shelf-mobile.png" alt="The Nightstand on a phone" width="300">
</p>

## Accessibility

Every control is reachable by keyboard. <kbd>Enter</kbd> or <kbd>Space</kbd> opens a book,
<kbd>Esc</kbd> closes the drawer, modal or review flow, and the star rating is a proper
keyboard slider — arrow keys adjust by half a star, <kbd>Delete</kbd> clears it. Focus is
trapped inside open dialogs, focus rings are amber and visible, and motion respects
`prefers-reduced-motion`.

## Small honest limitations

- Duplicate detection compares normalised titles, not editions. “The Hobbit” and “The
  Hobbit, or There and Back Again” are different books as far as this shelf is concerned.
  Fix the title in the review table if that matters.
- The yearly summary counts books by their **finish date**. A finished book without a date
  is on the shelf but not in the chart.
- Metadata comes from Open Library, which is volunteer-built and occasionally wrong about
  page counts. Correct it; the shelf believes you.
- There are no covers. This is a design choice and also a small mercy for offline use.
- Node is required. This is a local app, not a hosted service.

## License

Source-available under **The Nightstand Community License**: free to download, compile and
run for personal, non-commercial use; no redistribution or commercial use. See
[`LICENSE`](LICENSE). Commercial licensing or redistribution requests go to the copyright
holder.

## A note on the name

A nightstand is where books wait. Some wait patiently. Some wait for years. The moth in the
corner has seen things.
