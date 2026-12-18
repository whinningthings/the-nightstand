import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

export function expandHome(input) {
  const value = String(input || '').trim()
  if (!value) return ''
  if (value === '~') return os.homedir()
  if (value.startsWith('~/') || value.startsWith('~' + path.sep)) {
    return path.join(os.homedir(), value.slice(2))
  }
  return value
}

export function booksJsonPath(projectFolder) {
  return path.join(expandHome(projectFolder), 'content', 'books.json')
}

export class PublishError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

/**
 * Writes content/books.json into the configured project folder.
 * Atomic-ish: write a temp file, then rename, so a half-written export
 * never ships to the website.
 */
export function publishBooks(projectFolder, payload) {
  const folder = expandHome(projectFolder)
  if (!folder) {
    throw new PublishError('No project folder set yet. Point us at your website in Settings.')
  }
  let stat
  try {
    stat = fs.statSync(folder)
  } catch {
    throw new PublishError(`That folder isn’t there: ${folder}. Check the path in Settings.`)
  }
  if (!stat.isDirectory()) {
    throw new PublishError('That path is a file, not a folder. The website needs a folder.')
  }
  const contentDir = path.join(folder, 'content')
  fs.mkdirSync(contentDir, { recursive: true })
  const target = path.join(contentDir, 'books.json')
  const temp = path.join(contentDir, `.books.json.${process.pid}.tmp`)
  fs.writeFileSync(temp, JSON.stringify(payload, null, 2) + '\n', 'utf8')
  fs.renameSync(temp, target)
  return target
}
