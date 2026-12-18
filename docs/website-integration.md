# A live reading tracker for the website

The Nightstand already publishes the data. A live tracker is a small amount of glue on the
website side. Nothing here has been added to the site yet — this is the integration recipe
for when it is wanted.

## The file

Publishing writes `content/books.json` into the website repo:

```json
{
  "updated": "2026-12-18T19:09:38.679Z",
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

- `status` is one of `reading`, `finished`, `want`, `dropped`.
- Dates are `YYYY-MM-DD` or `null`; `rating` is a half-star number or `null`.
- The array includes every book, whatever its status. Filter for what you want to show.
- The file only changes when **Publish** is pressed and the commit is pushed. That is the
  "live" part: the site reads the latest committed copy.

## Build-time stats (recommended for a static site)

If the site has a Node build step, read the file at build time and render real HTML. That
works without JavaScript and survives any client-side failure.

```js
import fs from 'node:fs'

const { updated, books } = JSON.parse(fs.readFileSync('content/books.json', 'utf8'))
const year = String(new Date().getFullYear())
const finished = books.filter((b) => b.status === 'finished')
const finishedThisYear = finished.filter((b) => b.finished?.startsWith(year))
const rated = finishedThisYear.filter((b) => typeof b.rating === 'number')
const currentlyReading = books.filter((b) => b.status === 'reading')
const recent = finished
  .filter((b) => b.finished)
  .sort((a, b) => b.finished.localeCompare(a.finished))
  .slice(0, 4)

const stats = {
  updated,
  finishedThisYear: finishedThisYear.length,
  averageRating: rated.length
    ? Math.round((rated.reduce((sum, b) => sum + b.rating, 0) / rated.length) * 10) / 10
    : null,
  currentlyReading,
  recent,
}
```

## Client-side widget

If the site should stay static and fetch the file in the browser:

```html
<section class="reading-now" aria-live="polite">
  <p class="reading-now__eyebrow">Currently reading</p>
  <p class="reading-now__book">Loading the shelf…</p>
  <p class="reading-now__note"></p>
</section>

<script type="module">
  const el = document.querySelector('.reading-now')
  const bookEl = el.querySelector('.reading-now__book')
  const noteEl = el.querySelector('.reading-now__note')

  try {
    const response = await fetch('/content/books.json', { cache: 'no-store' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const { updated, books } = await response.json()

    const year = String(new Date().getFullYear())
    const finished = books.filter((b) => b.status === 'finished')
    const thisYear = finished.filter((b) => b.finished?.startsWith(year))
    const reading = books.filter((b) => b.status === 'reading')
    const rated = thisYear.filter((b) => typeof b.rating === 'number')
    const average = rated.length
      ? (rated.reduce((sum, b) => sum + b.rating, 0) / rated.length).toFixed(1)
      : null

    bookEl.textContent = reading.length
      ? reading.map((b) => b.title).join(' · ')
      : 'Nothing open at the moment.'
    noteEl.textContent = [
      `${thisYear.length} finished this year`,
      average ? `${average} average rating` : null,
      `updated ${new Date(updated).toLocaleDateString()}`,
    ].filter(Boolean).join(' — ')
  } catch {
    bookEl.textContent = 'The shelf is between books.'
    noteEl.textContent = 'The reading data could not be loaded. It happens.'
  }
</script>
```

## What would make a good "live" tracker

- A one-line **currently reading** title, with a link to that book's note if one exists.
- **Books finished this year**, ideally with the same yearly reset as the app.
- **Average rating**, only from rated books, labelled as such.
- **Recent finishes** with a small half-star display and the finish month.
- The `updated` timestamp, quietly, so the page is honest about freshness.
- A link to the full shelf or a static page generated from the same JSON.

Keep the widget small. The app publishes data; the website should not try to become the
database. When the site is ready, add a `content/books.json` file to the repo and build the
section against it. The app's Publish button will keep it fresh.
