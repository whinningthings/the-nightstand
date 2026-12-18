import { useEffect, useState } from 'react'
import type { YearSummary } from '../types'
import { api } from '../api'
import { Stars } from '../components/Stars'
import { Wobble } from '../components/Wobble'
import { Fox, Owl, Snail } from '../components/Creature'
import { currentYear, formatDate, formatLabel, monthName, plural } from '../lib'

type Props = {
  onAdd: () => void
  onImport: () => void
}

export function YearView({ onAdd, onImport }: Props) {
  const [summary, setSummary] = useState<YearSummary | null>(null)
  const [year, setYear] = useState<number>(currentYear())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api
      .year(year)
      .then((data) => {
        if (!cancelled) {
          setSummary(data)
          setError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'The year refused to summarise itself.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [year])

  const years = Array.from(new Set([...(summary?.years || []), currentYear(), year])).sort((a, b) => b - a)
  const maxMonth = Math.max(1, ...(summary?.months.map((m) => m.count) || [1]))
  const bestMonth = summary?.months.reduce((best, m) => (m.count > best.count ? m : best), { month: 0, count: 0 })
  const rated = summary?.ratedCount || 0

  return (
    <div className="year-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">THE YEAR IN BOOKS</p>
          <h1 className="page-title serif">A year, measured in spines.</h1>
          <p className="page-sub">
            {summary && !loading
              ? `${plural(summary.finished, 'book')} finished in ${summary.year}. Numbers are not everything, but they are something.`
              : 'Counting the books. They don’t mind.'}
          </p>
        </div>
        <div className="page-actions year-actions">
          <label htmlFor="year-select" className="sr-only">Choose a year</label>
          <select id="year-select" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <button type="button" className="btn btn-secondary" onClick={onImport}>Import a pile</button>
        </div>
      </header>

      <div className="wobble-wrap"><Wobble seed={51} /></div>

      {error && <p className="form-error" role="alert">{error}</p>}

      {summary && (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <span className="stat-label">Finished</span>
              <span className="stat-value serif">{summary.finished}</span>
              <span className="stat-foot">{summary.finished === 1 ? 'book, and it counts' : 'books this year'}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Average rating</span>
              <span className="stat-value serif">
                {summary.averageRating !== null ? summary.averageRating.toFixed(1) : '—'}
              </span>
              {summary.averageRating !== null ? (
                <Stars value={summary.averageRating} size={13} compact />
              ) : (
                <span className="stat-foot">no ratings, no opinions</span>
              )}
              <span className="stat-foot">
                {rated ? `from ${plural(rated, 'rated book')}` : 'nothing rated yet'}
              </span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Pages</span>
              <span className="stat-value serif">{summary.pages ? summary.pages.toLocaleString() : '0'}</span>
              <span className="stat-foot">
                {summary.pages ? 'turned, skimmed or endured' : 'no page counts recorded'}
              </span>
            </div>
            <div className="stat-card stat-card-best">
              <span className="stat-label">Best month</span>
              <span className="stat-value serif">
                {bestMonth && bestMonth.count > 0 ? monthName(bestMonth.month) : '—'}
              </span>
              <span className="stat-foot">
                {bestMonth && bestMonth.count > 0
                  ? `${plural(bestMonth.count, 'finish')}. Not a competition, but still.`
                  : 'a blank calendar, for now'}
              </span>
            </div>
          </div>

          <section className="chart-panel panel" aria-label={`Books finished per month in ${summary.year}`}>
            <div className="chart-head">
              <div>
                <h2 className="serif">Finished, by month</h2>
                <p className="panel-sub">Bars are books. Taller is more books. We resisted a trend line.</p>
              </div>
              <span className="chart-total">{plural(summary.finished, 'book')}</span>
            </div>
            <div className="chart">
              {summary.months.map((month) => {
                const height = month.count === 0 ? 0 : Math.max(6, (month.count / maxMonth) * 100)
                return (
                  <div
                    key={month.month}
                    className={`chart-col ${month.count === 0 ? 'is-empty' : ''}`}
                    title={`${monthName(month.month)}: ${plural(month.count, 'book')}`}
                  >
                    <span className="chart-value">{month.count > 0 ? month.count : ''}</span>
                    <div className="chart-track">
                      <div className="chart-bar" style={{ height: `${height}%` }} />
                    </div>
                    <span className="chart-label">{monthName(month.month)}</span>
                  </div>
                )
              })}
              {summary.finished === 0 && (
                <div className="chart-empty-note">
                  <Snail size={64} />
                  <span>A flat line across twelve months. The snail finds this restful.</span>
                </div>
              )}
            </div>
            <div className="chart-foot">
              <Wobble seed={13} dashed color="var(--line-strong)" />
              <span className="chart-caption">
                {summary.finished > 0
                  ? `Busiest month: ${monthName(bestMonth?.month || 1)}. Quietest: whichever one you spent outside.`
                  : 'The chart is a flat line. The readership is resting.'}
              </span>
            </div>
          </section>

          <div className="year-lower">
            <section className="panel year-list-panel">
              <div className="panel-head">
                <h2 className="serif">Finished in {summary.year}</h2>
                <p className="panel-sub">The receipts.</p>
              </div>
              <div className="wobble-wrap"><Wobble seed={17} dashed /></div>
              {summary.books.length === 0 ? (
                <div className="empty-mini">
                  <Owl size={92} />
                  <p>
                    No finishes in {summary.year}. Either a quiet year or a filing failure — we don’t assume which.
                  </p>
                  <div className="empty-actions small">
                    <button type="button" className="btn btn-secondary btn-small" onClick={onAdd}>Add a book</button>
                    <button type="button" className="btn btn-ghost btn-small" onClick={onImport}>Import a pile</button>
                  </div>
                </div>
              ) : (
                <ul className="year-list">
                  {[...summary.books].reverse().map((book) => (
                    <li key={book.id} className="year-list-row">
                      <div className="year-list-main">
                        <span className="year-list-title serif">{book.title}</span>
                        <span className="year-list-author">{book.author || 'author unrecorded'}</span>
                      </div>
                      <div className="year-list-side">
                        {book.rating ? <Stars value={book.rating} size={12} compact /> : <span className="muted-italic">unrated</span>}
                        <span className="year-list-date">{formatDate(book.finished, { year: false })}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <aside className="panel year-side">
              <div className="panel-head">
                <h2 className="serif">How they arrived</h2>
                <p className="panel-sub">Formats, counted. Audiobooks are still books.</p>
              </div>
              {Object.keys(summary.formats).length === 0 ? (
                <div className="formats-empty">
                  <Fox size={84} />
                  <p>No formats recorded. The books arrived by mysterious means.</p>
                </div>
              ) : (
                <ul className="format-list">
                  {Object.entries(summary.formats)
                    .sort((a, b) => b[1] - a[1])
                    .map(([format, count]) => {
                      const pct = Math.round((count / Math.max(1, summary.finished)) * 100)
                      return (
                        <li key={format}>
                          <div className="format-label">
                            <span>{formatLabel(format)}</span>
                            <span className="format-count">{count}</span>
                          </div>
                          <div className="format-track">
                            <div className="format-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </li>
                      )
                    })}
                </ul>
              )}
              <div className="year-side-foot">
                <Wobble seed={23} dashed color="var(--line-strong)" />
                <p className="side-note">
                  Counts come from your finish dates. A book finished in December and logged in January still belongs
                  to December, because that is how time works.
                </p>
              </div>
            </aside>
          </div>
        </>
      )}

      {loading && !summary && (
        <div className="loading-block">
          <span className="loading-dot" /> Counting…
        </div>
      )}
    </div>
  )
}
