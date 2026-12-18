import fs from 'node:fs'
import path from 'node:path'
import { exportPayload } from './books.js'
import { getSetting, setSetting } from './db.js'

/**
 * Proton Drive (or any folder) backup mirror.
 *
 * The live SQLite file stays local. After a change we write a complete,
 * consistent snapshot with SQLite's own backup API into a temp file, then
 * atomically rename it into place. A sync client never sees a half-written
 * database, and books.json rides along as the human-readable copy.
 */
export function createBackupService({ db }) {
  let timer = null
  let running = null
  let queued = false

  const folder = () => String(getSetting(db, 'backup_folder', '') || '').trim()

  function schedule(delay = 1200) {
    if (!folder()) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void run()
    }, delay)
  }

  async function run() {
    if (running) {
      queued = true
      return running
    }
    const target = folder()
    if (!target) return null
    running = perform(target)
    try {
      return await running
    } finally {
      running = null
      if (queued) {
        queued = false
        schedule(250)
      }
    }
  }

  async function perform(target) {
    try {
      fs.mkdirSync(target, { recursive: true })
      const dbPath = path.join(target, 'nightstand-backup.db')
      const jsonPath = path.join(target, 'books.json')
      const dbTmp = `${dbPath}.tmp`
      const jsonTmp = `${jsonPath}.tmp`

      if (fs.existsSync(dbTmp)) fs.unlinkSync(dbTmp)
      await db.backup(dbTmp)
      fs.renameSync(dbTmp, dbPath)

      const payload = exportPayload(db)
      fs.writeFileSync(jsonTmp, JSON.stringify(payload, null, 2) + '\n', 'utf8')
      fs.renameSync(jsonTmp, jsonPath)

      const when = new Date().toISOString()
      setSetting(db, 'last_backup_at', when)
      setSetting(db, 'last_backup_path', dbPath)
      setSetting(db, 'last_backup_books', String(payload.books.length))
      setSetting(db, 'last_backup_error', '')
      return { ok: true, at: when, path: dbPath, jsonPath, books: payload.books.length }
    } catch (err) {
      setSetting(db, 'last_backup_error', err.message || 'Backup failed')
      return { ok: false, error: err.message || 'Backup failed' }
    }
  }

  function cancel() {
    if (timer) clearTimeout(timer)
    timer = null
    queued = false
  }

  async function flush() {
    cancel()
    if (running) {
      try {
        await running
      } catch {
        /* reported by run() */
      }
    }
    return run()
  }

  return { schedule, run, flush, cancel }
}
