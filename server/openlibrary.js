import { getCached, putCache } from './db.js'

const CACHE_PREFIX = 'openlibrary:v1:'
const FIELDS = 'key,title,author_name,first_publish_year,number_of_pages_median,isbn,edition_count'

export class LookupError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.status = status
  }
}

function normalizeDoc(doc, fallbackIsbn) {
  const isbnList = Array.isArray(doc.isbn) ? doc.isbn : []
  return {
    key: doc.key || null,
    title: String(doc.title || '').trim(),
    author: Array.isArray(doc.author_name) ? doc.author_name[0] || '' : '',
    authors: Array.isArray(doc.author_name) ? doc.author_name.slice(0, 4) : [],
    pages: Number.isFinite(doc.number_of_pages_median) ? doc.number_of_pages_median : null,
    year: Number.isFinite(doc.first_publish_year) ? doc.first_publish_year : null,
    isbn: isbnList.find((i) => String(i).length === 13) || isbnList[0] || fallbackIsbn || null,
  }
}

/**
 * Look up by ISBN or title. Cache first, always — the whole point is that
 * the app still knows your books when the wifi doesn't.
 */
export async function lookup(db, { isbn, title, author, force = false } = {}) {
  const cleanIsbn = String(isbn || '').replace(/[^0-9Xx]/g, '')
  const cleanTitle = String(title || '').trim()
  if (!cleanIsbn && !cleanTitle) {
    throw new LookupError('Give us an ISBN or a title to look up.', 400)
  }
  const key =
    CACHE_PREFIX +
    (cleanIsbn
      ? `isbn:${cleanIsbn.toLowerCase()}`
      : `title:${cleanTitle.toLowerCase()}|${String(author || '').trim().toLowerCase()}`)

  if (!force) {
    const cached = getCached(db, key)
    if (cached) {
      return { source: 'cache', fetchedAt: cached.fetchedAt, results: cached.data.results || [] }
    }
  }

  const params = new URLSearchParams({ fields: FIELDS, limit: '8' })
  if (cleanIsbn) params.set('isbn', cleanIsbn)
  else params.set('title', cleanTitle)
  if (!cleanIsbn && author) params.set('author', String(author).trim())
  const url = `https://openlibrary.org/search.json?${params.toString()}`

  let response
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': 'TheNightstand/1.0 (personal book tracker)' },
      signal: AbortSignal.timeout(9000),
    })
  } catch {
    // Offline, DNS holes, Open Library having a nap.
    const stale = getCached(db, key)
    if (stale) {
      return { source: 'cache-stale', fetchedAt: stale.fetchedAt, results: stale.data.results || [] }
    }
    throw new LookupError(
      'Open Library is unreachable. Cached lookups still work; this new one will have to wait for the internet.',
      503,
    )
  }
  if (!response.ok) {
    const stale = getCached(db, key)
    if (stale) {
      return { source: 'cache-stale', fetchedAt: stale.fetchedAt, results: stale.data.results || [] }
    }
    throw new LookupError(
      `Open Library answered with ${response.status}. Not our fault, but still annoying.`,
      502,
    )
  }
  const body = await response.json()
  const seen = new Set()
  const results = []
  for (const doc of body.docs || []) {
    const book = normalizeDoc(doc, cleanIsbn)
    if (!book.title) continue
    if (book.key && seen.has(book.key)) continue
    if (book.key) seen.add(book.key)
    results.push(book)
  }
  const fetchedAt = putCache(db, key, { results })
  return { source: 'network', fetchedAt, results }
}
