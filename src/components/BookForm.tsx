import type { Draft, Status } from '../types'
import { FORMAT_LABEL, STATUS_LABEL, STATUS_ORDER, todayIso } from '../lib'
import { Stars } from './Stars'

type Props = {
  value: Draft
  onChange: (patch: Partial<Draft>) => void
  onSubmit: () => void
  submitLabel: string
  busy?: boolean
  error?: string | null
  tags?: { name: string; count: number }[]
  onCancel?: () => void
  cancelLabel?: string
}

export function BookForm({
  value,
  onChange,
  onSubmit,
  submitLabel,
  busy = false,
  error,
  tags = [],
  onCancel,
  cancelLabel = 'Never mind',
}: Props) {
  const setStatus = (status: Status) => {
    const patch: Partial<Draft> = { status }
    if (status === 'finished' && !value.finished) patch.finished = todayIso()
    if (status === 'reading' && !value.started) patch.started = todayIso()
    onChange(patch)
  }

  return (
    <form
      className="book-form"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <div className="field full">
        <label htmlFor="book-title">Title</label>
        <input
          id="book-title"
          className="input-serif input-title"
          value={value.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="The book in question"
          autoComplete="off"
          autoFocus
          onFocus={(e) => {
            const input = e.currentTarget
            if (input.value) requestAnimationFrame(() => input.setSelectionRange(0, 0))
          }}
        />
      </div>

      <div className="field full">
        <label htmlFor="book-author">Author</label>
        <input
          id="book-author"
          value={value.author}
          onChange={(e) => onChange({ author: e.target.value })}
          placeholder="Who wrote it"
          autoComplete="off"
        />
      </div>

      <div className="field">
        <label htmlFor="book-status">Status</label>
        <select id="book-status" value={value.status} onChange={(e) => setStatus(e.target.value as Status)}>
          {STATUS_ORDER.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABEL[status]}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="book-format">Format</label>
        <select id="book-format" value={value.format} onChange={(e) => onChange({ format: e.target.value })}>
          <option value="">Not saying</option>
          {Object.entries(FORMAT_LABEL).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="book-started">Started</label>
        <input
          id="book-started"
          type="date"
          value={value.started}
          onChange={(e) => onChange({ started: e.target.value })}
        />
      </div>

      <div className="field">
        <label htmlFor="book-finished">Finished</label>
        <input
          id="book-finished"
          type="date"
          value={value.finished}
          onChange={(e) => onChange({ finished: e.target.value })}
        />
      </div>

      <div className="field full">
        <span className="label-like">Rating</span>
        <Stars value={value.rating} onChange={(rating) => onChange({ rating })} />
        <p className="hint">Half stars allowed. Books rarely deserve whole numbers.</p>
      </div>

      <div className="field">
        <label htmlFor="book-pages">Pages</label>
        <input
          id="book-pages"
          inputMode="numeric"
          value={value.pages}
          onChange={(e) => onChange({ pages: e.target.value.replace(/[^\d]/g, '') })}
          placeholder="0"
        />
      </div>

      <div className="field">
        <label htmlFor="book-isbn">ISBN <span className="optional">optional</span></label>
        <input
          id="book-isbn"
          value={value.isbn}
          onChange={(e) => onChange({ isbn: e.target.value })}
          placeholder="978…"
          autoComplete="off"
        />
      </div>

      <div className="field full">
        <label htmlFor="book-tags">Tags</label>
        <input
          id="book-tags"
          list="tag-suggestions"
          value={value.tags}
          onChange={(e) => onChange({ tags: e.target.value })}
          placeholder="fantasy, owned, book club"
          autoComplete="off"
        />
        <datalist id="tag-suggestions">
          {tags.map((tag) => (
            <option key={tag.name} value={tag.name} />
          ))}
        </datalist>
        <p className="hint">Comma separated. No taxonomy committee required.</p>
      </div>

      <div className="field full">
        <label htmlFor="book-review">Review</label>
        <textarea
          id="book-review"
          rows={3}
          value={value.review}
          onChange={(e) => onChange({ review: e.target.value })}
          placeholder="A few honest sentences. Or a few dishonest ones; we don’t verify."
        />
      </div>

      <div className="field full">
        <label htmlFor="book-quote">Saved quote <span className="optional">optional</span></label>
        <textarea
          id="book-quote"
          rows={2}
          className="input-quote"
          value={value.quote}
          onChange={(e) => onChange({ quote: e.target.value })}
          placeholder="The line you kept rereading."
        />
      </div>

      {error && <p className="form-error full" role="alert">{error}</p>}

      <div className="form-actions full">
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
