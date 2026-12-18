import { useRef, useState } from 'react'
import type { Draft, LookupResult } from '../types'
import { ApiError, api, emptyDraft } from '../api'
import { BookForm } from '../components/BookForm'
import { Wobble } from '../components/Wobble'
import { Mushrooms } from '../components/Creature'
import { formatDate, todayIso } from '../lib'

type Props = {
  tags: { name: string; count: number }[]
  onSaved: () => void
  onBrowse: () => void
  notify: (message: string, kind?: 'success' | 'error' | 'info') => void
}

export function AddBook({ tags, onSaved, onBrowse, notify }: Props) {
  const [draft, setDraft] = useState<Draft>(() => ({ ...emptyDraft('finished'), finished: todayIso() }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [duplicate, setDuplicate] = useState<{ title: string } | null>(null)

  const [query, setQuery] = useState('')
  const [looking, setLooking] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [results, setResults] = useState<LookupResult[] | null>(null)
  const [lookupSource, setLookupSource] = useState<string | null>(null)
  const [lookupAt, setLookupAt] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const lookupRef = useRef<HTMLInputElement>(null)

  const save = async (allowDuplicate = false) => {
    setError(null)
    setDuplicate(null)
    if (!draft.title.trim()) {
      setError('A book needs a title. Even the terrible ones.')
      return
    }
    setBusy(true)
    try {
      await api.createBook(draft, allowDuplicate)
      setDraft({ ...emptyDraft('finished'), finished: todayIso() })
      notify('Shelved. It’s official now.')
      onSaved()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDuplicate({ title: String((err.payload.existing as { title?: string } | undefined)?.title || draft.title) })
        setError(null)
      } else {
        setError(err instanceof Error ? err.message : 'That didn’t save. Unclear why.')
      }
    } finally {
      setBusy(false)
    }
  }

  const lookup = async (force = false) => {
    const value = query.trim()
    if (!value) {
      setLookupError('Give us an ISBN or a title, and we’ll do the rest.')
      return
    }
    setLooking(true)
    setLookupError(null)
    setResults(null)
    setChosen(null)
    try {
      const isIsbn = /^[\d\s-]{10,17}[\dXx]?$/.test(value)
      const response = await api.lookup(
        isIsbn ? { isbn: value.replace(/[^\dXx]/g, ''), force } : { title: value, force },
      )
      setResults(response.results)
      setLookupSource(response.source)
      setLookupAt(response.fetchedAt)
      if (response.results.length === 0) {
        setLookupError('Open Library has nothing under that. It happens. You can still type it in yourself.')
      }
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'The lookup failed. The internet is a suggestion.')
    } finally {
      setLooking(false)
    }
  }

  const choose = (result: LookupResult) => {
    setDraft((current) => ({
      ...current,
      title: result.title,
      author: result.author || current.author,
      pages: result.pages ? String(result.pages) : current.pages,
      isbn: result.isbn || current.isbn,
      status: current.status,
      finished: current.finished || (current.status === 'finished' ? todayIso() : ''),
    }))
    setChosen(result.key)
    notify('Filled in. Give it a once-over before shelving.', 'info')
    document.getElementById('book-title')?.focus()
  }

  return (
    <div className="add-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">NEW ARRIVAL</p>
          <h1 className="page-title serif">Shelve a book.</h1>
          <p className="page-sub">
            One at a time, properly. For the avalanche, use{' '}
            <button type="button" className="link-button inline" onClick={onBrowse}>bulk import</button>.
          </p>
        </div>
        <Mushrooms size={96} className="page-creature" />
      </header>

      <div className="wobble-wrap"><Wobble seed={21} /></div>

      <div className="add-layout">
        <section className="panel form-panel" aria-label="Book details">
          <BookForm
            value={draft}
            onChange={(patch) => {
              setDraft((current) => ({ ...current, ...patch }))
              setError(null)
              setDuplicate(null)
            }}
            onSubmit={() => save(false)}
            submitLabel="Shelve it"
            busy={busy}
            error={error}
            tags={tags}
            onCancel={onBrowse}
            cancelLabel="Back to shelf"
          />
          {duplicate && (
            <div className="duplicate-note" role="alert">
              <p>Already on the shelf as “{duplicate.title}”. We don’t do duplicates; it’s a small shelf and a small life.</p>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => save(true)}>
                Add it anyway
              </button>
            </div>
          )}
        </section>

        <aside className="panel lookup-panel">
          <div className="panel-head">
            <h2 className="serif">Borrow the details</h2>
            <p className="panel-sub">Open Library knows the pages and the ISBN. It does not know your opinion.</p>
          </div>
          <form
            className="lookup-form"
            onSubmit={(event) => {
              event.preventDefault()
              void lookup()
            }}
          >
            <label htmlFor="lookup-query">ISBN or title</label>
            <div className="lookup-row">
              <input
                id="lookup-query"
                ref={lookupRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="9781635575637 · Piranesi"
                autoComplete="off"
              />
              <button type="submit" className="btn btn-secondary" disabled={looking}>
                {looking ? 'Looking…' : 'Look up'}
              </button>
            </div>
          </form>

          {lookupError && <p className="inline-error">{lookupError}</p>}

          {results && results.length > 0 && (
            <div className="lookup-results">
              <div className="lookup-meta">
                <span className={`source-badge source-${lookupSource}`}>
                  {lookupSource === 'network'
                    ? 'fresh from Open Library'
                    : lookupSource === 'cache-stale'
                      ? 'cached — live copy unavailable'
                      : 'from your local cache'}
                </span>
                {lookupAt && <span className="lookup-date">{formatDate(lookupAt.slice(0, 10))}</span>}
                {lookupSource !== 'network' && (
                  <button type="button" className="link-button tiny" onClick={() => void lookup(true)}>
                    refresh
                  </button>
                )}
              </div>
              <ul className="result-list">
                {results.map((result) => (
                  <li key={result.key || `${result.title}-${result.isbn}`}>
                    <button
                      type="button"
                      className={`result-card ${chosen && chosen === result.key ? 'is-chosen' : ''}`}
                      onClick={() => choose(result)}
                    >
                      <span className="result-title serif">{result.title}</span>
                      <span className="result-sub">
                        {result.author || 'Author unknown'}
                        {result.year ? ` · ${result.year}` : ''}
                        {result.pages ? ` · ${result.pages} pp` : ''}
                      </span>
                      {result.isbn && <span className="result-isbn">ISBN {result.isbn}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="hint lookup-hint">
                Details are cached in your database, so looking them up again works without a connection.
              </p>
            </div>
          )}

          {!results && !lookupError && (
            <div className="lookup-empty">
              <p>
                Paste an ISBN, or type a title and squint. Everything retrieved is cached locally afterwards,
                so the app still works offline — including the part where you feel smug about it.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
