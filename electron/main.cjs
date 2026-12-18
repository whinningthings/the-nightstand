/* The Nightstand, wrapped as a desktop app.
 * The existing Express + SQLite server runs inside the Electron main process,
 * the window talks to it over loopback, and the database lives in userData.
 */
const { app, BrowserWindow, Menu, shell, dialog } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { once } = require('node:events')

app.setName('The Nightstand')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-domain-reliability')
app.commandLine.appendSwitch('disable-breakpad')
app.commandLine.appendSwitch('no-pings')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()

let win = null
let server = null
let db = null
let api = null
let currentPort = null

function appRoot() {
  return path.join(__dirname, '..')
}

async function startServer() {
  const { openDb } = await import(pathToFileURL(path.join(appRoot(), 'server/db.js')).href)
  const { createApp } = await import(pathToFileURL(path.join(appRoot(), 'server/app.js')).href)

  const dataDir = process.env.NIGHTSTAND_DATA
    ? path.resolve(process.env.NIGHTSTAND_DATA)
    : path.join(app.getPath('userData'), 'data')

  db = openDb(path.join(dataDir, 'nightstand.db'))
  api = createApp({
    db,
    dataDir,
    distDir: path.join(appRoot(), 'dist'),
    publicDir: path.join(appRoot(), 'public'),
  })

  server = api.listen(0, '127.0.0.1')
  await once(server, 'listening')
  currentPort = server.address().port
  console.log(`[nightstand] serving on http://127.0.0.1:${currentPort}`)
  console.log(`[nightstand] shelf at ${path.join(dataDir, 'nightstand.db')}`)
}

function buildMenu() {
  const template = [
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow() {
  if (!currentPort) return
  win = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    show: false,
    title: 'The Nightstand',
    backgroundColor: '#0c1613',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  })

  win.loadURL(`http://127.0.0.1:${currentPort}/?desktop=1`)
  win.once('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    const allowed = `http://127.0.0.1:${currentPort}`
    if (!url.startsWith(allowed)) {
      event.preventDefault()
      if (/^https?:/i.test(url)) shell.openExternal(url)
    }
  })

  win.on('closed', () => {
    win = null
  })
}

async function start() {
  try {
    await startServer()
    buildMenu()
    createWindow()
  } catch (error) {
    console.error('[nightstand] failed to start', error)
    dialog.showErrorBox(
      'The Nightstand could not open',
      `${error?.message || error}\n\nTry reopening the app. The shelf file is untouched.`,
    )
    app.quit()
  }
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

app.whenReady().then(start)

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

let quitting = false
app.on('before-quit', (event) => {
  if (quitting || (!server && !db)) return
  event.preventDefault()
  quitting = true

  const finish = () => {
    if (server) {
      try {
        server.close()
      } catch {
        /* already closed */
      }
      server = null
    }
    if (db) {
      try {
        db.close()
      } catch {
        /* already closed */
      }
      db = null
    }
    app.quit()
  }

  // Give the mirror a moment to finish, but never trap the user in a quit.
  const flush = Promise.resolve(api?.locals?.backup?.flush?.()).catch(() => {})
  const timeout = new Promise((resolve) => setTimeout(resolve, 4000))
  Promise.race([flush, timeout]).then(finish)
})
