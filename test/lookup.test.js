import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { openDb } from '../server/db.js'
import { lookup } from '../server/openlibrary.js'

function makeDb(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nightstand-lookup-'))
  const db = openDb(path.join(root, 'nightstand.db'))
  t.after(() => {
    db.close()
    fs.rmSync(root, { recursive: true, force: true })
  })
  return db
}

const FAKE_BODY = {
  docs: [
    {
      key: '/works/OL1W',
      title: 'Piranesi',
      author_name: ['Susanna Clarke'],
      first_publish_year: 2020,
      number_of_pages_median: 245,
      isbn: ['9781635575637', '1635575632'],
    },
    { key: '/works/OL2W', title: 'Piranesi', author_name: ['Susanna Clarke'], isbn: [] },
    { key: '/works/OL1W', title: 'Piranesi (duplicate edition)' },
    { key: '/works/OL3W', title: '' },
  ],
}

test('lookup normalises results and then serves them from cache', async (t) => {
  const db = makeDb(t)
  const realFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = realFetch
  })

  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return {
      ok: true,
      json: async () => FAKE_BODY,
    }
  }

  const fresh = await lookup(db, { isbn: '978-1-63557-563-7' })
  assert.equal(fresh.source, 'network')
  assert.equal(calls, 1)
  assert.equal(fresh.results.length, 2) // duplicates by key and empty titles removed
  assert.equal(fresh.results[0].title, 'Piranesi')
  assert.equal(fresh.results[0].author, 'Susanna Clarke')
  assert.equal(fresh.results[0].pages, 245)
  assert.equal(fresh.results[0].isbn, '9781635575637')

  // The network can go away now. The answer should not.
  globalThis.fetch = async () => {
    throw new Error('offline')
  }
  const cached = await lookup(db, { isbn: '9781635575637' })
  assert.equal(cached.source, 'cache')
  assert.equal(cached.results[0].title, 'Piranesi')
  assert.equal(calls, 1)

  // A forced refresh that cannot reach the network falls back to stale cache,
  // labelled honestly so the UI can say so.
  const stale = await lookup(db, { isbn: '9781635575637', force: true })
  assert.equal(stale.source, 'cache-stale')
  assert.equal(stale.results[0].title, 'Piranesi')
})

test('offline lookup without cache fails kindly', async (t) => {
  const db = makeDb(t)
  const realFetch = globalThis.fetch
  t.after(() => {
    globalThis.fetch = realFetch
  })
  globalThis.fetch = async () => {
    throw new Error('offline')
  }
  await assert.rejects(
    () => lookup(db, { title: 'A Book Nobody Cached' }),
    /Cached lookups still work/,
  )
})

test('lookup requires something to look up', async (t) => {
  const db = makeDb(t)
  await assert.rejects(() => lookup(db, {}), /ISBN or a title/)
})
