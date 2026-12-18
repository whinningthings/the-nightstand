import { useMemo, useState } from 'react'
import type { Book, Counts, Status } from '../types'
import { STATUS_LABEL, STATUS_ORDER, plural } from '../lib'
import { BookRow } from '../components/BookRow'
import { Wobble } from '../components/Wobble'
import { Moth, Snail } from '../components/Creature'
import { cx } from '../lib'

type Props = {
  books: Book[]
  counts: Counts
  tags: { name: string; count: number }[]
  loading: boolean
  onOpen: (book: Book) => void
  onAdd: () => void
  onImport: () => void
}

type Sort = 'recent' | 'title' | 'rating' | 'added'

const SORTS: { value: Sort; label: string }[] = [
  { value: 'recent', label: 'Recently finished' },
  { value: 'added', label: 'Recently added' },
  { value: 'title', label: 'Title A–Z' },
  { value: 'rating', label: 'Highest rated' },
]

function compareBooks(a: Book, b: Book, sort: Sort): number {
  if (sort === 'title') return a.title.localeCompare(b.title)
  if (sort === 'rating') {
    if (a.rating === b.rating) return a.title.localeCompare(b.title)
    if (a.rating === null) return 1
    if (b.rating === null) return -1
    return b.rating - a.rating
  }
  if (sort === 'added') return b.created_at.localeCompare(a.created_at)
  const af = a.finished || ''
  const bf = b.finished || ''
  if (af !== bf) {
    if (!af) return 1
    if (!bf) return -1
    return bf.localeCompare(af)
  }
  return b.created_at.localeCompare(a.created_at)
}

export function Shelf({ books, counts, tags, loading, onOpen, onAdd, onImport }: Props) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | Status>('all')
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState<Sort>('recent')

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return books
      .filter((book) => {
        if (status !== 'all' && book.status !== status) return false
        if (tag && !book.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return false
        if (!needle) return true
        const haystack = [book.title, book.author, book.review, book.quote, book.isbn, ...book.tags]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        return haystack.includes(needle)
      })
      .sort((a, b) => compareBooks(a, b, sort))
  }, [books, search, status, tag, sort])

  const groups = useMemo(() => {
    if (status !== 'all') return [{ status, books: filtered }]
    return STATUS_ORDER.map((s) => ({
      status: s,
      books: filtered.filter((b) => b.status === s),
    })).filter((group) => group.books.length > 0)
  }, [filtered, status])

  if (!loading && books.length === 0) {
    return (
      <div className="empty-shelf">
        <Moth size={170} className="empty-creature" />
        <p className="eyebrow">THE SHELF</p>
        <h1 className="page-title serif">Nothing here yet.</h1>
        <p className="page-sub">
          An empty shelf. The moth is pretending not to judge, which is generous of it.
        </p>
        <div className="empty-actions">
          <button type="button" className="btn btn-primary" onClick={onAdd}>Add a book</button>
          <button type="button" className="btn btn-secondary" onClick={onImport}>Import a pile</button>
        </div>
        <p className="empty-footnote">
          Everything you add stays in a SQLite file on this machine. No accounts, no telemetry, no one watching.
        </p>
      </div>
    )
  }

  return (
    <div className="shelf">
      <header className="page-head shelf-head">
        <div>
          <p className="eyebrow">THE SHELF</p>
          <h1 className="page-title serif">Books, kept close.</h1>
          <p className="page-sub">
            {plural(counts.all, 'book')}
            {counts.reading ? ` · ${counts.reading} in progress` : ''}
            {counts.finished ? ` · ${counts.finished} finished` : ''}
            {counts.want ? ` · ${counts.want} waiting patiently` : ''}
            {counts.dropped ? ` · ${counts.dropped} laid down` : ''}
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={onImport}>Import a pile</button>
          <button type="button" className="btn btn-primary" onClick={onAdd}>Add a book</button>
        </div>
      </header>

      <div className="wobble-wrap"><Wobble seed={7} /></div>

      <div className="shelf-tools">
        <div className="search-field">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="search-icon">
            <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M15.5 15.5L21 21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles, authors, reviews, quotes…"
            aria-label="Search the shelf"
          />
        </div>
        <div className="tool-select">
          <label htmlFor="shelf-sort" className="sr-only">Sort</label>
          <select id="shelf-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        {tags.length > 0 && (
          <div className="tool-select">
            <label htmlFor="shelf-tag" className="sr-only">Filter by tag</label>
            <select id="shelf-tag" value={tag} onChange={(e) => setTag(e.target.value)}>
              <option value="">All tags</option>
              {tags.map((t) => (
                <option key={t.name} value={t.name}>{t.name} ({t.count})</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="filter-row" role="group" aria-label="Filter by status">
        <button
          type="button"
          className={cx('filter-pill', status === 'all' && 'is-active')}
          onClick={() => setStatus('all')}
        >
          All <span className="filter-count">{counts.all}</span>
        </button>
        {STATUS_ORDER.map((s) => (
          <button
            key={s}
            type="button"
            className={cx('filter-pill', `filter-${s}`, status === s && 'is-active')}
            onClick={() => setStatus(s)}
          >
            {STATUS_LABEL[s]} <span className="filter-count">{counts[s]}</span>
          </button>
        ))}
        {(search || tag || status !== 'all') && (
          <button
            type="button"
            className="link-button clear-filters"
            onClick={() => {
              setSearch('')
              setTag('')
              setStatus('all')
            }}
          >
            clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-filter">
          <Snail size={100} />
          <h2 className="serif">Nothing matches that.</h2>
          <p>
            {search
              ? `No books for “${search}”. Try fewer letters, or a different book entirely.`
              : 'Try a looser filter. Your criteria are doing a lot of work.'}
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setSearch('')
              setTag('')
              setStatus('all')
            }}
          >
            Reset the filters
          </button>
        </div>
      ) : (
        <div className="book-groups">
          {groups.map((group) => (
            <section key={group.status} className="book-group" aria-label={STATUS_LABEL[group.status]}>
              <div className="group-head">
                <span className={`group-title group-${group.status}`}>
                  {STATUS_LABEL[group.status]}
                  <span className="group-count">{group.books.length}</span>
                </span>
                <Wobble seed={group.books.length + group.status.length} dashed amplitude={1.1} />
              </div>
              <div className="book-list">
                {group.books.map((book, index) => (
                  <BookRow key={book.id} book={book} onOpen={onOpen} index={index} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {books.length > 0 && (
        <p className="shelf-footnote">
          <span className="footnote-mark" aria-hidden="true">✳</span>
          {counts.finished > 0 && counts.reading > 0
            ? `${counts.reading} in progress and ${counts.finished} finished. A reasonable ratio of ambition to follow-through.`
            : 'Every book here lives on this machine. The internet is optional, which is the point.'}
        </p>
      )}
    </div>
  )
}
