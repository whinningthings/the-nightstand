import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDb, resolveDataDir } from './db.js'
import { createApp } from './app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const dataDir = resolveDataDir()
const port = Number(process.env.NIGHTSTAND_PORT || 4646)
const host = '127.0.0.1'

const db = openDb(path.join(dataDir, 'nightstand.db'))
const app = createApp({
  db,
  dataDir,
  distDir: path.join(root, 'dist'),
  publicDir: path.join(root, 'public'),
  startedAt: new Date().toISOString(),
})

const server = app.listen(port, host, () => {
  console.log('')
  console.log('  The Nightstand is open.')
  console.log(`  http://${host}:${port}`)
  console.log(`  shelf: ${path.join(dataDir, 'nightstand.db')}`)
  console.log('  No accounts. No telemetry. Just this machine.')
  console.log('')
})

async function shutdown() {
  try {
    await app.locals.backup?.flush?.()
  } catch {
    /* best effort */
  }
  server.close(() => {
    db.close()
    process.exit(0)
  })
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => void shutdown())
}
