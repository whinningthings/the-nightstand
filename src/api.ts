import type {
  Book,
  Counts,
  Draft,
  LookupResult,
  ParseResult,
  PublishResult,
  Settings,
  Status,
  YearSummary,
} from './types'

export class ApiError extends Error {
  status: number
  payload: Record<string, unknown>

  constructor(message: string, status: number, payload: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.payload = payload
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const text = await response.text()
  let body: Record<string, unknown> = {}
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    body = { error: text }
  }
  if (!response.ok) {
    throw new ApiError(
      String(body.error || `Request failed (${response.status})`),
      response.status,
      body,
    )
  }
  return body as T
}

export function draftFromBook(book: Book): Draft {
  return {
    title: book.title,
    author: book.author,
    status: book.status,
    started: book.started || '',
    finished: book.finished || '',
    rating: book.rating,
    pages: book.pages ? String(book.pages) : '',
    format: book.format || '',
    tags: book.tags.join(', '),
    review: book.review || '',
    quote: book.quote || '',
    isbn: book.isbn || '',
  }
}

export function emptyDraft(status: Status = 'want'): Draft {
  return {
    title: '',
    author: '',
    status,
    started: '',
    finished: '',
    rating: null,
    pages: '',
    format: '',
    tags: '',
    review: '',
    quote: '',
    isbn: '',
  }
}

export function draftToPayload(draft: Draft) {
  return {
    title: draft.title,
    author: draft.author,
    status: draft.status,
    started: draft.started || null,
    finished: draft.finished || null,
    rating: draft.rating,
    pages: draft.pages || null,
    format: draft.format || null,
    tags: draft.tags,
    review: draft.review,
    quote: draft.quote,
    isbn: draft.isbn || null,
  }
}

export const api = {
  books: (params: { search?: string; status?: string; tag?: string; sort?: string } = {}) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value) query.set(key, value)
    }
    return request<{ books: Book[]; counts: Counts }>(`/api/books?${query.toString()}`)
  },
  createBook: (draft: Draft, allowDuplicate = false) =>
    request<{ book: Book }>(`/api/books${allowDuplicate ? '?allowDuplicate=1' : ''}`, {
      method: 'POST',
      body: JSON.stringify(draftToPayload(draft)),
    }),
  updateBook: (id: string, draft: Draft) =>
    request<{ book: Book }>(`/api/books/${id}`, {
      method: 'PUT',
      body: JSON.stringify(draftToPayload(draft)),
    }),
  deleteBook: (id: string) => request<{ ok: true }>(`/api/books/${id}`, { method: 'DELETE' }),
  deleteAllBooks: () =>
    request<{ ok: true }>('/api/books', {
      method: 'DELETE',
      body: JSON.stringify({ confirm: 'DELETE' }),
    }),
  tags: () => request<{ tags: { name: string; count: number }[] }>('/api/tags'),
  settings: () => request<Settings>('/api/settings'),
  saveSettings: (settings: { projectFolder?: string; backupFolder?: string }) =>
    request<{ ok: true }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
  backupNow: () =>
    request<{ ok: boolean; at: string; path: string; jsonPath: string; books: number }>(
      '/api/backup',
      { method: 'POST' },
    ),
  restoreBackup: () =>
    request<{ ok: true; books: number }>('/api/restore', {
      method: 'POST',
      body: JSON.stringify({ confirm: 'RESTORE' }),
    }),
  parse: (text: string) =>
    request<ParseResult>('/api/parse', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  importRows: (rows: import('./types').ImportRow[]) =>
    request<{ added: number; skipped: { title: string; reason: string; id?: string }[]; books: Book[] }>(
      '/api/import',
      { method: 'POST', body: JSON.stringify({ rows }) },
    ),
  lookup: (params: { isbn?: string; title?: string; author?: string; force?: boolean }) =>
    request<{ source: 'cache' | 'cache-stale' | 'network'; fetchedAt: string; results: LookupResult[] }>(
      '/api/lookup',
      { method: 'POST', body: JSON.stringify(params) },
    ),
  publish: () => request<PublishResult>('/api/publish', { method: 'POST' }),
  year: (year?: number) =>
    request<YearSummary>(`/api/stats/year${year ? `?year=${year}` : ''}`),
  clearCache: () => request<{ ok: true }>('/api/cache', { method: 'DELETE' }),
  reveal: (path: string) =>
    request<{ ok: true }>('/api/reveal', { method: 'POST', body: JSON.stringify({ path }) }),
}
