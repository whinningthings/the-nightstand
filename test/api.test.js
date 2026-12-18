import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { openDb } from '../server/db.js'
import { createApp } from '../server/app.js'
import { normalizeTitle } from '../server/books.js'

async function makeServer() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nightstand-api-'))
  const dataDir = path.join(root, 'data')
  const siteDir = path.join(root, 'site')
  fs.mkdirSync(siteDir, { recursive: true })
  const publicDir = path.join(root, 'public')
  fs.mkdirSync(publicDir, { recursive: true })
  const backupDir = path.join(root, 'backup')
  fs.mkdirSync(backupDir, { recursive: true })
  const db = openDb(path.join(dataDir, 'nightstand.db'))
  const app = createApp({ db, dataDir, publicDir })
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address()
  const base = `http://127.0.0.1:${port}`
  const call = async (method, route, body) => {
    const response = await fetch(base + route, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    return { status: response.status, body: text ? JSON.parse(text) : null }
  }
  const close = async () => {
    try {
      await app.locals.backup?.flush?.()
    } catch {
      /* best effort in tests */
    }
    await new Promise((resolve) => server.close(resolve))
    db.close()
    fs.rmSync(root, { recursive: true, force: true })
  }
  return { base, call, close, siteDir, root, db, publicDir, backupDir }
}

test('books can be added, read and updated; duplicates are refused', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)

  const created = await srv.call('POST', '/api/books', {
    title: 'Piranesi',
    author: 'Susanna Clarke',
    status: 'finished',
    finished: '2026-02-11',
    rating: 4.5,
    pages: 245,
    format: 'paperback',
    tags: 'fantasy, favourites',
    review: 'A house that is also a person.',
    quote: 'The Beauty of the House is immeasurable.',
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.book.rating, 4.5)
  assert.deepEqual(created.body.book.tags, ['fantasy', 'favourites'])

  const dup = await srv.call('POST', '/api/books', { title: 'piranesi!', author: 'Someone else' })
  assert.equal(dup.status, 409)
  assert.match(dup.body.error, /already on the shelf/i)

  const forced = await srv.call('POST', '/api/books?allowDuplicate=1', { title: 'Piranesi' })
  assert.equal(forced.status, 201)

  const updated = await srv.call('PUT', `/api/books/${created.body.book.id}`, {
    rating: 5,
    status: 'finished',
    finished: '2026-02-12',
    tags: ['fantasy'],
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.book.rating, 5)
  assert.deepEqual(updated.body.book.tags, ['fantasy'])

  const list = await srv.call('GET', '/api/books')
  assert.equal(list.body.books.length, 2)
  assert.equal(list.body.counts.finished, 1) // the second has no finish date, still 'want'

  const search = await srv.call('GET', '/api/books?search=house')
  assert.equal(search.body.books.length, 1)
})

test('parse flags duplicates, import skips them', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)

  await srv.call('POST', '/api/books', { title: 'Piranesi', author: 'Susanna Clarke', status: 'finished' })

  const text = `Piranesi - Susanna Clarke
The Hobbit by J.R.R. Tolkien
Mistborn, Brandon Sanderson
The Left Hand of Darkness`
  const parsed = await srv.call('POST', '/api/parse', { text })
  assert.equal(parsed.status, 200)
  assert.equal(parsed.body.rows.length, 4)
  assert.equal(parsed.body.duplicateCount, 1)
  assert.equal(parsed.body.rows[0].duplicate.id !== undefined, true)
  assert.equal(parsed.body.rows[3].author, '')
  assert.equal(parsed.body.rows[3].confidence, 'check')

  const imported = await srv.call('POST', '/api/import', {
    rows: parsed.body.rows.map((row) => ({
      ...row,
      finished: '2026-03-01',
      tags: ['imported'],
    })),
  })
  assert.equal(imported.status, 200)
  assert.equal(imported.body.added, 3)
  assert.equal(imported.body.skipped.length, 1)
  assert.match(imported.body.skipped[0].reason, /already on the shelf/i)

  const list = await srv.call('GET', '/api/books')
  assert.equal(list.body.counts.all, 4)
  const hobbit = list.body.books.find((b) => b.title === 'The Hobbit')
  assert.deepEqual(hobbit.tags, ['imported'])
})

test('import dedupes within a batch as well', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)
  const imported = await srv.call('POST', '/api/import', {
    rows: [
      { title: 'Mistborn', author: 'Brandon Sanderson' },
      { title: 'mistborn!', author: 'B. Sanderson' },
    ],
  })
  assert.equal(imported.body.added, 1)
  assert.equal(imported.body.skipped.length, 1)
})

test('yearly summary counts finishes, ratings and months', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)
  const year = new Date().getFullYear()

  await srv.call('POST', '/api/books', {
    title: 'One', status: 'finished', finished: `${year}-01-05`, rating: 4, pages: 100,
  })
  await srv.call('POST', '/api/books', {
    title: 'Two', status: 'finished', finished: `${year}-01-20`, rating: 5, pages: 200,
  })
  await srv.call('POST', '/api/books', {
    title: 'Three', status: 'finished', finished: `${year}-03-02`, rating: 3.5, pages: 50,
  })
  await srv.call('POST', '/api/books', {
    title: 'Not counted', status: 'reading', started: `${year}-04-01`,
  })

  const summary = await srv.call('GET', `/api/stats/year?year=${year}`)
  assert.equal(summary.body.finished, 3)
  assert.equal(summary.body.averageRating, 4.17)
  assert.equal(summary.body.pages, 350)
  assert.equal(summary.body.months[0].count, 2)
  assert.equal(summary.body.months[2].count, 1)
  assert.deepEqual(summary.body.years, [year])
})

test('publishing writes the exact website payload', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)

  await srv.call('POST', '/api/books', {
    title: 'Piranesi',
    author: 'Susanna Clarke',
    status: 'finished',
    started: '2026-01-28',
    finished: '2026-02-11',
    rating: 4.5,
    pages: 245,
    format: 'paperback',
    tags: ['fantasy', 'favourites'],
    review: 'A house that is also a person.',
    quote: 'The Beauty of the House is immeasurable.',
  })

  const noFolder = await srv.call('POST', '/api/publish')
  assert.equal(noFolder.status, 400)
  assert.equal(noFolder.body.needsFolder, true)

  const saved = await srv.call('PUT', '/api/settings', { projectFolder: srv.siteDir })
  assert.equal(saved.status, 200)

  const published = await srv.call('POST', '/api/publish')
  assert.equal(published.status, 200)
  assert.equal(published.body.count, 1)

  const target = path.join(srv.siteDir, 'content', 'books.json')
  assert.equal(published.body.path, target)
  const payload = JSON.parse(fs.readFileSync(target, 'utf8'))
  assert.ok(!Number.isNaN(Date.parse(payload.updated)))
  assert.equal(payload.books.length, 1)
  assert.deepEqual(Object.keys(payload.books[0]), [
    'title', 'author', 'status', 'started', 'finished', 'rating', 'pages',
    'format', 'tags', 'review', 'quote',
  ])
  assert.deepEqual(payload.books[0].tags, ['fantasy', 'favourites'])
  assert.equal(payload.books[0].rating, 4.5)
})

test('settings refuse a folder that does not exist', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)
  const result = await srv.call('PUT', '/api/settings', { projectFolder: '/definitely/not/here' })
  assert.equal(result.status, 400)
  assert.match(result.body.error, /No folder/)
})

test('deleting every book requires the magic word', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)
  await srv.call('POST', '/api/books', { title: 'A Book' })
  const refused = await srv.call('DELETE', '/api/books', {})
  assert.equal(refused.status, 400)
  const deleted = await srv.call('DELETE', '/api/books', { confirm: 'DELETE' })
  assert.equal(deleted.status, 200)
  const list = await srv.call('GET', '/api/books')
  assert.equal(list.body.books.length, 0)
  assert.equal(list.body.counts.all, 0)
})

test('backup mirrors the shelf and restores it', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)

  await srv.call('POST', '/api/books', {
    title: 'Piranesi', author: 'Susanna Clarke', status: 'finished',
    finished: '2026-02-11', rating: 4.5, tags: ['fantasy'],
  })
  const noFolder = await srv.call('POST', '/api/backup')
  assert.equal(noFolder.status, 400)

  const saved = await srv.call('PUT', '/api/settings', { backupFolder: srv.backupDir })
  assert.equal(saved.status, 200)

  const snapshotDb = path.join(srv.backupDir, 'nightstand-backup.db')
  const snapshotJson = path.join(srv.backupDir, 'books.json')
  assert.ok(fs.existsSync(snapshotDb))
  assert.ok(fs.existsSync(snapshotJson))
  const snapshot = new Database(snapshotDb, { readonly: true, fileMustExist: true })
  assert.equal(snapshot.prepare('SELECT COUNT(*) AS n FROM books').get().n, 1)
  snapshot.close()
  const payload = JSON.parse(fs.readFileSync(snapshotJson, 'utf8'))
  assert.equal(payload.books[0].title, 'Piranesi')
  assert.equal(payload.books[0].rating, 4.5)

  await srv.call('POST', '/api/books', { title: 'Mistborn', author: 'Brandon Sanderson' })
  const forced = await srv.call('POST', '/api/backup')
  assert.equal(forced.status, 200)
  assert.equal(forced.body.books, 2)

  const list = await srv.call('GET', '/api/books')
  const piranesi = list.body.books.find((b) => b.title === 'Piranesi')
  await srv.call('DELETE', `/api/books/${piranesi.id}`)
  const afterDelete = await srv.call('GET', '/api/books')
  assert.equal(afterDelete.body.books.length, 1)

  const wrong = await srv.call('POST', '/api/restore', { confirm: 'no' })
  assert.equal(wrong.status, 400)
  const restored = await srv.call('POST', '/api/restore', { confirm: 'RESTORE' })
  assert.equal(restored.status, 200)
  assert.equal(restored.body.books, 2)

  const afterRestore = await srv.call('GET', '/api/books')
  assert.equal(afterRestore.body.books.length, 2)
  const restoredPiranesi = afterRestore.body.books.find((b) => b.title === 'Piranesi')
  assert.equal(restoredPiranesi.rating, 4.5)
  assert.deepEqual(restoredPiranesi.tags, ['fantasy'])
})

test('settings expose a drop-in background image', async (t) => {
  const srv = await makeServer()
  t.after(srv.close)
  let settings = await srv.call('GET', '/api/settings')
  assert.equal(settings.body.backgroundUrl, null)

  fs.writeFileSync(path.join(srv.publicDir, 'background.jpg'), 'not really a jpeg, but a file')
  settings = await srv.call('GET', '/api/settings')
  assert.equal(settings.body.backgroundUrl, '/background.jpg')
})

test('normalizeTitle is stable enough to trust with duplicates', () => {
  assert.equal(normalizeTitle('The Hobbit, or There and Back Again'), normalizeTitle('the hobbit or there and back again'))
})
