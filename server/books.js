import { randomUUID } from 'node:crypto'

export const STATUSES = ['reading', 'finished', 'want', 'dropped']
export const STATUS_LABELS = {
  reading: 'Reading',
  finished: 'Finished',
  want: 'Want to read',
  dropped: 'Dropped',
}
export const FORMATS = ['paperback', 'hardcover', 'ebook', 'audiobook', 'other']

/** Lowercase, strip accents and punctuation. "The Hobbit!" === "the hobbit". */
export function normalizeTitle(title) {
  return String(title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

export function cleanTags(tags) {
  const list = Array.isArray(tags)
    ? tags
    : String(tags || '')
        .split(',')
        .map((t) => t.trim())
  const seen = new Set()
  const out = []
  for (const raw of list) {
    const tag = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 40)
    if (!tag) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(tag)
    if (out.length >= 20) break
  }
  return out
}

/** Returns an ISO date (YYYY-MM-DD) or null. Accepts a few common shapes. */
export function normalizeDate(value) {
  if (!value) return null
  const raw = String(value).trim()
  if (!raw) return null
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (iso) {
    const [, y, m, d] = iso
    return validDate(+y, +m, +d)
  }
  const slash = raw.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})/)
  if (slash) {
    const [, y, m, d] = slash
    return validDate(+y, +m, +d)
  }
  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) {
    return validDate(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate())
  }
  return null
}

function validDate(y, m, d) {
  if (!y || y < 1000 || y > 3000 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCMonth() !== m - 1) return null
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function normalizeRating(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return null
  const clamped = Math.max(0.5, Math.min(5, n))
  return Math.round(clamped * 2) / 2
}

export function normalizePages(value) {
  if (value === null || value === undefined || value === '') return null
  const n = parseInt(String(value).replace(/[^\d]/g, ''), 10)
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

function cleanText(value, max = 20000) {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  return text.slice(0, max)
}

export function normalizeBookInput(input = {}) {
  const title = String(input.title || '').replace(/\s+/g, ' ').trim()
  if (!title) {
    const err = new Error('A book needs a title. Even the terrible ones.')
    err.status = 400
    throw err
  }
  let status = STATUSES.includes(input.status) ? input.status : null
  if (!status) status = input.finished ? 'finished' : 'want'
  let started = normalizeDate(input.started)
  let finished = normalizeDate(input.finished)
  // A finished book with no finish date is fine. But a finish date implies finished.
  if (finished && !input.status) {
    // caller decided; nothing to do
  }
  if (status === 'finished' && started && finished && finished < started) {
    ;[started, finished] = [finished, started]
  }
  return {
    title: title.slice(0, 300),
    title_norm: normalizeTitle(title),
    author: String(input.author || '').replace(/\s+/g, ' ').trim().slice(0, 200),
    status,
    started,
    finished,
    rating: normalizeRating(input.rating),
    pages: normalizePages(input.pages),
    format: input.format ? String(input.format).toLowerCase().trim().slice(0, 30) : null,
    tags: cleanTags(input.tags),
    review: cleanText(input.review),
    quote: cleanText(input.quote, 5000),
    isbn: String(input.isbn || '').replace(/[^0-9Xx]/g, '').slice(0, 13) || null,
  }
}

function attachTags(db, books) {
  if (books.length === 0) return books
  const ids = books.map((b) => b.id)
  const placeholders = ids.map(() => '?').join(',')
  const rows = db
    .prepare(
      `SELECT bt.book_id, t.name FROM book_tags bt
       JOIN tags t ON t.id = bt.tag_id
       WHERE bt.book_id IN (${placeholders})
       ORDER BY t.name COLLATE NOCASE`,
    )
    .all(...ids)
  const map = new Map()
  for (const row of rows) {
    if (!map.has(row.book_id)) map.set(row.book_id, [])
    map.get(row.book_id).push(row.name)
  }
  for (const book of books) book.tags = map.get(book.id) || []
  return books
}

const BOOK_FIELDS = [
  'id', 'title', 'author', 'status', 'started', 'finished', 'rating', 'pages',
  'format', 'review', 'quote', 'isbn', 'created_at', 'updated_at',
]

function hydrate(row) {
  if (!row) return null
  const book = {}
  for (const field of BOOK_FIELDS) book[field] = row[field] ?? null
  book.tags = []
  return book
}

export function findDuplicate(db, title, excludeId = null) {
  const norm = normalizeTitle(title)
  if (!norm) return null
  const row = excludeId
    ? db.prepare('SELECT * FROM books WHERE title_norm = ? AND id != ? LIMIT 1').get(norm, excludeId)
    : db.prepare('SELECT * FROM books WHERE title_norm = ? LIMIT 1').get(norm)
  return row ? hydrate(row) : null
}

export function listBooks(db, { search = '', status = '', tag = '', sort = 'recent' } = {}) {
  const where = []
  const params = []
  if (status && STATUSES.includes(status)) {
    where.push('b.status = ?')
    params.push(status)
  }
  if (search) {
    where.push('(b.title LIKE ? OR b.author LIKE ? OR b.review LIKE ? OR b.quote LIKE ? OR b.isbn LIKE ?)')
    const like = `%${search}%`
    params.push(like, like, like, like, like)
  }
  if (tag) {
    where.push('EXISTS (SELECT 1 FROM book_tags bt JOIN tags t ON t.id = bt.tag_id WHERE bt.book_id = b.id AND t.name = ? COLLATE NOCASE)')
    params.push(tag)
  }
  const order = {
    recent: 'CASE WHEN b.finished IS NULL THEN 1 ELSE 0 END, b.finished DESC, b.created_at DESC',
    added: 'b.created_at DESC',
    title: 'b.title COLLATE NOCASE ASC',
    author: 'b.author COLLATE NOCASE ASC, b.title COLLATE NOCASE ASC',
    rating: 'CASE WHEN b.rating IS NULL THEN 1 ELSE 0 END, b.rating DESC, b.title COLLATE NOCASE ASC',
  }[sort] || 'b.created_at DESC'

  const sql = `SELECT b.* FROM books b ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}`
  return attachTags(db, db.prepare(sql).all(...params).map(hydrate))
}

export function getBook(db, id) {
  const row = db.prepare('SELECT * FROM books WHERE id = ?').get(id)
  if (!row) return null
  return attachTags(db, [hydrate(row)])[0]
}

function setTags(db, bookId, tags) {
  db.prepare('DELETE FROM book_tags WHERE book_id = ?').run(bookId)
  if (!tags || tags.length === 0) return
  const insertTag = db.prepare('INSERT INTO tags (name) VALUES (?) ON CONFLICT(name) DO NOTHING')
  const findTag = db.prepare('SELECT id FROM tags WHERE name = ? COLLATE NOCASE')
  const link = db.prepare('INSERT OR IGNORE INTO book_tags (book_id, tag_id) VALUES (?, ?)')
  for (const tag of tags) {
    insertTag.run(tag)
    const row = findTag.get(tag)
    if (row) link.run(bookId, row.id)
  }
}

export function createBook(db, input, { allowDuplicate = false } = {}) {
  const data = normalizeBookInput(input)
  if (!allowDuplicate) {
    const existing = findDuplicate(db, data.title)
    if (existing) {
      const err = new Error(`“${existing.title}” is already on the shelf.`)
      err.status = 409
      err.existing = existing
      throw err
    }
  }
  const id = randomUUID()
  const now = new Date().toISOString()
  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO books (id, title, title_norm, author, status, started, finished, rating, pages, format, review, quote, isbn, created_at, updated_at)
       VALUES (@id, @title, @title_norm, @author, @status, @started, @finished, @rating, @pages, @format, @review, @quote, @isbn, @created_at, @updated_at)`,
    ).run({ ...data, id, created_at: now, updated_at: now })
    setTags(db, id, data.tags)
  })
  tx()
  return getBook(db, id)
}

export function updateBook(db, id, input) {
  const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id)
  if (!existing) return null
  const merged = { ...hydrate(existing), tags: getBook(db, id)?.tags, ...input }
  const data = normalizeBookInput(merged)
  const now = new Date().toISOString()
  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE books SET title = @title, title_norm = @title_norm, author = @author, status = @status,
         started = @started, finished = @finished, rating = @rating, pages = @pages, format = @format,
         review = @review, quote = @quote, isbn = @isbn, updated_at = @updated_at
       WHERE id = @id`,
    ).run({ ...data, id, updated_at: now })
    setTags(db, id, data.tags)
  })
  tx()
  return getBook(db, id)
}

export function deleteBook(db, id) {
  return db.prepare('DELETE FROM books WHERE id = ?').run(id).changes > 0
}

export function deleteAllBooks(db) {
  db.transaction(() => {
    db.prepare('DELETE FROM book_tags').run()
    db.prepare('DELETE FROM books').run()
    db.prepare('DELETE FROM tags').run()
  })()
}

export function listTags(db) {
  return db
    .prepare(
      `SELECT t.name, COUNT(bt.book_id) AS count FROM tags t
       LEFT JOIN book_tags bt ON bt.tag_id = t.id
       GROUP BY t.id ORDER BY count DESC, t.name COLLATE NOCASE`,
    )
    .all()
}

export function countsByStatus(db) {
  const rows = db.prepare('SELECT status, COUNT(*) AS n FROM books GROUP BY status').all()
  const counts = { reading: 0, finished: 0, want: 0, dropped: 0, all: 0 }
  for (const row of rows) {
    if (row.status in counts) counts[row.status] = row.n
    counts.all += row.n
  }
  return counts
}

export function yearlySummary(db, year) {
  const y = String(year || new Date().getFullYear())
  const rows = attachTags(
    db,
    db
      .prepare(
        `SELECT * FROM books WHERE status = 'finished' AND finished LIKE ? ORDER BY finished ASC`,
      )
      .all(`${y}-%`)
      .map(hydrate),
  )
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, count: 0 }))
  let ratingSum = 0
  let ratingCount = 0
  let pages = 0
  const formats = {}
  for (const book of rows) {
    const month = Number(String(book.finished).slice(5, 7))
    if (month >= 1 && month <= 12) months[month - 1].count += 1
    if (book.rating) {
      ratingSum += book.rating
      ratingCount += 1
    }
    if (book.pages) pages += book.pages
    if (book.format) formats[book.format] = (formats[book.format] || 0) + 1
  }
  const years = db
    .prepare(
      `SELECT DISTINCT substr(finished, 1, 4) AS year FROM books
       WHERE status = 'finished' AND finished IS NOT NULL AND length(finished) >= 4
       ORDER BY year DESC`,
    )
    .all()
    .map((r) => Number(r.year))
  return {
    year: Number(y),
    finished: rows.length,
    averageRating: ratingCount ? Math.round((ratingSum / ratingCount) * 100) / 100 : null,
    ratedCount: ratingCount,
    pages,
    months,
    formats,
    years,
    books: rows.map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      rating: b.rating,
      finished: b.finished,
      format: b.format,
      pages: b.pages,
      tags: b.tags,
    })),
  }
}

/** The exact shape the website expects. Do not add whimsy here. */
export function exportPayload(db) {
  const books = listBooks(db, { sort: 'recent' }).map((b) => ({
    title: b.title,
    author: b.author,
    status: b.status,
    started: b.started,
    finished: b.finished,
    rating: b.rating,
    pages: b.pages,
    format: b.format,
    tags: b.tags,
    review: b.review,
    quote: b.quote,
  }))
  return { updated: new Date().toISOString(), books }
}
