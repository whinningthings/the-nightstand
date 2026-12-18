import { useCallback, useEffect, useRef, useState } from 'react'
import type { Book, Counts, PublishResult, Settings } from './types'
import { api } from './api'
import { Moth } from './components/Creature'
import { BookDrawer } from './components/BookDrawer'
import { Modal, Toasts, type ToastItem, type ToastKind } from './components/Feedback'
import { Wobble } from './components/Wobble'
import { Shelf } from './views/Shelf'
import { AddBook } from './views/AddBook'
import { ImportView } from './views/Import'
import { YearView } from './views/YearView'
import { SettingsView } from './views/Settings'
import { formatDate, plural } from './lib'

type View = 'shelf' | 'add' | 'import' | 'year' | 'settings'

const NAV: { view: View; label: string }[] = [
  { view: 'shelf', label: 'Shelf' },
  { view: 'add', label: 'Add a book' },
  { view: 'import', label: 'Import' },
  { view: 'year', label: 'The year' },
  { view: 'settings', label: 'Settings' },
]

const VIEWS = new Set<View>(NAV.map((item) => item.view))

function BrandMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6.5 11.5c4.8-2.6 9.3-2.6 13.5.2 4.2-2.8 8.7-2.8 13.5-.2v18.8c-4.8-2.6-9.3-2.6-13.5.2-4.2-2.8-8.7-2.8-13.5-.2Z" />
        <path d="M20 11.7v18.8" opacity=".7" />
        <path d="M10.5 17.2c2.6-.9 5.1-.8 7.5.3M10.5 22.2c2.6-.9 5.1-.8 7.5.3" opacity=".55" />
      </g>
      <circle cx="27.2" cy="20.2" r="2.1" fill="var(--amber)" opacity=".9" />
    </svg>
  )
}

function readHash(): View {
  const value = window.location.hash.replace(/^#\/?/, '') as View
  return VIEWS.has(value) ? value : 'shelf'
}

export default function App() {
  const [view, setView] = useState<View>(readHash)
  const [books, setBooks] = useState<Book[]>([])
  const [counts, setCounts] = useState<Counts>({ all: 0, reading: 0, finished: 0, want: 0, dropped: 0 })
  const [tags, setTags] = useState<{ name: string; count: number }[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [drawerBook, setDrawerBook] = useState<Book | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [publishResult, setPublishResult] = useState<PublishResult | null>(null)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const toastId = useRef(0)

  const notify = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = ++toastId.current
    setToasts((current) => [...current.slice(-3), { id, kind, message }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id))
    }, 7000)
  }, [])

  const load = useCallback(async (withSpinner = false) => {
    if (withSpinner) setLoading(true)
    try {
      const [shelf, tagList, config] = await Promise.all([api.books(), api.tags(), api.settings()])
      setBooks(shelf.books)
      setCounts(shelf.counts)
      setTags(tagList.tags)
      setSettings(config)
      setLoadError(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'The shelf did not answer.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(true)
  }, [load])

  useEffect(() => {
    if (view === 'settings') void load(false)
    // Deliberately only when the settings view opens, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])

  useEffect(() => {
    const onHash = () => {
      setView(readHash())
      setDrawerBook(null)
    }
    window.addEventListener('hashchange', onHash)
    if (!window.location.hash) window.history.replaceState(null, '', '#shelf')
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = (next: View) => {
    window.location.hash = next
    setView(next)
    setDrawerBook(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const refreshBooks = useCallback(async () => {
    const [shelf, tagList] = await Promise.all([api.books(), api.tags()])
    setBooks(shelf.books)
    setCounts(shelf.counts)
    setTags(tagList.tags)
  }, [])

  const refreshAll = useCallback(async () => {
    await load(false)
  }, [load])

  const publish = async () => {
    if (!settings?.projectFolder) {
      notify('Nowhere to publish to yet. Set a project folder in Settings first.', 'error')
      navigate('settings')
      return
    }
    setPublishing(true)
    try {
      const result = await api.publish()
      setPublishResult(result)
      await refreshAll()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Publishing failed. The file is unimpressed.', 'error')
    } finally {
      setPublishing(false)
    }
  }

  const closeDrawer = () => setDrawerBook(null)

  const onBookSaved = async (updated: Book) => {
    setDrawerBook(updated)
    await refreshBooks()
    notify('Changes tucked in.')
  }

  const onBookDeleted = async (book: Book) => {
    setDrawerBook(null)
    await refreshBooks()
    notify(`“${book.title}” is off the shelf.`)
  }

  const copyPath = async () => {
    if (!publishResult) return
    try {
      await navigator.clipboard.writeText(publishResult.path)
      notify('Path copied. Paste it somewhere useful.')
    } catch {
      notify('Couldn’t copy automatically. The path is right there in the panel.', 'info')
    }
  }

  if (loading && !settings) {
    return (
      <div className="app loading-screen">
        <Moth size={110} />
        <p className="eyebrow">THE NIGHTSTAND</p>
        <p className="serif loading-title">Opening the drawer…</p>
        <p className="page-sub">No accounts to log into. Just the shelf.</p>
      </div>
    )
  }

  if (loadError && !settings) {
    return (
      <div className="app loading-screen">
        <Moth size={110} />
        <p className="eyebrow">SOMETHING’S QUIET</p>
        <p className="serif loading-title">The local server isn’t answering.</p>
        <p className="page-sub">
          The Nightstand is a local app, so there should be one running. Start it with{' '}
          <code>npm run dev</code> (or <code>npm start</code> for a built copy) and try again.
        </p>
        <p className="inline-error">{loadError}</p>
        <button type="button" className="btn btn-primary" onClick={() => void load(true)}>Try again</button>
      </div>
    )
  }

  return (
    <>
      {settings?.backgroundUrl && (
        <div className="scene" aria-hidden="true">
          <div
            className="scene-image"
            style={{ backgroundImage: `url("${settings.backgroundUrl}")` }}
          />
          <div className="scene-veil" />
        </div>
      )}
      <div className="app">
        <header className="site-head">
        <button type="button" className="brand" onClick={() => navigate('shelf')} aria-label="The Nightstand, back to the shelf">
          <span className="brand-moth"><BrandMark /></span>
          <span className="brand-text">
            <span className="brand-name serif">The Nightstand</span>
            <span className="brand-sub">Books, kept close</span>
          </span>
        </button>

        <nav className="site-nav" aria-label="Main">
          {NAV.map((item) => (
            <button
              key={item.view}
              type="button"
              className={`nav-link ${view === item.view ? 'is-active' : ''}`}
              onClick={() => navigate(item.view)}
              aria-current={view === item.view ? 'page' : undefined}
            >
              {item.label}
              {view === item.view && (
                <span className="nav-underline" aria-hidden="true">
                  <Wobble seed={item.label.length} amplitude={2} />
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="head-actions">
          <button
            type="button"
            className="btn btn-primary btn-small publish-button"
            onClick={() => void publish()}
            disabled={publishing}
            title={settings?.projectFolder ? 'Write content/books.json' : 'Set a project folder in Settings first'}
          >
            {publishing ? 'Publishing…' : 'Publish to website'}
          </button>
        </div>
      </header>

      <main className="site-main">
        {view === 'shelf' && (
          <Shelf
            books={books}
            counts={counts}
            tags={tags}
            loading={loading}
            onOpen={setDrawerBook}
            onAdd={() => navigate('add')}
            onImport={() => navigate('import')}
          />
        )}

        {view === 'add' && (
          <AddBook
            tags={tags}
            onSaved={async () => {
              await refreshBooks()
              navigate('shelf')
            }}
            onBrowse={() => navigate('shelf')}
            notify={notify}
          />
        )}

        {view === 'import' && (
          <ImportView
            notify={notify}
            onDone={async () => {
              await refreshBooks()
              navigate('shelf')
            }}
          />
        )}

        {view === 'year' && (
          <YearView onAdd={() => navigate('add')} onImport={() => navigate('import')} />
        )}

        {view === 'settings' && settings && (
          <SettingsView
            settings={settings}
            refresh={refreshAll}
            notify={notify}
            onPublish={publish}
            publishing={publishing}
            onBooksChanged={refreshBooks}
          />
        )}
      </main>

      <footer className="site-foot">
        <Wobble seed={77} dashed color="var(--line)" />
        <div className="foot-row">
          <span>
            Everything lives in <code>nightstand.db</code> on this machine. No accounts, no telemetry.
          </span>
          <span className="foot-note">
            {counts.all > 0
              ? `${plural(counts.all, 'book')} and counting. The moth has stopped judging.`
              : 'The moth is watching. Politely.'}
          </span>
        </div>
      </footer>

      {drawerBook && (
        <BookDrawer
          key={drawerBook.id}
          book={drawerBook}
          tags={tags}
          onClose={closeDrawer}
          onSaved={onBookSaved}
          onDeleted={onBookDeleted}
        />
      )}

      {publishResult && (
        <Modal
          title="Published, technically."
          onClose={() => setPublishResult(null)}
          width={520}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => void copyPath()}>Copy path</button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void api.reveal(publishResult.path).catch(() => notify('Couldn’t open the folder.', 'error'))}
              >
                Show the file
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setPublishResult(null)}>Done</button>
            </>
          }
        >
          <p>
            <strong>{plural(publishResult.count, 'book')}</strong> written to{' '}
            <code className="path-code">{publishResult.path}</code>, timestamped{' '}
            {formatDate(publishResult.updated.slice(0, 10))}.
          </p>
          <div className="commit-reminder">
            <span className="reminder-mark" aria-hidden="true">↓</span>
            <div>
              <strong>Now commit and push.</strong>
              <p>
                The file is on your disk, which is not the same as on the internet. The app cannot do this part
                without becoming the sort of app we both dislike.
              </p>
              <code className="commit-hint">git add content/books.json && git commit -m "Update books" && git push</code>
            </div>
          </div>
          <p className="side-note">The website will keep serving the old shelf until the push lands. No pressure.</p>
        </Modal>
      )}

        <Toasts items={toasts} onDismiss={(id) => setToasts((current) => current.filter((t) => t.id !== id))} />
      </div>
    </>
  )
}
