import { useMemo, useRef, useState } from 'react'
import type { ImportRow, Status } from '../types'
import { ApiError, api } from '../api'
import { Wobble } from '../components/Wobble'
import { Stars } from '../components/Stars'
import { Frog, Moth, Owl } from '../components/Creature'
import { STATUS_LABEL, STATUS_ORDER, plural, todayIso } from '../lib'

type Props = {
  onDone: () => void
  notify: (message: string, kind?: 'success' | 'error' | 'info') => void
}

type EditableRow = ImportRow & {
  key: string
  autoFinished?: string
  autoRating?: number
  autoTags?: string[]
}
type Defaults = { finished: string; rating: number | null; tags: string }
type ImportResult = {
  added: number
  skipped: { title: string; reason: string; id?: string }[]
}

const SAMPLE = `Piranesi - Susanna Clarke
The Fifth Season by N. K. Jemisin
Mistborn, Brandon Sanderson
The Left Hand of Darkness
Emily Wilde's Encyclopaedia of Faeries, Heather Fawcett
The Hobbit, or There and Back Again
A Memory Called Empire — Arkady Martine
Some Book by Someone by Another`

function makeKey(row: ImportRow, index: number) {
  return `${index}-${row.raw}-${row.title}`
}

function applyDefaults(rows: EditableRow[], defaults: Defaults): EditableRow[] {
  const defaultTags = defaults.tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  return rows.map((row) => {
    const next: EditableRow = { ...row }

    // Finished date: replace our own previous guess, but never a human edit.
    if (defaults.finished && next.status === 'finished') {
      if (!next.finished) {
        next.finished = defaults.finished
        next.autoFinished = defaults.finished
      } else if (next.autoFinished && next.finished === next.autoFinished) {
        next.finished = defaults.finished
        next.autoFinished = defaults.finished
      }
    } else if (next.autoFinished && next.finished === next.autoFinished) {
      next.finished = null
      next.autoFinished = undefined
    }

    // Rating: same arrangement.
    if (defaults.rating !== null) {
      if (next.rating === null) {
        next.rating = defaults.rating
        next.autoRating = defaults.rating
      } else if (next.autoRating !== undefined && next.rating === next.autoRating) {
        next.rating = defaults.rating
        next.autoRating = defaults.rating
      }
    } else if (next.autoRating !== undefined && next.rating === next.autoRating) {
      next.rating = null
      next.autoRating = undefined
    }

    // Tags: swap out whatever tags we added last time, keep human ones.
    const previousAuto = next.autoTags || []
    const base = next.tags.filter((t) => !previousAuto.some((a) => same(a, t)))
    const merged = [...base]
    for (const tag of defaultTags) {
      if (!merged.some((t) => same(t, tag))) merged.push(tag)
    }
    next.tags = merged
    next.autoTags = defaultTags.length ? defaultTags : undefined

    return next
  })
}

export function ImportView({ onDone, notify }: Props) {
  const [step, setStep] = useState<'input' | 'review' | 'done'>('input')
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)
  const [kind, setKind] = useState<string | null>(null)
  const [rows, setRows] = useState<EditableRow[]>([])
  const [defaults, setDefaults] = useState<Defaults>({ finished: todayIso(), rating: null, tags: '' })
  const [onlyFlagged, setOnlyFlagged] = useState(false)
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const runParse = async (rawText: string, sourceName?: string | null) => {
    if (!rawText.trim()) {
      setParseError('Nothing there yet. Paste a list, or drop a CSV on the box.')
      return
    }
    setParsing(true)
    setParseError(null)
    try {
      const parsed = await api.parse(rawText)
      if (parsed.error) {
        setParseError(parsed.error)
        return
      }
      if (parsed.rows.length === 0) {
        setParseError('We read that and found no books. It might be a shopping list.')
        return
      }
      const editable: EditableRow[] = parsed.rows.map((row, index) => ({
        ...row,
        key: makeKey(row, index),
      }))
      setRows(applyDefaults(editable, defaults))
      setKind(parsed.kind)
      setFileName(sourceName ?? null)
      setStep('review')
      notify(`Read ${plural(parsed.rows.length, 'book')}. Check the pile.`, 'info')
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'That didn’t parse. Try again, or differently.')
    } finally {
      setParsing(false)
    }
  }

  const readFile = async (file: File) => {
    setFileName(file.name)
    try {
      const content = await file.text()
      setText(content)
      await runParse(content, file.name)
    } catch {
      setParseError('Couldn’t read that file. Is it a CSV, or a very confident impostor?')
    }
  }

  const updateRow = (key: string, patch: Partial<EditableRow>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  const updateDefaults = (patch: Partial<Defaults>) => {
    const next = { ...defaults, ...patch }
    setDefaults(next)
    setRows((current) => applyDefaults(current, next))
  }

  const removeRow = (key: string) => {
    setRows((current) => current.filter((row) => row.key !== key))
  }

  const stats = useMemo(() => {
    const duplicates = rows.filter((row) => row.duplicate)
    const uncertain = rows.filter((row) => row.confidence === 'check' && !row.duplicate)
    const ready = rows.filter((row) => row.title.trim() && !row.duplicate)
    return { duplicates, uncertain, ready, total: rows.length }
  }, [rows])

  const visibleRows = onlyFlagged
    ? rows.filter((row) => row.confidence === 'check' || row.duplicate)
    : rows

  const commit = async () => {
    setImporting(true)
    try {
      const payload = stats.ready.map((row) => ({
        ...row,
        tags: row.tags,
        review: row.review,
      }))
      const response = await api.importRows(payload as ImportRow[])
      setResult({ added: response.added, skipped: response.skipped })
      setStep('done')
      notify(`Shelved ${plural(response.added, 'book')}.`, 'success')
    } catch (err) {
      if (err instanceof ApiError) setParseError(err.message)
      else setParseError('The import failed. Nothing was saved, which is at least honest.')
    } finally {
      setImporting(false)
    }
  }

  const reset = () => {
    setStep('input')
    setText('')
    setFileName(null)
    setRows([])
    setResult(null)
    setParseError(null)
    setOnlyFlagged(false)
  }

  if (step === 'done' && result) {
    return (
      <div className="import-done">
        <Owl size={150} className="done-creature" />
        <p className="eyebrow">THE PILE, PROCESSED</p>
        <h1 className="page-title serif">Shelved.</h1>
        <p className="page-sub">
          {result.added === 0
            ? 'No new books. Everything in that pile was already here — you are nothing if not consistent.'
            : `${plural(result.added, 'book')} added${result.skipped.length ? `, ${plural(result.skipped.length, 'row')} skipped` : ''}. The shelf has grown heavier, in a good way.`}
        </p>

        {result.skipped.length > 0 && (
          <div className="skipped-list">
            <h2 className="serif">Left behind, and why</h2>
            <ul>
              {result.skipped.map((item, index) => (
                <li key={`${item.title}-${index}`}>
                  <span className="skipped-title">{item.title}</span>
                  <span className="skipped-reason">{item.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="empty-actions">
          <button type="button" className="btn btn-primary" onClick={onDone}>Back to the shelf</button>
          <button type="button" className="btn btn-secondary" onClick={reset}>Import another pile</button>
        </div>
        <p className="empty-footnote">
          New books are already in the database. Publish when you’re ready and we’ll write the file for the website.
        </p>
      </div>
    )
  }

  if (step === 'review') {
    return (
      <div className="import-review">
        <header className="page-head">
          <div>
            <p className="eyebrow">IMPORT · REVIEW</p>
            <h1 className="page-title serif">Check the pile.</h1>
            <p className="page-sub">
              {plural(stats.total, 'row')} read
              {stats.uncertain.length ? ` · ${stats.uncertain.length} need a look` : ' · all clear'}
              {stats.duplicates.length ? ` · ${stats.duplicates.length} already on the shelf` : ''}
              {kind && kind !== 'paste' ? ` · ${kind} CSV` : ''}
              {fileName ? ` · ${fileName}` : ''}
            </p>
          </div>
          <div className="page-actions">
            <button type="button" className="btn btn-ghost" onClick={reset}>Start over</button>
          </div>
        </header>

        <div className="wobble-wrap"><Wobble seed={31} /></div>

        <section className="batch-defaults" aria-label="Batch defaults">
          <div className="batch-head">
            <span className="eyebrow">FOR THE WHOLE BATCH</span>
            <span className="batch-note">fills only what a row is missing</span>
          </div>
          <div className="batch-fields">
            <div className="field">
              <label htmlFor="batch-finished">Finished date</label>
              <input
                id="batch-finished"
                type="date"
                value={defaults.finished}
                onChange={(e) => updateDefaults({ finished: e.target.value })}
              />
            </div>
            <div className="field">
              <span className="label-like">Rating</span>
              <Stars
                value={defaults.rating}
                onChange={(rating) => updateDefaults({ rating })}
                size={16}
                label="Default rating for the batch"
              />
            </div>
            <div className="field batch-tags">
              <label htmlFor="batch-tags">Tags</label>
              <input
                id="batch-tags"
                value={defaults.tags}
                onChange={(e) => updateDefaults({ tags: e.target.value })}
                placeholder="read-2026, own"
              />
            </div>
          </div>
          <p className="hint">
            Dates apply to finished rows without one. Ratings apply wherever you haven’t rated. Tags are added to
            every row — it’s the only way some of these get organised.
          </p>
        </section>

        <div className="review-toolbar">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={onlyFlagged}
              onChange={(e) => setOnlyFlagged(e.target.checked)}
            />
            Only show the uncertain ones
          </label>
          <span className="review-legend">
            <span className="dot dot-ok" /> reads clean
            <span className="dot dot-check" /> needs a look
            <span className="dot dot-skip" /> already shelved
          </span>
        </div>

        <div className="review-table">
          <div className="review-table-head" aria-hidden="true">
            <span>Book</span>
            <span>Status</span>
            <span>Finished</span>
            <span>Rating</span>
            <span>Tags</span>
            <span />
          </div>

          {visibleRows.length === 0 && (
            <div className="empty-filter">
              <Frog size={100} />
              <h2 className="serif">Nothing flagged.</h2>
              <p>Every row read cleanly. Either your list is tidy or our standards are low. Untick the box to see them all.</p>
            </div>
          )}

          {visibleRows.map((row) => {
            if (row.duplicate) {
              return (
                <div key={row.key} className="review-row is-duplicate is-skip-row">
                  <div className="review-book">
                    <span className="skip-title serif">{row.title}</span>
                    <span className="skip-author">{row.author || 'author unrecorded'}</span>
                    <p className="row-note skip-note">
                      Already on the shelf as “{row.duplicate.title}”. Skipped, not duplicated. We have limits.
                    </p>
                  </div>
                  <span className="skip-badge">skipped</span>
                  <button
                    type="button"
                    className="icon-button remove-row"
                    onClick={() => removeRow(row.key)}
                    aria-label={`Dismiss duplicate ${row.title}`}
                    title="Dismiss this duplicate row"
                  >
                    ×
                  </button>
                </div>
              )
            }
            return (
              <div
                key={row.key}
                className={`review-row ${row.confidence === 'check' ? 'is-check' : ''}`}
              >
                <div className="review-book">
                  <div className="review-title-wrap">
                    <input
                      className="review-title serif"
                      value={row.title}
                      onChange={(e) => updateRow(row.key, { title: e.target.value })}
                      aria-label={`Title, line ${row.line ?? ''}`}
                      placeholder="Untitled, apparently"
                    />
                    <span className={`confidence-dot ${row.confidence === 'check' ? 'dot-check' : 'dot-ok'}`} />
                  </div>
                  <input
                    className="review-author"
                    value={row.author}
                    onChange={(e) => updateRow(row.key, { author: e.target.value })}
                    aria-label={`Author, line ${row.line ?? ''}`}
                    placeholder="Author unrecorded"
                  />
                  {row.flags.length > 0 && (
                    <ul className="row-flags">
                      {row.flags.map((flag) => (
                        <li key={flag.code} className={flag.code === 'no-author' ? 'flag-hint' : 'flag-warn'}>
                          {flag.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  {row.flags.length > 0 && (
                    <span className="raw-line">{row.raw.slice(0, 140)}</span>
                  )}
                </div>

                <div className="review-field">
                  <label className="mobile-label" htmlFor={`status-${row.key}`}>Status</label>
                  <select
                    id={`status-${row.key}`}
                    value={row.status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as Status
                      const patch: Partial<EditableRow> = { status: nextStatus }
                      if (nextStatus !== 'finished' && row.autoFinished && row.finished === row.autoFinished) {
                        patch.finished = null
                        patch.autoFinished = undefined
                      }
                      if (nextStatus === 'finished' && !row.finished && defaults.finished) {
                        patch.finished = defaults.finished
                        patch.autoFinished = defaults.finished
                      }
                      updateRow(row.key, patch)
                    }}
                  >
                    {STATUS_ORDER.map((status) => (
                      <option key={status} value={status}>{STATUS_LABEL[status]}</option>
                    ))}
                  </select>
                </div>

                <div className="review-field">
                  <label className="mobile-label" htmlFor={`finished-${row.key}`}>Finished</label>
                  <input
                    id={`finished-${row.key}`}
                    type="date"
                    value={row.finished || ''}
                    onChange={(e) => updateRow(row.key, { finished: e.target.value || null, autoFinished: undefined })}
                  />
                </div>

                <div className="review-field review-rating">
                  <span className="mobile-label">Rating</span>
                  <Stars
                    value={row.rating}
                    onChange={(rating) => updateRow(row.key, { rating, autoRating: undefined })}
                    size={14}
                    compact
                    label={`Rating for ${row.title}`}
                  />
                </div>

                <div className="review-field">
                  <label className="mobile-label" htmlFor={`tags-${row.key}`}>Tags</label>
                  <input
                    id={`tags-${row.key}`}
                    value={row.tags.join(', ')}
                    onChange={(e) =>
                      updateRow(row.key, {
                        tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean),
                        autoTags: undefined,
                      })
                    }
                    placeholder="none"
                  />
                </div>

                <button
                  type="button"
                  className="icon-button remove-row"
                  onClick={() => removeRow(row.key)}
                  aria-label={`Remove ${row.title} from this import`}
                  title="Leave this row out"
                >
                  ×
                </button>
              </div>
            )
          })}
        </div>

        {parseError && <p className="form-error" role="alert">{parseError}</p>}

        <div className="import-footer">
          <div className="import-footer-info">
            <strong>{plural(stats.ready.length, 'book')} ready</strong>
            <span>
              {stats.duplicates.length ? `${stats.duplicates.length} duplicates skipped` : 'no duplicates'}
              {stats.uncertain.length ? ` · ${stats.uncertain.length} flagged` : ''}
            </span>
          </div>
          <div className="import-footer-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setStep('input')}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void commit()}
              disabled={importing || stats.ready.length === 0}
            >
              {importing ? 'Shelving…' : `Shelve ${plural(stats.ready.length, 'book')}`}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="import-input">
      <header className="page-head">
        <div>
          <p className="eyebrow">BULK IMPORT</p>
          <h1 className="page-title serif">Bring the pile.</h1>
          <p className="page-sub">
            One book per line, in whatever format your past self chose. We’ll parse it, flag the doubtful bits,
            and show you everything before a single row is saved.
          </p>
        </div>
        <Frog size={104} className="page-creature" />
      </header>

      <div className="wobble-wrap"><Wobble seed={41} /></div>

      <div className="import-layout">
        <section className="panel paste-panel">
          <div className="panel-head">
            <h2 className="serif">Paste a list</h2>
            <p className="panel-sub">
              <code>Title - Author</code> · <code>Title by Author</code> · <code>Title, Author</code> · or just{' '}
              <code>Title</code>, if the author is a mystery.
            </p>
          </div>

          <div
            className={`drop-zone ${dragActive ? 'is-dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragActive(false)
              const file = e.dataTransfer.files?.[0]
              if (file) void readFile(file)
            }}
          >
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={13}
              placeholder={`Piranesi - Susanna Clarke\nThe Fifth Season by N. K. Jemisin\nMistborn, Brandon Sanderson\nThe Left Hand of Darkness\n\n…or drop a Goodreads / StoryGraph CSV here.`}
              aria-label="Pasted book list or CSV contents"
              spellCheck={false}
            />
            {dragActive && <div className="drop-overlay">Drop it. We’ll read it.</div>}
          </div>

          <div className="paste-actions">
            <div className="paste-left">
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                className="sr-only"
                id="csv-file"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void readFile(file)
                }}
              />
              <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
                Choose a CSV
              </button>
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setText(SAMPLE)
                  setFileName(null)
                }}
              >
                use a sample list
              </button>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void runParse(text, fileName)}
              disabled={parsing}
            >
              {parsing ? 'Reading…' : 'Read the pile'}
            </button>
          </div>

          {parseError && <p className="form-error" role="alert">{parseError}</p>}
          {fileName && <p className="hint">Loaded {fileName}. Adjust the text above if a row got mangled in transit.</p>}
        </section>

        <aside className="panel import-notes">
          <Moth size={92} className="corner-creature" />
          <h2 className="serif">What happens next</h2>
          <ol className="steps">
            <li>
              <span className="step-num">1</span>
              <div>
                <strong>We read it.</strong>
                <p>Both exports and loose lists. Quoted commas, ISBNs, ratings — handled.</p>
              </div>
            </li>
            <li>
              <span className="step-num">2</span>
              <div>
                <strong>You check it.</strong>
                <p>Every row in a table, with the doubtful ones flagged. Fix anything we guessed wrong.</p>
              </div>
            </li>
            <li>
              <span className="step-num">3</span>
              <div>
                <strong>We shelve it.</strong>
                <p>Duplicates are skipped by title. Batch defaults fill the blanks. Nothing saves before you say so.</p>
              </div>
            </li>
          </ol>
          <Wobble seed={9} dashed color="var(--line-strong)" />
          <p className="side-note">
            Goodreads: <em>My Books → Import/Export → Export Library</em>. StoryGraph:{' '}
            <em>Manage Account → Export StoryGraph Library</em>. Both files are read on this machine.
          </p>
        </aside>
      </div>
    </div>
  )
}
