import type { Status } from './types'

export const STATUS_ORDER: Status[] = ['reading', 'want', 'finished', 'dropped']

export const STATUS_LABEL: Record<Status, string> = {
  reading: 'Reading',
  finished: 'Finished',
  want: 'Want to read',
  dropped: 'Dropped',
}

export const FORMAT_LABEL: Record<string, string> = {
  paperback: 'Paperback',
  hardcover: 'Hardcover',
  ebook: 'Ebook',
  audiobook: 'Audiobook',
  other: 'Other',
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function parts(value: string | null | undefined) {
  if (!value) return null
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return null
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) }
}

export function formatDate(value: string | null | undefined, opts: { long?: boolean; year?: boolean } = {}) {
  const p = parts(value)
  if (!p) return ''
  const month = opts.long ? MONTHS_LONG[p.m - 1] : MONTHS[p.m - 1]
  const year = opts.year === false ? '' : ` ${p.y}`
  return `${p.d} ${month}${year}`
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function shortDate(value: string | null | undefined) {
  const p = parts(value)
  if (!p) return ''
  return `${String(p.d).padStart(2, '0')} ${MONTHS[p.m - 1]}`
}

export function monthName(m: number) {
  return MONTHS[m - 1] || ''
}

export function todayIso() {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - offset).toISOString().slice(0, 10)
}

export function currentYear() {
  return new Date().getFullYear()
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

export function ratingText(rating: number | null) {
  return rating ? `${rating.toFixed(1).replace(/\.0$/, '')} / 5` : 'Not rated'
}

export function fileSize(bytes: number) {
  if (!bytes) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function cx(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(' ')
}

export function formatLabel(format: string | null) {
  if (!format) return ''
  return FORMAT_LABEL[format] || format.charAt(0).toUpperCase() + format.slice(1)
}

export function parseTags(value: string): string[] {
  return value
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
}
