import type { Book } from '../types'
import { formatDate, formatLabel, shortDate } from '../lib'
import { Stars } from './Stars'
import { StatusPill } from './StatusPill'

function dateLine(book: Book) {
  if (book.status === 'finished' && book.finished) return `finished ${formatDate(book.finished, { year: false })}`
  if (book.status === 'reading' && book.started) return `started ${formatDate(book.started, { year: false })}`
  if (book.status === 'dropped' && book.finished) return `set down ${formatDate(book.finished, { year: false })}`
  return `added ${shortDate(book.created_at.slice(0, 10))}`
}

export function BookRow({ book, onOpen, index }: { book: Book; onOpen: (book: Book) => void; index: number }) {
  const meta = [
    book.format ? formatLabel(book.format) : null,
    book.pages ? `${book.pages} pp` : null,
  ].filter(Boolean)

  return (
    <div
      className={`book-row status-edge-${book.status}`}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(book)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen(book)
        }
      }}
      style={{ ['--row-index' as string]: Math.min(index, 12) }}
      aria-label={`${book.title}${book.author ? ` by ${book.author}` : ''}. Edit.`}
    >
      <div className="book-row-main">
        <div className="book-title-line">
          <span className="book-title serif">{book.title}</span>
          {book.rating ? <span className="title-stars"><Stars value={book.rating} size={13} compact /></span> : null}
        </div>
        <div className="book-author">{book.author || <span className="muted-italic">author unrecorded</span>}</div>
        <div className="book-meta">
          <StatusPill status={book.status} subtle />
          {meta.map((item) => (
            <span key={item} className="meta-item">{item}</span>
          ))}
          {book.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="tag-chip">{tag}</span>
          ))}
          {book.tags.length > 3 && <span className="meta-item">+{book.tags.length - 3}</span>}
        </div>
      </div>
      <div className="book-row-side">
        {book.review || book.quote ? (
          <span className="row-review">{book.review || `“${book.quote}”`}</span>
        ) : null}
        <span className="row-side-foot">
          {book.rating ? <span className="side-stars"><Stars value={book.rating} size={13} compact /></span> : null}
          <span className="book-date">{dateLine(book)}</span>
          <span className="row-chevron" aria-hidden="true">›</span>
        </span>
      </div>
    </div>
  )
}
