import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import Database from 'better-sqlite3'
import {
  createBook,
  countsByStatus,
  deleteAllBooks,
  deleteBook,
  exportPayload,
  findDuplicate,
  getBook,
  listBooks,
  listTags,
  normalizeBookInput,
  normalizeTitle,
  updateBook,
  yearlySummary,
} from './books.js'
import { allSettings, cacheStats, clearCache, getSetting, setSetting } from './db.js'
import { parseImport } from './parse.js'
import { lookup } from './openlibrary.js'
import { booksJsonPath, expandHome, publishBooks } from './export.js'
import { createBackupService } from './backup.js'

export function createApp({ db, dataDir, distDir, publicDir, startedAt = new Date().toISOString() }) {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '8mb' }))
  app.locals.backup = createBackupService({ db })
  const scheduleBackup = () => app.locals.backup.schedule()

  const findBackground = () => {
    const names = ['background.png', 'background.jpg', 'background.jpeg', 'background.webp', 'background.svg']
    const dirs = [publicDir, distDir].filter(Boolean)
    for (const name of names) {
      for (const dir of dirs) {
        try {
          if (fs.existsSync(path.join(dir, name))) return `/${name}`
        } catch {
          /* keep looking */
        }
      }
    }
    return null
  }

  const asInt = (value, fallback = 0) => {
    const n = Number.parseInt(String(value), 10)
    return Number.isFinite(n) ? n : fallback
  }

  if (getSetting(db, 'backup_folder', '')) scheduleBackup()

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, startedAt, books: countsByStatus(db).all })
  })

  app.get('/api/books', (req, res) => {
    const books = listBooks(db, {
      search: String(req.query.search || ''),
      status: String(req.query.status || ''),
      tag: String(req.query.tag || ''),
      sort: String(req.query.sort || 'recent'),
    })
    res.json({ books, counts: countsByStatus(db) })
  })

  app.get('/api/books/:id', (req, res) => {
    const book = getBook(db, req.params.id)
    if (!book) return res.status(404).json({ error: 'That book isn’t on this shelf.' })
    res.json({ book })
  })

  app.post('/api/books', (req, res) => {
    try {
      const book = createBook(db, req.body || {}, {
        allowDuplicate: req.query.allowDuplicate === '1',
      })
      scheduleBackup()
      res.status(201).json({ book })
    } catch (err) {
      if (err.status === 409) {
        return res.status(409).json({ error: err.message, existing: err.existing })
      }
      throw err
    }
  })

  app.put('/api/books/:id', (req, res) => {
    const book = updateBook(db, req.params.id, req.body || {})
    if (!book) return res.status(404).json({ error: 'That book isn’t on this shelf.' })
    scheduleBackup()
    res.json({ book })
  })

  app.delete('/api/books/:id', (req, res) => {
    const ok = deleteBook(db, req.params.id)
    if (!ok) return res.status(404).json({ error: 'Already gone. Nothing to remove.' })
    scheduleBackup()
    res.json({ ok: true })
  })

  app.delete('/api/books', (req, res) => {
    if (req.body?.confirm !== 'DELETE') {
      return res.status(400).json({ error: 'Say DELETE if you really mean it.' })
    }
    deleteAllBooks(db)
    scheduleBackup()
    res.json({ ok: true })
  })

  app.get('/api/tags', (_req, res) => {
    res.json({ tags: listTags(db) })
  })

  app.get('/api/stats/year', (req, res) => {
    const year = req.query.year ? asInt(req.query.year, new Date().getFullYear()) : new Date().getFullYear()
    res.json(yearlySummary(db, year))
  })

  app.get('/api/settings', (_req, res) => {
    const settings = allSettings(db)
    const counts = countsByStatus(db)
    const projectFolder = settings.project_folder || ''
    let dbSize = 0
    try {
      for (const suffix of ['', '-wal', '-shm']) {
        try {
          dbSize += fs.statSync(path.join(dataDir, 'nightstand.db') + suffix).size
        } catch {
          /* missing is fine */
        }
      }
    } catch {
      /* size is a nicety */
    }
    res.json({
      projectFolder,
      exportPath: projectFolder ? booksJsonPath(projectFolder) : null,
      dataDir,
      dbPath: path.join(dataDir, 'nightstand.db'),
      dbSize,
      counts,
      cache: cacheStats(db),
      lastPublishedAt: settings.last_published_at || null,
      lastPublishedPath: settings.last_published_path || null,
      backupFolder: settings.backup_folder || '',
      backupDbPath: settings.backup_folder
        ? path.join(settings.backup_folder, 'nightstand-backup.db')
        : null,
      backupJsonPath: settings.backup_folder ? path.join(settings.backup_folder, 'books.json') : null,
      lastBackupAt: settings.last_backup_at || null,
      lastBackupError: settings.last_backup_error || null,
      lastBackupBooks: settings.last_backup_books ? Number(settings.last_backup_books) : null,
      lastRestoreAt: settings.last_restore_at || null,
      backgroundUrl: findBackground(),
    })
  })

  const resolveFolder = (value) => {
    const resolved = path.resolve(expandHome(String(value || '').trim()))
    let stat = null
    try {
      stat = fs.statSync(resolved)
    } catch {
      /* handled by the caller */
    }
    return stat && stat.isDirectory() ? resolved : null
  }

  app.put('/api/settings', async (req, res) => {
    const { projectFolder, backupFolder } = req.body || {}
    if (projectFolder !== undefined) {
      const value = String(projectFolder || '').trim()
      if (value) {
        const resolved = resolveFolder(value)
        if (!resolved) {
          return res.status(400).json({ error: `No folder at ${path.resolve(expandHome(value))}. Make it first, or fix the path.` })
        }
        setSetting(db, 'project_folder', resolved)
      } else {
        setSetting(db, 'project_folder', '')
      }
    }
    if (backupFolder !== undefined) {
      const value = String(backupFolder || '').trim()
      if (value) {
        const resolved = resolveFolder(value)
        if (!resolved) {
          return res.status(400).json({ error: `No backup folder at ${path.resolve(expandHome(value))}. Make it first, or fix the path.` })
        }
        setSetting(db, 'backup_folder', resolved)
        await app.locals.backup.run()
      } else {
        setSetting(db, 'backup_folder', '')
        setSetting(db, 'last_backup_error', '')
      }
    }
    scheduleBackup()
    res.json({ ok: true, settings: allSettings(db) })
  })

  app.post('/api/backup', async (_req, res) => {
    if (!getSetting(db, 'backup_folder', '')) {
      return res.status(400).json({ error: 'No backup folder set yet. Choose one in Settings.' })
    }
    const result = await app.locals.backup.run()
    if (result && !result.ok) return res.status(500).json({ error: result.error })
    res.json(result)
  })

  app.post('/api/restore', (req, res) => {
    if (req.body?.confirm !== 'RESTORE') {
      return res.status(400).json({ error: 'Say RESTORE if you really mean it.' })
    }
    const folder = getSetting(db, 'backup_folder', '')
    if (!folder) return res.status(400).json({ error: 'No backup folder set, so there is nothing to restore.' })
    const backupFile = path.join(folder, 'nightstand-backup.db')
    if (!fs.existsSync(backupFile)) {
      return res.status(404).json({ error: 'There is no backup database in that folder yet.' })
    }

    const temp = path.join(dataDir, `.restore-${Date.now()}.db`)
    fs.copyFileSync(backupFile, temp)
    let source = null
    try {
      source = new Database(temp, { readonly: true, fileMustExist: true })
      const hasBooks = source
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'books'")
        .get()
      if (!hasBooks) throw new Error('That backup does not look like a Nightstand database.')

      const books = source.prepare('SELECT * FROM books').all()
      const tags = source.prepare('SELECT * FROM tags').all()
      const links = source.prepare('SELECT * FROM book_tags').all()

      app.locals.backup.cancel()
      const tx = db.transaction(() => {
        db.prepare('DELETE FROM book_tags').run()
        db.prepare('DELETE FROM books').run()
        db.prepare('DELETE FROM tags').run()
        const insertBook = db.prepare(
          `INSERT INTO books (id, title, title_norm, author, status, started, finished, rating, pages, format, review, quote, isbn, created_at, updated_at)
           VALUES (@id, @title, @title_norm, @author, @status, @started, @finished, @rating, @pages, @format, @review, @quote, @isbn, @created_at, @updated_at)`,
        )
        for (const book of books) {
          insertBook.run({
            ...book,
            title_norm: book.title_norm || normalizeTitle(book.title),
          })
        }
        const insertTag = db.prepare('INSERT INTO tags (id, name) VALUES (@id, @name)')
        for (const tag of tags) insertTag.run(tag)
        const insertLink = db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (@book_id, @tag_id)')
        for (const link of links) insertLink.run(link)
      })
      tx()
      setSetting(db, 'last_restore_at', new Date().toISOString())
      scheduleBackup()
      res.json({ ok: true, books: books.length })
    } catch (err) {
      res.status(500).json({ error: err.message || 'The restore failed. The current shelf is untouched.' })
    } finally {
      try {
        source?.close()
      } catch {
        /* already closed */
      }
      try {
        fs.unlinkSync(temp)
      } catch {
        /* gone */
      }
    }
  })

  app.get('/api/cache', (_req, res) => {
    res.json(cacheStats(db))
  })

  app.delete('/api/cache', (_req, res) => {
    clearCache(db)
    res.json({ ok: true })
  })

  app.post('/api/lookup', async (req, res) => {
    const { isbn, title, author, force } = req.body || {}
    const result = await lookup(db, { isbn, title, author, force: Boolean(force) })
    res.json(result)
  })

  app.post('/api/parse', (req, res) => {
    const text = String(req.body?.text || '')
    const parsed = parseImport(text)
    const rows = (parsed.rows || []).map((row) => {
      const duplicate = findDuplicate(db, row.title)
      return {
        ...row,
        duplicate: duplicate
          ? { id: duplicate.id, title: duplicate.title, author: duplicate.author }
          : null,
      }
    })
    res.json({
      kind: parsed.kind,
      rows,
      error: parsed.error || null,
      duplicateCount: rows.filter((r) => r.duplicate).length,
      flaggedCount: rows.filter((r) => r.confidence === 'check' && !r.duplicate).length,
      totalRows: parsed.totalRows ?? rows.length,
    })
  })

  app.post('/api/import', (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : []
    if (rows.length === 0) {
      return res.status(400).json({ error: 'Nothing to import. The parse step made no books.' })
    }
    const added = []
    const skipped = []
    const seen = new Set()
    const tx = db.transaction(() => {
      for (const row of rows) {
        const title = String(row?.title || '').trim()
        if (!title) {
          skipped.push({ title: row?.raw || '(untitled)', reason: 'No title' })
          continue
        }
        const key = normalizeBookInput({ ...row, title }).title_norm
        if (seen.has(key)) {
          skipped.push({ title, reason: 'Duplicate in this batch' })
          continue
        }
        const existing = findDuplicate(db, title)
        if (existing) {
          skipped.push({ title, reason: `Already on the shelf (“${existing.title}”)`, id: existing.id })
          seen.add(key)
          continue
        }
        seen.add(key)
        try {
          added.push(createBook(db, row, { allowDuplicate: true }))
        } catch (err) {
          skipped.push({ title, reason: err.message })
        }
      }
    })
    try {
      tx()
    } catch (err) {
      return res.status(400).json({ error: err.message })
    }
    scheduleBackup()
    res.json({ added: added.length, skipped, books: added })
  })

  app.get('/api/export', (_req, res) => {
    const payload = exportPayload(db)
    res.json({ payload, preview: JSON.stringify(payload, null, 2) })
  })

  app.post('/api/publish', (_req, res) => {
    const folder = getSetting(db, 'project_folder', '')
    if (!folder) {
      return res.status(400).json({
        error: 'Nowhere to publish to yet. Point us at your project folder in Settings.',
        needsFolder: true,
      })
    }
    const payload = exportPayload(db)
    let target
    try {
      target = publishBooks(folder, payload)
    } catch (err) {
      return res.status(err.status || 500).json({ error: err.message })
    }
    const writtenAt = new Date().toISOString()
    setSetting(db, 'last_published_at', writtenAt)
    setSetting(db, 'last_published_path', target)
    res.json({ path: target, count: payload.books.length, updated: payload.updated, writtenAt })
  })

  app.post('/api/reveal', (req, res) => {
    const target = String(req.body?.path || '')
    if (!target || !fs.existsSync(target)) {
      return res.status(404).json({ error: 'That file isn’t there anymore.' })
    }
    try {
      if (process.platform === 'darwin') {
        spawn('open', ['-R', target], { detached: true, stdio: 'ignore' }).unref()
      } else if (process.platform === 'win32') {
        spawn('explorer', [`/select,${target}`], { detached: true, stdio: 'ignore' }).unref()
      } else {
        spawn('xdg-open', [path.dirname(target)], { detached: true, stdio: 'ignore' }).unref()
      }
      res.json({ ok: true })
    } catch {
      res.status(500).json({ error: 'Couldn’t open the folder. It’s shy.' })
    }
  })

  // Public files are also served from source so a background dropped in
  // public/ works in production without a rebuild.
  if (publicDir && fs.existsSync(publicDir)) {
    app.use(express.static(publicDir, { index: false, maxAge: '1h' }))
  }

  // Built frontend, if it exists. In dev, Vite serves this instead.
  if (!distDir || !fs.existsSync(distDir)) {
    app.get('/', (_req, res) => {
      res
        .status(503)
        .type('text/plain')
        .send('The Nightstand API is awake, but the interface has not been built.\nRun `npm run build` first, or use `npm run dev` while working on it.\n')
    })
  }
  if (distDir && fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }))
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'))
    })
  }

  app.use((req, res) => {
    res.status(404).json({ error: `No route at ${req.method} ${req.path}. Nothing to see.` })
  })

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || 500
    if (status >= 500) console.error('[nightstand]', err)
    res.status(status).json({
      error: err.message || 'Something went wrong, and it wasn’t even interesting.',
    })
  })

  return app
}
