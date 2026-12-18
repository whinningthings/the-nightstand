import test from 'node:test'
import assert from 'node:assert/strict'
import {
  detectCsv,
  parseCsv,
  parseImport,
  parseLine,
  parsePastedList,
} from '../server/parse.js'
import { normalizeTitle, normalizeDate, normalizeRating, cleanTags } from '../server/books.js'

test('parseLine handles the loose formats', () => {
  assert.deepEqual(
    [parseLine('Piranesi - Susanna Clarke').title, parseLine('Piranesi - Susanna Clarke').author],
    ['Piranesi', 'Susanna Clarke'],
  )
  assert.equal(parseLine('The Hobbit by J.R.R. Tolkien').author, 'J.R.R. Tolkien')
  assert.equal(parseLine('Mistborn, Brandon Sanderson').author, 'Brandon Sanderson')
  assert.equal(parseLine('The Left Hand of Darkness').title, 'The Left Hand of Darkness')
  assert.equal(parseLine('The Left Hand of Darkness').author, '')
  assert.equal(parseLine('The Left Hand of Darkness').confidence, 'check')
  assert.ok(parseLine('The Left Hand of Darkness').flags.some((f) => f.code === 'no-author'))
})

test('parseLine strips list markers and trailing years', () => {
  const line = parseLine('1. The Fifth Season — N. K. Jemisin (2015)')
  assert.equal(line.title, 'The Fifth Season')
  assert.equal(line.author, 'N. K. Jemisin')
})

test('parseLine leaves a comma that belongs to the title alone', () => {
  const line = parseLine('The Hobbit, or There and Back Again')
  assert.equal(line.title, 'The Hobbit, or There and Back Again')
  assert.equal(line.author, '')
  assert.ok(line.flags.some((f) => f.code === 'comma-title'))
})

test('parseLine flags multiple separators instead of pretending to be sure', () => {
  const line = parseLine('Some Book by Someone by Another')
  assert.equal(line.title, 'Some Book by Someone')
  assert.equal(line.author, 'Another')
  assert.ok(line.flags.some((f) => f.code === 'ambiguous-split'))
  assert.equal(line.confidence, 'check')
})

test('parseLine handles tab-separated pastes', () => {
  const line = parseLine('Piranesi\tSusanna Clarke\t245')
  assert.equal(line.title, 'Piranesi')
  assert.equal(line.author, 'Susanna Clarke')
})

test('parsePastedList skips a header and blank lines', () => {
  const { rows } = parsePastedList('Title - Author\n\nPiranesi - Susanna Clarke\nMistborn, Brandon Sanderson\n')
  assert.equal(rows.length, 2)
  assert.deepEqual(rows.map((r) => r.title), ['Piranesi', 'Mistborn'])
})

test('CSV parser respects quotes, commas and newlines', () => {
  const records = parseCsv('Title,Review\n"Piranesi","A house, a sea.\nLoved it."\nMistborn,"Fine."\n')
  assert.equal(records.length, 3)
  assert.equal(records[1][1], 'A house, a sea.\nLoved it.')
  assert.equal(records[2][0], 'Mistborn')
})

const GOODREADS = `Title,Author,ISBN,ISBN13,My Rating,Average Rating,Number of Pages,Year Published,Date Read,Date Added,Bookshelves,Exclusive Shelf,My Review
Piranesi,Susanna Clarke,="1635575632",="9781635575637",5,4.2,245,2020,2026/02/11,2026/01/01,"fantasy, favourites",read,"A house, a sea.
Loved it."
The Left Hand of Darkness,Ursula K. Le Guin,,,0,4.3,304,1969,,2026/01/09,sci-fi,to-read,
Mistborn,Brandon Sanderson,,,4,4.4,541,2006,2026/03/01,2026/01/02,fantasy,currently-reading,
`

test('Goodreads CSV is detected and mapped', () => {
  const meta = detectCsv(GOODREADS)
  assert.equal(meta.kind, 'goodreads')
  const { rows } = parseImport(GOODREADS)
  assert.equal(rows.length, 3)

  assert.equal(rows[0].title, 'Piranesi')
  assert.equal(rows[0].author, 'Susanna Clarke')
  assert.equal(rows[0].isbn, '9781635575637')
  assert.equal(rows[0].status, 'finished')
  assert.equal(rows[0].rating, 5)
  assert.equal(rows[0].pages, 245)
  assert.equal(rows[0].finished, '2026-02-11')
  assert.deepEqual(rows[0].tags, ['fantasy', 'favourites'])
  assert.match(rows[0].review, /A house, a sea\.\nLoved it\./)

  assert.equal(rows[1].status, 'want')
  assert.equal(rows[1].rating, null)
  assert.equal(rows[2].status, 'reading')
  assert.equal(rows[2].rating, 4)
})

const STORYGRAPH = `Title,Authors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Star Rating,Review,Moods,Tags
The Fifth Season,N. K. Jemisin,9780316229296,paperback,read,2026/01/01,2026/01/19,2026/01/02-2026/01/19,1,5.0,"Grief, geology, and magic.",tense,"fantasy, series"
A Psalm for the Wild-Built,Becky Chambers,9781250236227,ebook,did-not-finish,2026/02/01,2026/02/04,2026/02/01-2026/02/04,1,2.5,Not for me.,hopeful,cozy
`

test('StoryGraph CSV is detected, including half stars and date ranges', () => {
  const meta = detectCsv(STORYGRAPH)
  assert.equal(meta.kind, 'storygraph')
  const { rows } = parseImport(STORYGRAPH)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].status, 'finished')
  assert.equal(rows[0].rating, 5)
  assert.equal(rows[0].started, '2026-01-02')
  assert.equal(rows[0].finished, '2026-01-19')
  assert.equal(rows[0].format, 'paperback')
  assert.deepEqual(rows[0].tags, ['fantasy', 'series'])
  assert.equal(rows[1].status, 'dropped')
  assert.equal(rows[1].rating, 2.5)
  assert.equal(rows[1].format, 'ebook')
})

test('a pasted list is not mistaken for a CSV', () => {
  const parsed = parseImport('Piranesi - Susanna Clarke\nMistborn, Brandon Sanderson')
  assert.equal(parsed.kind, 'paste')
  assert.equal(parsed.rows.length, 2)
})

test('empty input is an error with a pulse', () => {
  const parsed = parseImport('   ')
  assert.ok(parsed.error)
  assert.equal(parsed.rows.length, 0)
})

test('titles normalise for duplicate checks', () => {
  assert.equal(normalizeTitle('The Hobbit!'), normalizeTitle('the hobbit'))
  assert.equal(normalizeTitle('Café & Bar'), 'cafe and bar')
  assert.equal(normalizeTitle('Piranesi: A Novel'), 'piranesi a novel')
})

test('dates and ratings are forgiving but not gullible', () => {
  assert.equal(normalizeDate('2026/2/3'), '2026-02-03')
  assert.equal(normalizeDate('03/02/2026'), '2026-03-02')
  assert.equal(normalizeDate('not a date'), null)
  assert.equal(normalizeDate('2026-02-30'), null)
  assert.equal(normalizeRating('4.7'), 4.5)
  assert.equal(normalizeRating(0), null)
  assert.equal(normalizeRating(9), 5)
})

test('tags are trimmed, de-duplicated and capped', () => {
  assert.deepEqual(cleanTags('fantasy, Fantasy,  owned ,,'), ['fantasy', 'owned'])
})
