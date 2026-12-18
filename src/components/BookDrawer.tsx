import { useEffect, useRef, useState } from 'react'
import type { Book, Draft } from '../types'
import { draftFromBook, draftToPayload } from '../api'
import { api } from '../api'
import { BookForm } from '../components/BookForm'
import { Modal } from '../components/Feedback'
import { Wobble } from '../components/Wobble'
import { formatDate } from '../lib'

type Props = {
  book: Book
  tags: { name: string; count: number }[]
  onClose: () => void
  onSaved: (book: Book) => void
  onDeleted: (book: Book) => void
}

export function BookDrawer({ book, tags, onClose, onSaved, onDeleted }: Props) {
  const [draft, setDraft] = useState<Draft>(() => draftFromBook(book))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const drawerRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab' && drawerRef.current) {
        const nodes = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((node) => !node.hasAttribute('disabled'))
        if (nodes.length === 0) return
        const first = nodes[0]
        const last = nodes[nodes.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const save = async () => {
    setError(null)
    if (!draft.title.trim()) {
      setError('A book needs a title. Even the terrible ones.')
      return
    }
    setBusy(true)
    try {
      const { book: updated } = await api.updateBook(book.id, draft)
      onSaved(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That didn’t save. Unclear why.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await api.deleteBook(book.id)
      onDeleted(book)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t remove it. It may be stubborn.')
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  return (
    <>
      <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`Edit ${book.title}`} ref={drawerRef}>
        <header className="drawer-head">
          <div>
            <p className="eyebrow">ON THE SHELF</p>
            <h2 className="serif drawer-title">{book.title}</h2>
            <p className="drawer-sub">
              {book.author || 'Author unrecorded'}
              {book.finished ? ` · finished ${formatDate(book.finished)}` : ''}
            </p>
          </div>
          <button type="button" className="icon-button drawer-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="drawer-wobble"><Wobble seed={11} dashed /></div>
        <div className="drawer-body">
          <BookForm
            value={draft}
            onChange={(patch) => {
              setDraft((current) => ({ ...current, ...patch }))
              setError(null)
            }}
            onSubmit={save}
            submitLabel="Save changes"
            busy={busy}
            error={error}
            tags={tags}
            onCancel={onClose}
            cancelLabel="Close"
          />
          <div className="drawer-danger">
            <span>Off the shelf entirely?</span>
            <button type="button" className="link-button danger" onClick={() => setConfirmDelete(true)}>
              Remove this book
            </button>
          </div>
          <p className="drawer-meta">
            Added {formatDate(book.created_at.slice(0, 10))} · last touched {formatDate(book.updated_at.slice(0, 10))}
            {draftToPayload(draft).isbn ? ` · ISBN ${draft.isbn}` : ''}
          </p>
        </div>
      </aside>

      {confirmDelete && (
        <Modal
          title="Remove this book?"
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
              <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>
                {busy ? 'Removing…' : 'Remove it'}
              </button>
            </>
          }
        >
          <p>
            “{book.title}” will leave the shelf, along with its review, rating and saved quote. There is no
            undo. We are precise about this because we care.
          </p>
        </Modal>
      )}
    </>
  )
}
