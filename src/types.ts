export type Status = 'reading' | 'finished' | 'want' | 'dropped'

export type Book = {
  id: string
  title: string
  author: string
  status: Status
  started: string | null
  finished: string | null
  rating: number | null
  pages: number | null
  format: string | null
  review: string | null
  quote: string | null
  isbn: string | null
  created_at: string
  updated_at: string
  tags: string[]
}

export type Draft = {
  title: string
  author: string
  status: Status
  started: string
  finished: string
  rating: number | null
  pages: string
  format: string
  tags: string
  review: string
  quote: string
  isbn: string
}

export type Counts = { all: number; reading: number; finished: number; want: number; dropped: number }

export type ImportFlag = { code: string; message: string }

export type ImportRow = {
  title: string
  author: string
  status: Status
  started: string | null
  finished: string | null
  rating: number | null
  pages: number | null
  format: string | null
  tags: string[]
  review: string | null
  quote: string | null
  isbn: string | null
  raw: string
  line?: number
  flags: ImportFlag[]
  confidence: 'ok' | 'check'
  source: string
  duplicate: { id: string; title: string; author: string } | null
}

export type ParseResult = {
  kind: string
  rows: ImportRow[]
  error: string | null
  duplicateCount: number
  flaggedCount: number
  totalRows: number
}

export type LookupResult = {
  key: string | null
  title: string
  author: string
  authors: string[]
  pages: number | null
  year: number | null
  isbn: string | null
}

export type Settings = {
  projectFolder: string
  exportPath: string | null
  dataDir: string
  dbPath: string
  dbSize: number
  counts: Counts
  cache: { entries: number; lastFetchedAt: string | null }
  lastPublishedAt: string | null
  lastPublishedPath: string | null
  backupFolder: string
  backupDbPath: string | null
  backupJsonPath: string | null
  lastBackupAt: string | null
  lastBackupError: string | null
  lastBackupBooks: number | null
  lastRestoreAt: string | null
  backgroundUrl: string | null
}

export type YearSummary = {
  year: number
  finished: number
  averageRating: number | null
  ratedCount: number
  pages: number
  months: { month: number; count: number }[]
  formats: Record<string, number>
  years: number[]
  books: {
    id: string
    title: string
    author: string
    rating: number | null
    finished: string
    format: string | null
    pages: number | null
    tags: string[]
  }[]
}

export type PublishResult = {
  path: string
  count: number
  updated: string
  writtenAt: string
}
