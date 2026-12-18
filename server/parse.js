/**
 * Import parsing. Two moods:
 *  - a pasted list, one book per line, in whatever shape the human felt like
 *  - a Goodreads or StoryGraph CSV export
 *
 * Everything here is pure (no DB), so it can be tested without apologies.
 */
import { normalizeDate, normalizeRating, normalizePages, cleanTags } from './books.js'

const STATUS_ALIASES = new Map(
  Object.entries({
    read: 'finished',
    finished: 'finished',
    'currently-reading': 'reading',
    'currently reading': 'reading',
    reading: 'reading',
    'in progress': 'reading',
    paused: 'reading',
    'to-read': 'want',
    'to read': 'want',
    'want to read': 'want',
    want: 'want',
    tbr: 'want',
    unread: 'want',
    'did-not-finish': 'dropped',
    dnf: 'dropped',
    dropped: 'dropped',
    abandoned: 'dropped',
  }),
)

const FORMAT_ALIASES = [
  [/audio/i, 'audiobook'],
  [/e-?book|digital|kindle/i, 'ebook'],
  [/hard/i, 'hardcover'],
  [/paper|soft/i, 'paperback'],
]

const HEADER_ALIASES = {
  title: ['title', 'book title', 'name', 'book'],
  author: ['author', 'authors', 'author name', 'author(s)', 'writer'],
  isbn: ['isbn13', 'isbn', 'isbn/uid', 'uid'],
  rating: ['my rating', 'star rating', 'rating', 'stars'],
  pages: ['number of pages', 'pages', 'page count'],
  status: ['exclusive shelf', 'read status', 'shelf', 'status'],
  finished: ['date read', 'last date read', 'date finished', 'finished'],
  started: ['date started', 'started'],
  datesRead: ['dates read'],
  tags: ['bookshelves', 'tags', 'shelves'],
  review: ['my review', 'review', 'notes'],
  format: ['format', 'binding', 'book format'],
}

const NON_TAG_SHELVES = new Set(['read', 'currently-reading', 'to-read', 'did-not-finish'])

function cleanCell(value) {
  let text = String(value ?? '').trim()
  // Goodreads wraps ISBNs as ="978..." to stop Excel eating them.
  const wrapped = text.match(/^="(.*)"$/)
  if (wrapped) return wrapped[1].trim()
  if (text.startsWith('=') && !text.startsWith('=="')) text = text.slice(1)
  return text.trim()
}

export function stripHtml(value) {
  return String(value || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

/** RFC-4180-ish CSV: quotes, doubled quotes, newlines inside cells. */
export function parseCsv(text) {
  const records = []
  let row = []
  let cell = ''
  let inQuotes = false
  const src = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      records.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    records.push(row)
  }
  return records.filter((r) => r.some((c) => String(c).trim() !== ''))
}

function splitDelimited(line, delimiter) {
  if (delimiter === ',') return parseCsv(line)[0] || []
  return line.split(delimiter)
}

function detectDelimiter(headerLine) {
  const candidates = [',', '\t', ';']
  let best = ','
  let bestCount = 0
  for (const d of candidates) {
    const count = headerLine.split(d).length - 1
    if (count > bestCount) {
      best = d
      bestCount = count
    }
  }
  return bestCount > 0 ? best : null
}

function normalizeHeader(h) {
  return cleanCell(h).toLowerCase().replace(/\s+/g, ' ')
}

function headerMap(headers) {
  const map = {}
  const normalized = headers.map(normalizeHeader)
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) {
      const index = normalized.indexOf(alias)
      if (index !== -1) {
        map[field] = index
        break
      }
    }
  }
  return map
}

export function detectCsv(text) {
  const firstLine = String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean)
  if (!firstLine) return null
  const delimiter = detectDelimiter(firstLine)
  if (!delimiter) return null
  const headers = splitDelimited(firstLine, delimiter).map(normalizeHeader)
  const hasTitle = HEADER_ALIASES.title.some((a) => headers.includes(a))
  const hasAuthor = HEADER_ALIASES.author.some((a) => headers.includes(a))
  if (!hasTitle) return null
  const isStoryGraph = headers.includes('read status') || headers.includes('star rating')
  const isGoodreads = headers.includes('exclusive shelf') || headers.includes('my rating')
  return {
    kind: isStoryGraph ? 'storygraph' : isGoodreads ? 'goodreads' : 'csv',
    delimiter,
    headers,
    hasAuthor,
  }
}

const NAME_SUFFIXES = new Set([
  'a novel', 'a memoir', 'a story', 'a biography', 'a history', 'poems', 'essays',
  'stories', 'a thriller', 'a mystery', 'volume one', 'book one', 'part one',
])

function looksLikeAuthor(value) {
  const text = value.trim()
  if (!text) return false
  if (text.length > 80) return false
  if (/\d/.test(text)) return false
  if (NAME_SUFFIXES.has(text.toLowerCase())) return false
  const words = text.split(/\s+/)
  if (words.length > 5) return false
  if (words.length === 1 && text.length < 3) return false
  if (/^(a|an|the|or|and|of|in|on|for|with|to)\b/i.test(text)) return false
  return true
}

function cleanTitle(value) {
  return value
    .replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s,;:–—-]+$/, '')
    .replace(/^[\s,;:–—-]+/, '')
    .trim()
}

function stripTrailingYear(value) {
  const match = value.match(/^(.*?)[\s,]*\((1[5-9]\d\d|20\d\d)\)\s*$/)
  if (match && match[1].trim()) return match[1].trim()
  return value
}

/**
 * Turn one pasted line into title/author. Guesses are labelled as guesses.
 */
export function parseLine(raw) {
  let line = String(raw || '')
    .replace(/^\uFEFF/, '')
    .trim()
  line = line
    .replace(/^(?:[-*•·+]\s+|\d+[.)]\s+|\[[ xX]\]\s+)/, '')
    .replace(/^["'“]+|["'”]+$/g, '')
    .trim()
  if (!line) return null

  const flags = []
  let title = ''
  let author = ''

  // Tab-separated pastes (copied out of a spreadsheet, usually).
  if (line.includes('\t')) {
    const parts = line.split(/\t+/)
    title = parts[0]
    author = parts[1].trim()
  }

  // "Title - Author" / "Title — Author"
  if (!title) {
    const dashes = [...line.matchAll(/\s[–—-]\s/g)]
    if (dashes.length > 0) {
      const first = dashes[0]
      title = line.slice(0, first.index)
      author = line.slice(first.index + first[0].length)
      if (dashes.length > 1) {
        flags.push({
          code: 'ambiguous-split',
          message: 'More than one dash. We split at the first one — worth a look.',
        })
      }
    }
  }

  // "Title by Author" (last " by " wins: "The Book by the Sea by Jane Doe")
  if (!title) {
    const bys = [...line.matchAll(/\s+by\s+/gi)]
    if (bys.length > 0) {
      const last = bys[bys.length - 1]
      title = line.slice(0, last.index)
      author = line.slice(last.index + last[0].length)
      if (bys.length > 1) {
        flags.push({
          code: 'ambiguous-split',
          message: 'More than one “by”. We took the last one as the author.',
        })
      }
    }
  }

  // "Title (Author)" — but a trailing year is not an author.
  if (!title) {
    const paren = line.match(/^(.*\S)\s*\(([^()]{2,60})\)\s*$/)
    if (paren) {
      const inside = paren[2].trim()
      if (/^(1[5-9]\d\d|20\d\d)$/.test(inside)) {
        title = paren[1]
      } else {
        title = paren[1]
        author = inside
        if (!looksLikeAuthor(inside)) {
          flags.push({
            code: 'parenthetical',
            message: 'We read the bit in brackets as an author. It might not be.',
          })
        }
      }
    }
  }

  // "Title, Author"
  if (!title) {
    const commas = [...line.matchAll(/,/g)]
    if (commas.length > 0) {
      const lastComma = commas[commas.length - 1]
      const left = line.slice(0, lastComma.index)
      const right = line.slice(lastComma.index + 1)
      if (looksLikeAuthor(right)) {
        title = left
        author = right
        if (commas.length > 1 || right.trim().split(/\s+/).length > 2) {
          flags.push({
            code: 'comma-split',
            message: 'We split at the last comma. Commas in titles are a hazard.',
          })
        }
      } else {
        title = line
        flags.push({
          code: 'comma-title',
          message: 'There’s a comma, but no obvious author after it. Left the title alone.',
        })
      }
    }
  }

  if (!title) title = line

  title = stripTrailingYear(cleanTitle(title))
  author = stripTrailingYear(cleanTitle(author))
    .replace(/^by\s+/i, '')
    .trim()
  author = author.replace(/\s*\((?:author|illustrator)\)\s*$/i, '').trim()

  if (!title) return null
  if (!author) {
    flags.push({
      code: 'no-author',
      message: 'No author found. Could be a title-only book, or a line that got away.',
    })
  }

  return {
    title,
    author,
    status: 'finished',
    started: null,
    finished: null,
    rating: null,
    pages: null,
    format: null,
    tags: [],
    review: null,
    quote: null,
    isbn: null,
    raw: String(raw).trim(),
    flags,
    confidence: flags.length ? 'check' : 'ok',
    source: 'paste',
  }
}

export function parsePastedList(text) {
  const lines = String(text || '').split(/\r?\n/)
  const rows = []
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (!raw.trim()) continue
    const parsed = parseLine(raw)
    if (!parsed) continue
    if (/^\s*(title|book)\s*(?:[-,–—]|\t|by)\s*authors?\s*$/i.test(raw)) continue
    parsed.line = i + 1
    rows.push(parsed)
  }
  return { kind: 'paste', rows }
}

function parseStatusValue(value) {
  const key = String(value || '').trim().toLowerCase()
  return STATUS_ALIASES.get(key) || null
}

function normalizeFormat(value) {
  const text = String(value || '').trim()
  if (!text) return null
  for (const [pattern, format] of FORMAT_ALIASES) {
    if (pattern.test(text)) return format
  }
  return 'other'
}

function firstDate(value) {
  const match = String(value || '').match(/\d{4}[/-]\d{1,2}[/-]\d{1,2}/)
  return match ? normalizeDate(match[0]) : null
}

function datesReadRange(value) {
  const matches = String(value || '').match(/\d{4}[/-]\d{1,2}[/-]\d{1,2}/g) || []
  if (matches.length === 0) return { started: null, finished: null }
  return {
    started: normalizeDate(matches[0]),
    finished: normalizeDate(matches[matches.length - 1]),
  }
}

function csvRowToBook(record, map, meta, lineNumber) {
  const get = (field) => (map[field] !== undefined ? cleanCell(record[map[field]]) : '')
  const flags = []
  const title = cleanTitle(stripTrailingYear(get('title')))
  if (!title) return null

  const author = cleanTitle(get('author'))
  if (!author) {
    flags.push({
      code: 'no-author',
      message: 'This row has no author. Maybe the book is shy.',
    })
  }

  let status = parseStatusValue(get('status'))
  if (!status) {
    if (meta.kind === 'storygraph' || meta.kind === 'goodreads') {
      status = get('finished') ? 'finished' : 'want'
      flags.push({
        code: 'status-guess',
        message: 'No shelf in this row, so we guessed from the dates.',
      })
    } else {
      status = get('finished') ? 'finished' : 'want'
    }
  }

  let finished = firstDate(get('finished'))
  let started = firstDate(get('started'))
  if (meta.kind === 'storygraph' && get('datesRead')) {
    const range = datesReadRange(get('datesRead'))
    started = started || range.started
    finished = finished || range.finished
  }
  if (get('finished') && !finished) {
    flags.push({ code: 'bad-date', message: 'The finish date was unreadable, so it’s blank.' })
  }

  const rawRating = get('rating')
  const rating = normalizeRating(rawRating)
  if (rawRating && String(rawRating).trim() !== '0' && rating === null) {
    flags.push({ code: 'bad-rating', message: 'The rating didn’t parse. Rate it again if it mattered.' })
  }

  const tags = cleanTags(get('tags'))
    .filter((t) => !NON_TAG_SHELVES.has(t.toLowerCase()))
    .slice(0, 20)

  return {
    title,
    author,
    status,
    started,
    finished,
    rating,
    pages: normalizePages(get('pages')),
    format: normalizeFormat(get('format')),
    tags,
    review: stripHtml(get('review')) || null,
    quote: null,
    isbn: cleanCell(get('isbn')).replace(/[^0-9Xx]/g, '') || null,
    raw: record.map((c) => String(c).trim()).join(' · '),
    line: lineNumber,
    flags,
    confidence: flags.length ? 'check' : 'ok',
    source: meta.kind,
  }
}

export function parseCsvImport(text) {
  const meta = detectCsv(text)
  if (!meta) {
    return { kind: 'unknown', rows: [], error: 'No title column found. We need at least that much.' }
  }
  const records = parseCsv(text)
  if (records.length === 0) return { kind: meta.kind, rows: [], error: 'The file was empty.' }
  const headers = records[0].map(cleanCell)
  const map = headerMap(headers)
  // A second delimiter pass for tab/semicolon exports: rebuild cells from raw lines.
  if (meta.delimiter !== ',') {
    const lines = String(text).split(/\r?\n/).filter((l) => l.trim() !== '')
    const rebuilt = lines.map((line) => splitDelimited(line, meta.delimiter))
    records.length = 0
    records.push(...rebuilt)
    if (records[0]) {
      const rebuiltMap = headerMap(records[0].map(cleanCell))
      Object.keys(map).forEach((k) => delete map[k])
      Object.assign(map, rebuiltMap)
    }
  }
  if (map.title === undefined) {
    return { kind: meta.kind, rows: [], error: 'No title column found. We need at least that much.' }
  }
  const rows = []
  for (let i = 1; i < records.length; i++) {
    const row = csvRowToBook(records[i], map, meta, i + 1)
    if (row) rows.push(row)
  }
  return { kind: meta.kind, rows, totalRows: records.length - 1 }
}

export function parseImport(text) {
  const trimmed = String(text || '').trim()
  if (!trimmed) {
    return { kind: 'unknown', rows: [], error: 'Nothing to read yet. Paste a list or drop a CSV.' }
  }
  if (detectCsv(trimmed)) return parseCsvImport(trimmed)
  return parsePastedList(trimmed)
}
