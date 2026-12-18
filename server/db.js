import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

/** The schema is deliberately small and boring. Boring survives upgrades. */
const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS books (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  title_norm  TEXT NOT NULL DEFAULT '',
  author      TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'want',
  started     TEXT,
  finished    TEXT,
  rating      REAL,
  pages       INTEGER,
  format      TEXT,
  review      TEXT,
  quote       TEXT,
  isbn        TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
CREATE INDEX IF NOT EXISTS idx_books_finished ON books(finished);
CREATE INDEX IF NOT EXISTS idx_books_title ON books(title);
CREATE INDEX IF NOT EXISTS idx_books_title_norm ON books(title_norm);

CREATE TABLE IF NOT EXISTS tags (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE
);

CREATE TABLE IF NOT EXISTS book_tags (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (book_id, tag_id)
);

CREATE TABLE IF NOT EXISTS metadata_cache (
  key        TEXT PRIMARY KEY,
  payload    TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`

export function resolveDataDir() {
  if (process.env.NIGHTSTAND_DATA) return path.resolve(process.env.NIGHTSTAND_DATA)
  return path.resolve(process.cwd(), 'data')
}

export function openDb(dbFile) {
  fs.mkdirSync(path.dirname(dbFile), { recursive: true })
  const db = new Database(dbFile)
  // Wait a moment rather than throwing if two windows ask at once.
  db.pragma('busy_timeout = 3000')
  db.exec(SCHEMA)
  return db
}

export function getSetting(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
  return row ? row.value : fallback
}

export function setSetting(db, key, value) {
  if (value === null || value === undefined || value === '') {
    db.prepare('DELETE FROM settings WHERE key = ?').run(key)
    return
  }
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, String(value))
}

export function allSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export function getCached(db, key) {
  const row = db.prepare('SELECT payload, fetched_at FROM metadata_cache WHERE key = ?').get(key)
  if (!row) return null
  try {
    return { data: JSON.parse(row.payload), fetchedAt: row.fetched_at }
  } catch {
    return null
  }
}

export function putCache(db, key, data) {
  const fetchedAt = new Date().toISOString()
  db.prepare(
    `INSERT INTO metadata_cache (key, payload, fetched_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`,
  ).run(key, JSON.stringify(data), fetchedAt)
  return fetchedAt
}

export function cacheStats(db) {
  const row = db.prepare('SELECT COUNT(*) AS n, MAX(fetched_at) AS last FROM metadata_cache').get()
  return { entries: row.n, lastFetchedAt: row.last ?? null }
}

export function clearCache(db) {
  db.prepare('DELETE FROM metadata_cache').run()
}
