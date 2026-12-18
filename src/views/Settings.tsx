import { useEffect, useState } from 'react'
import type { Settings } from '../types'
import { api } from '../api'
import { Wobble } from '../components/Wobble'
import { Modal } from '../components/Feedback'
import { Cat, Mushrooms, Snail } from '../components/Creature'
import { fileSize, formatDate, formatDateTime, plural } from '../lib'

type Props = {
  settings: Settings
  refresh: () => Promise<void>
  notify: (message: string, kind?: 'success' | 'error' | 'info') => void
  onPublish: () => Promise<void>
  publishing: boolean
  onBooksChanged: () => Promise<void>
}

export function SettingsView({ settings, refresh, notify, onPublish, publishing, onBooksChanged }: Props) {
  const [folder, setFolder] = useState(settings.projectFolder)
  const [savingFolder, setSavingFolder] = useState(false)
  const [folderError, setFolderError] = useState<string | null>(null)
  const [backupFolder, setBackupFolder] = useState(settings.backupFolder)
  const [savingBackup, setSavingBackup] = useState(false)
  const [backupError, setBackupError] = useState<string | null>(null)
  const [backingUp, setBackingUp] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [confirmCache, setConfirmCache] = useState(false)
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [wipeText, setWipeText] = useState('')
  const [wiping, setWiping] = useState(false)

  useEffect(() => {
    setFolder(settings.projectFolder)
  }, [settings.projectFolder])

  useEffect(() => {
    setBackupFolder(settings.backupFolder)
  }, [settings.backupFolder])

  const dirty = folder.trim() !== settings.projectFolder
  const backupDirty = backupFolder.trim() !== settings.backupFolder

  const saveFolder = async () => {
    setSavingFolder(true)
    setFolderError(null)
    try {
      await api.saveSettings({ projectFolder: folder.trim() })
      await refresh()
      notify('Folder saved. The export knows where it lives now.')
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : 'That folder didn’t take.')
    } finally {
      setSavingFolder(false)
    }
  }

  const reveal = async (path: string) => {
    try {
      await api.reveal(path)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Couldn’t open that folder.', 'error')
    }
  }

  const saveBackupFolder = async () => {
    setSavingBackup(true)
    setBackupError(null)
    try {
      await api.saveSettings({ backupFolder: backupFolder.trim() })
      await refresh()
      notify('Backup folder saved. Every change will be mirrored there.')
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'That backup folder didn’t take.')
    } finally {
      setSavingBackup(false)
    }
  }

  const backUpNow = async () => {
    setBackingUp(true)
    setBackupError(null)
    try {
      const result = await api.backupNow()
      await refresh()
      notify(`Backed up ${plural(result.books, 'book')} to the folder.`)
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'The backup didn’t complete.')
    } finally {
      setBackingUp(false)
    }
  }

  const restore = async () => {
    setRestoring(true)
    setBackupError(null)
    try {
      const result = await api.restoreBackup()
      await onBooksChanged()
      await refresh()
      setConfirmRestore(false)
      notify(`Restored ${plural(result.books, 'book')} from the backup.`)
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'The restore failed. Nothing changed.')
    } finally {
      setRestoring(false)
    }
  }

  const clearCache = async () => {
    try {
      await api.clearCache()
      await refresh()
      setConfirmCache(false)
      notify('Lookup cache cleared. Offline lookups will have to relearn everything.', 'info')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'The cache refused to leave.', 'error')
    }
  }

  const wipe = async () => {
    setWiping(true)
    try {
      await api.deleteAllBooks()
      await onBooksChanged()
      await refresh()
      setConfirmWipe(false)
      setWipeText('')
      notify('Every book removed. A clean, terrifying shelf.', 'info')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Couldn’t remove everything. Partly reassuring.', 'error')
    } finally {
      setWiping(false)
    }
  }

  return (
    <div className="settings-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">SETTINGS</p>
          <h1 className="page-title serif">Knobs and honesty.</h1>
          <p className="page-sub">
            A short list of things you can change. Nothing here phones home, because there is nobody home to phone.
          </p>
        </div>
        <Mushrooms size={100} className="page-creature" />
      </header>

      <div className="wobble-wrap"><Wobble seed={61} /></div>

      <div className="settings-grid">
        <section className="panel settings-panel" aria-labelledby="publishing-title">
          <div className="panel-head">
            <h2 className="serif" id="publishing-title">Publishing</h2>
            <p className="panel-sub">
              Where <code>content/books.json</code> goes. The website reads it; the app writes it; git does the rest.
            </p>
          </div>

          <form
            className="folder-form"
            onSubmit={(event) => {
              event.preventDefault()
              void saveFolder()
            }}
          >
            <label htmlFor="project-folder">Project folder</label>
            <div className="folder-row">
              <input
                id="project-folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="/Users/you/Sites/your-website"
                spellCheck={false}
                autoComplete="off"
              />
              <button type="submit" className="btn btn-secondary" disabled={!dirty || savingFolder}>
                {savingFolder ? 'Saving…' : dirty || !settings.projectFolder ? 'Save folder' : 'Saved'}
              </button>
            </div>
          </form>
          {folderError && <p className="inline-error">{folderError}</p>}

          <div className="export-path">
            {settings.exportPath ? (
              <>
                <span className="export-label">Will write to</span>
                <code>{settings.exportPath}</code>
              </>
            ) : (
              <span className="muted-italic">
                No folder yet, so the Publish button is currently decorative. Set one above.
              </span>
            )}
          </div>

          <div className="settings-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void onPublish()}
              disabled={publishing}
            >
              {publishing ? 'Writing…' : 'Publish to website'}
            </button>
            {settings.lastPublishedPath && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void reveal(settings.lastPublishedPath!)}
              >
                Show the file
              </button>
            )}
          </div>

          {settings.lastPublishedAt ? (
            <p className="last-publish">
              Last published {formatDate(settings.lastPublishedAt.slice(0, 10))} — {settings.lastPublishedPath}.
              <br />
              <span className="muted-italic">Committing and pushing remain your department.</span>
            </p>
          ) : (
            <p className="last-publish muted-italic">Never published. The website has no idea about any of this.</p>
          )}

          <div className="settings-divider"><Wobble seed={3} dashed color="var(--line-strong)" /></div>

          <div className="export-preview-note">
            <h3 className="serif small">What goes in the file</h3>
            <p>
              An updated ISO timestamp and a books array: title, author, status, started, finished, rating, pages,
              format, tags, review, quote. All {plural(settings.counts.all, 'book')} of them, whatever their status.
            </p>
          </div>
        </section>

        <section className="panel settings-panel" aria-labelledby="machine-title">
          <div className="panel-head">
            <h2 className="serif" id="machine-title">This machine</h2>
            <p className="panel-sub">The entire backend, in one file you can copy to a USB stick.</p>
          </div>

          <dl className="data-list">
            <div>
              <dt>Database</dt>
              <dd><code>{settings.dbPath}</code></dd>
            </div>
            <div>
              <dt>Size</dt>
              <dd>{fileSize(settings.dbSize)}</dd>
            </div>
            <div>
              <dt>Books</dt>
              <dd>{settings.counts.all} ({settings.counts.finished} finished, {settings.counts.reading} reading)</dd>
            </div>
            <div>
              <dt>Lookup cache</dt>
              <dd>
                {plural(settings.cache.entries, 'cached result')}
                {settings.cache.lastFetchedAt
                  ? ` · last ${formatDate(settings.cache.lastFetchedAt.slice(0, 10))}`
                  : ''}
              </dd>
            </div>
          </dl>

          <div className="settings-actions">
            <button type="button" className="btn btn-secondary btn-small" onClick={() => void reveal(settings.dbPath)}>
              Show database
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => setConfirmCache(true)}
              disabled={settings.cache.entries === 0}
            >
              Clear lookup cache
            </button>
          </div>
          <p className="hint">
            Cached lookups let ISBN and title searches work offline. Clearing them is safe; it just means the next
            lookup needs the internet again.
          </p>

          <div className="settings-divider"><Wobble seed={5} dashed color="var(--line-strong)" /></div>

          <div className="backdrop-note">
            <h3 className="serif small">The room behind this</h3>
            <p>
              Currently using <code>{settings.backgroundUrl || 'no backdrop'}</code>. Drop your own library
              image into the project as <code>public/background.jpg</code> (<code>.png</code> and{' '}
              <code>.webp</code> also work) and reload. The panels are deliberately semi-transparent, so the
              room stays visible behind the shelf.
            </p>
          </div>

          <div className="settings-divider"><Wobble seed={24} dashed color="var(--line-strong)" /></div>

          <div className="privacy-note">
            <Cat size={88} className="privacy-creature" />
            <div>
              <h3 className="serif small">Privacy, plainly</h3>
              <ul>
                <li>No accounts. There is no login because there is no server but this one.</li>
                <li>No telemetry, no analytics, no crash pings, no “anonymous usage statistics”.</li>
                <li>The only network request is an Open Library lookup you explicitly ask for.</li>
                <li>Export and backups write plain files to folders you chose. The app itself never talks to a cloud; your sync client handles that.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="panel settings-panel settings-wide" aria-labelledby="backup-title">
          <div className="panel-head">
            <h2 className="serif" id="backup-title">Backup &amp; sync</h2>
            <p className="panel-sub">
              A complete snapshot after every change. Point it at Proton Drive, iCloud Drive, or a folder on a
              drive that leaves the house.
            </p>
          </div>

          <div className="backup-layout">
            <div className="backup-main">
              <form
                className="folder-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  void saveBackupFolder()
                }}
              >
                <label htmlFor="backup-folder">Backup folder</label>
                <div className="folder-row">
                  <input
                    id="backup-folder"
                    value={backupFolder}
                    onChange={(e) => setBackupFolder(e.target.value)}
                    placeholder="/Users/you/Proton Drive/Nightstand"
                    spellCheck={false}
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    className="btn btn-secondary"
                    disabled={!backupDirty || savingBackup}
                  >
                    {savingBackup ? 'Saving…' : backupDirty ? 'Save folder' : settings.backupFolder ? 'Saved' : 'Save folder'}
                  </button>
                </div>
              </form>
              {backupError && <p className="inline-error">{backupError}</p>}

              <div className="backup-state">
                {settings.backupFolder ? (
                  <>
                    <span className="export-label">Writing snapshots to</span>
                    <code>{settings.backupDbPath}</code>
                    <p>
                      {settings.lastBackupAt
                        ? `Last snapshot ${formatDateTime(settings.lastBackupAt)} · ${plural(settings.lastBackupBooks ?? 0, 'book')}`
                        : 'No snapshot yet. It will happen on the next change, or press below.'}
                    </p>
                  </>
                ) : (
                  <span className="muted-italic">
                    No backup folder yet. Choose one above — the shelf is still safe locally until you do.
                  </span>
                )}
                {settings.lastBackupError && (
                  <p className="inline-error">Last attempt: {settings.lastBackupError}</p>
                )}
              </div>

              <div className="settings-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void backUpNow()}
                  disabled={!settings.backupFolder || backingUp}
                >
                  {backingUp ? 'Backing up…' : 'Back up now'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void reveal(settings.backupFolder)}
                  disabled={!settings.backupFolder}
                >
                  Show folder
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setConfirmRestore(true)}
                  disabled={!settings.backupFolder}
                >
                  Restore from backup
                </button>
              </div>
            </div>

            <div className="backup-note">
              <h3 className="serif small">Why a snapshot, not the live file?</h3>
              <p>
                A live SQLite database in a sync folder can be copied mid-write. The app writes a finished
                database, swaps it in atomically, and lets your sync client deal with a whole file. The live
                shelf stays local, so it stays fast and corruptible by nobody.
              </p>
              <p>
                Each snapshot includes books, tags, reviews, quotes and settings, plus a human-readable{' '}
                <code>books.json</code>. Restore replaces the shelf with the most recent snapshot.
              </p>
            </div>
          </div>
        </section>

        <section className="panel settings-panel danger-panel" aria-labelledby="leaving-title">
          <div className="panel-head">
            <h2 className="serif" id="leaving-title">Leaving</h2>
            <p className="panel-sub">For the dramatic exits. The latest snapshot is the closest thing to an undo.</p>
          </div>
          <div className="danger-row">
            <div>
              <strong>Remove every book</strong>
              <p>Empties the shelf, the tags and the reviews. The database file stays, looking embarrassed.</p>
            </div>
            <button type="button" className="btn btn-danger btn-small" onClick={() => setConfirmWipe(true)}>
              Empty the shelf
            </button>
          </div>
          <p className="side-note">
            If you want to keep a copy first, back up now. The snapshot in your backup folder is the safety net; this button is the scissors.
          </p>
        </section>

        <aside className="panel settings-side">
          <Snail size={96} />
          <h2 className="serif small">No accounts, no telemetry</h2>
          <p>
            The Nightstand runs on your computer, writes to your disk, and answers to nobody. If the internet
            disappears, the shelf does not.
          </p>
          <Wobble seed={8} dashed color="var(--line-strong)" />
          <p className="side-note">
            Book metadata comes from Open Library, an internet library worth supporting. Covers are not fetched at
            all, so there is nothing to break later.
          </p>
        </aside>
      </div>

      {confirmRestore && (
        <Modal
          title="Restore from backup?"
          onClose={() => setConfirmRestore(false)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmRestore(false)}>
                Keep the current shelf
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void restore()} disabled={restoring}>
                {restoring ? 'Restoring…' : 'Replace with backup'}
              </button>
            </>
          }
        >
          <p>
            This replaces every book and tag with the most recent snapshot
            {settings.lastBackupAt ? ` from ${formatDateTime(settings.lastBackupAt)}` : ''}. Anything added since
            then will be lost. Settings and the backup folder stay as they are.
          </p>
        </Modal>
      )}

      {confirmCache && (
        <Modal
          title="Clear the lookup cache?"
          onClose={() => setConfirmCache(false)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmCache(false)}>Keep it</button>
              <button type="button" className="btn btn-danger" onClick={() => void clearCache()}>Clear cache</button>
            </>
          }
        >
          <p>
            {plural(settings.cache.entries, 'saved lookup')} will be forgotten. Your books stay exactly where they are.
            Offline searches will need the internet again, which is a small tragedy.
          </p>
        </Modal>
      )}

      {confirmWipe && (
        <Modal
          title="Empty the entire shelf?"
          onClose={() => {
            setConfirmWipe(false)
            setWipeText('')
          }}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setConfirmWipe(false)
                  setWipeText('')
                }}
              >
                Absolutely not
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={wipeText !== 'DELETE' || wiping}
                onClick={() => void wipe()}
              >
                {wiping ? 'Removing…' : 'Remove everything'}
              </button>
            </>
          }
        >
          <p>
            This removes all {plural(settings.counts.all, 'book')}, every tag, rating, review and saved quote. There
            is no undo. If you have doubts, export first.
          </p>
          <div className="field">
            <label htmlFor="wipe-confirm">Type DELETE to confirm</label>
            <input
              id="wipe-confirm"
              value={wipeText}
              onChange={(e) => setWipeText(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
            />
          </div>
        </Modal>
      )}
    </div>
  )
}
