import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  protocol,
  screen,
  shell,
  type MenuItemConstructorOptions,
  type OpenDialogOptions,
  type OpenDialogReturnValue
} from 'electron'
import { createReadStream, readFileSync, writeFileSync } from 'node:fs'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { Readable } from 'node:stream'
import { CATALOG } from '../shared/catalog'
import { parseBibleFiles, parseJsonBible } from '../shared/importers'
import { parseSongFile, SONG_EXTENSIONS, toOpenLyrics } from '../shared/songs'
import {
  EMPTY_OUTPUT,
  type BibleInfo,
  type DisplayInfo,
  type FontInfo,
  type MediaCategory,
  type MediaCommand,
  type MediaFit,
  type MediaInfo,
  type MediaProgress,
  type OutputRole,
  type OutputState,
  type OutputStatus,
  type Playlist,
  type ServiceBundle,
  type Song,
  type SongInfo,
  type Theme,
  type TimerState,
  type WebSongResult
} from '../shared/types'
import {
  getPresentationSlidePath,
  importPresentationPaths,
  listPresentations,
  removePresentation,
  saveRenderedPresentation
} from './presentations'
import {
  ensureBundledBibles,
  FONT_FILTER_EXTENSIONS,
  getBible,
  getMediaRecord,
  getSong,
  getThumbPath,
  importFontFile,
  importMediaFile,
  listBibles,
  listFonts,
  listMedia,
  listSongs,
  loadPlaylists,
  MEDIA_EXTENSIONS,
  mimeOf,
  readFontFile,
  removeBible,
  removeFont,
  removeMedia,
  removeSong,
  saveBible,
  saveGeneratedMedia,
  savePlaylists,
  saveSong,
  setMediaBackground,
  setMediaCategory,
  setMediaFit,
  setMediaThumb
} from './storage'

const MAX_BIBLE_FILE = 150 * 1024 * 1024
const MAX_SONG_FILE = 10 * 1024 * 1024
const STREAM_HIGH_WATER_MARK = 256 * 1024
const USFM_EXT = new Set(['.usfm', '.sfm', '.ptx'])

/* ------------------------------------------- estabilidad GPU y configuración */

interface AppSettings {
  gpuSafeMode?: boolean
}

function appSettingsPath(): string {
  return join(app.getPath('userData'), 'app-settings.json')
}

function readAppSettingsSync(): AppSettings {
  try {
    const raw = readFileSync(appSettingsPath(), 'utf8')
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as AppSettings) : {}
  } catch {
    return {}
  }
}

function writeAppSettingsSync(next: AppSettings): void {
  try {
    writeFileSync(appSettingsPath(), JSON.stringify(next, null, 2), 'utf8')
  } catch {
    /* ignorar error de disco */
  }
}

// Mitigación preventiva en Windows contra reinicios/TDR de controladores gráficos
// al proyectar video en pantallas múltiples (desactiva DirectComposition video overlays).
if (process.platform === 'win32') {
  app.commandLine.appendSwitch('disable-features', 'DirectCompositionVideoOverlays,HardwareMediaKeyHandling')
  app.commandLine.appendSwitch('disable-direct-composition-video-overlays')
}

const initialSettings = readAppSettingsSync()
if (initialSettings.gpuSafeMode) {
  app.disableHardwareAcceleration()
}

process.on('uncaughtException', (err) => {
  console.error('[CdD Presenter] uncaughtException:', err)
})
process.on('unhandledRejection', (reason) => {
  console.error('[CdD Presenter] unhandledRejection:', reason)
})

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'cdd-media',
    privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true }
  }
])

let mainWindow: BrowserWindow | null = null
const outputWindows: Record<OutputRole, BrowserWindow | null> = { audience: null, stage: null }
const outputDisplays: Record<OutputRole, number | null> = { audience: null, stage: null }
let outputState: OutputState = EMPTY_OUTPUT

const preloadPath = join(__dirname, '../preload/index.js')
const appIconPath = join(app.getAppPath(), 'build', 'icon.png')

function loadRenderer(win: BrowserWindow, hash: string): void {
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#${hash}`)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
  }
}

function lockNavigation(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e) => e.preventDefault())
}

function broadcast(channel: string, payload?: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send(channel, payload)
  }
}

/* ----------------------------------------------------- protocolo cdd-media */

function registerMediaProtocol(): void {
  protocol.handle('cdd-media', async (request) => {
    try {
      const url = new URL(request.url)
      const kind = url.hostname // 'file' | 'thumb'
      const id = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
      if (!id) return new Response('No encontrado', { status: 404 })

      let filePath: string | null = null
      let contentType = 'application/octet-stream'

      if (kind === 'thumb') {
        filePath = getThumbPath(id)
        contentType = 'image/jpeg'
      } else if (kind === 'pres') {
        const parts = id.split('/')
        if (parts.length === 2) {
          filePath = getPresentationSlidePath(parts[0], parts[1])
          if (filePath) contentType = mimeOf(filePath)
        }
      } else if (kind === 'file') {
        const rec = await getMediaRecord(id)
        if (rec) {
          filePath = rec.path
          contentType = mimeOf(rec.path)
        }
      }

      if (!filePath) return new Response('No encontrado', { status: 404 })
      const st = await stat(filePath)
      const total = st.size
      const range = request.headers.get('range')

      if (range) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
        if (!m) return new Response('Rango inválido', { status: 416 })
        const start = m[1] ? parseInt(m[1], 10) : Math.max(0, total - parseInt(m[2] || '0', 10))
        const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1
        if (start >= total || start > end) {
          return new Response('Rango fuera de límites', {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` }
          })
        }
        const chunk = end - start + 1
        // Respetar el rango completo hasta end (no truncar bytes=0-), usando highWaterMark acotado y cleanup en abort
        const stream = createReadStream(filePath, { start, end, highWaterMark: STREAM_HIGH_WATER_MARK })
        stream.on('error', () => stream.destroy())
        request.signal?.addEventListener('abort', () => stream.destroy(), { once: true })
        return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(chunk),
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes'
          }
        })
      }

      const stream = createReadStream(filePath, { highWaterMark: STREAM_HIGH_WATER_MARK })
      stream.on('error', () => stream.destroy())
      request.signal?.addEventListener('abort', () => stream.destroy(), { once: true })
      return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(total),
          'Accept-Ranges': 'bytes'
        }
      })
    } catch {
      return new Response('No encontrado', { status: 404 })
    }
  })
}

/* ------------------------------------------------------------------- ventanas */

function setupMacMenu(): void {
  if (process.platform !== 'darwin') return
  const template: MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: 'about', label: 'Acerca de CdD Presenter' },
        { type: 'separator' },
        { role: 'hide', label: 'Ocultar CdD Presenter' },
        { role: 'hideOthers', label: 'Ocultar otros' },
        { role: 'unhide', label: 'Mostrar todo' },
        { type: 'separator' },
        { role: 'quit', label: 'Salir de CdD Presenter' }
      ]
    },
    {
      label: 'Edición',
      submenu: [
        { role: 'undo', label: 'Deshacer' },
        { role: 'redo', label: 'Rehacer' },
        { type: 'separator' },
        { role: 'cut', label: 'Cortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Pegar' },
        { role: 'selectAll', label: 'Seleccionar todo' }
      ]
    },
    {
      label: 'Ventana',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        { role: 'zoom', label: 'Zoom' },
        { role: 'close', label: 'Cerrar ventana' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 680,
    show: false,
    title: 'CdD Presenter',
    icon: appIconPath,
    backgroundColor: '#1b1c1e',
    autoHideMenuBar: process.platform !== 'darwin',
    webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
    closeOutput('audience')
    closeOutput('stage')
    app.quit()
  })
  lockNavigation(mainWindow)
  loadRenderer(mainWindow, 'control')
}

function getStatus(): OutputStatus {
  return {
    audience: {
      open: !!outputWindows.audience && !outputWindows.audience.isDestroyed(),
      displayId: outputDisplays.audience
    },
    stage: {
      open: !!outputWindows.stage && !outputWindows.stage.isDestroyed(),
      displayId: outputDisplays.stage
    }
  }
}

function closeOutput(role: OutputRole): void {
  const win = outputWindows[role]
  outputWindows[role] = null
  outputDisplays[role] = null
  if (win && !win.isDestroyed()) win.destroy()
}

function openOutput(role: OutputRole, displayId: number): void {
  closeOutput(role)
  const title = role === 'audience' ? 'CdD Presenter — Público' : 'CdD Presenter — Escenario'
  const common = {
    show: false,
    title,
    icon: appIconPath,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false, sandbox: true }
  }
  let win: BrowserWindow
  if (displayId === -1) {
    win = new BrowserWindow({ ...common, width: 960, height: 540, useContentSize: true })
  } else {
    const display = screen.getAllDisplays().find((d) => d.id === displayId)
    if (!display) throw new Error('La pantalla seleccionada ya no está disponible.')
    const { x, y, width, height } = display.bounds
    if (process.platform === 'darwin') {
      // En macOS usamos simpleFullscreen + nivel screen-saver para proyectar al instante
      // en el 2° monitor sin crear un Space nuevo ni tapar la pantalla de control.
      win = new BrowserWindow({
        ...common,
        x,
        y,
        width,
        height,
        frame: false,
        hasShadow: false,
        enableLargerThanScreen: true,
        simpleFullscreen: true
      })
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      win.once('ready-to-show', () => {
        win.setBounds(display.bounds)
        win.setAlwaysOnTop(true, 'screen-saver')
        win.setSimpleFullScreen(true)
      })
    } else {
      win = new BrowserWindow({ ...common, x, y, width, height, frame: false, skipTaskbar: true })
      win.once('ready-to-show', () => {
        win.setBounds(display.bounds)
        win.setFullScreen(true)
      })
    }
  }
  outputWindows[role] = win
  outputDisplays[role] = displayId
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => {
    if (outputWindows[role] === win) {
      outputWindows[role] = null
      outputDisplays[role] = null
      broadcast('output:status', getStatus())
    }
  })
  lockNavigation(win)
  loadRenderer(win, role === 'audience' ? 'output' : 'stage')
  broadcast('output:status', getStatus())
}

function isOutputRole(v: unknown): v is OutputRole {
  return v === 'audience' || v === 'stage'
}

function isOutputState(v: unknown): v is OutputState {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return typeof o.black === 'boolean' && Array.isArray(o.timers) && typeof o.stage === 'object'
}

/* ------------------------------------------------------------------------ IPC */

function listDisplays(): DisplayInfo[] {
  const primary = screen.getPrimaryDisplay().id
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: `Pantalla ${i + 1}`,
    width: d.bounds.width,
    height: d.bounds.height,
    isPrimary: d.id === primary
  }))
}

function decodeTextBuffer(buf: Buffer): string {
  // Si tiene BOM UTF-8 o es UTF-8 válido, úsalo; si falla (ej. ISO-8859-1 / Windows-1252), decodifica como Latin-1.
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('windows-1252').decode(buf)
  }
}

async function readTextFile(path: string, limit: number): Promise<{ name: string; content: string }> {
  const info = await stat(path)
  if (info.size > limit) throw new Error(`${basename(path)}: el archivo es demasiado grande.`)
  const buf = await readFile(path)
  return { name: basename(path), content: decodeTextBuffer(buf) }
}

function openDialog(options: OpenDialogOptions): Promise<OpenDialogReturnValue> {
  return mainWindow ? dialog.showOpenDialog(mainWindow, options) : dialog.showOpenDialog(options)
}

function registerIpc(): void {
  /* Biblias */
  ipcMain.handle('bibles:list', () => listBibles())
  ipcMain.handle('bibles:get', (_e, id: string) => getBible(String(id)))
  ipcMain.handle('bibles:remove', (_e, id: string) => removeBible(String(id)))
  ipcMain.handle('bibles:catalog', () => CATALOG)

  ipcMain.handle('bibles:import', async () => {
    const res = await openDialog({
      title: 'Importar Biblias',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Biblias (Quelea/OpenSong, Zefania, OSIS, USFM, JSON, CSV/TXT)',
          extensions: ['xml', 'xmm', 'json', 'csv', 'tsv', 'txt', 'usfm', 'sfm', 'ptx', 'osis']
        },
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    })
    const imported: BibleInfo[] = []
    const errors: string[] = []
    if (res.canceled) return { imported, errors }
    const allUsfm = res.filePaths.length > 1 && res.filePaths.every((p) => USFM_EXT.has(extname(p).toLowerCase()))
    const groups = allUsfm ? [res.filePaths] : res.filePaths.map((p) => [p])
    for (const group of groups) {
      try {
        const files = await Promise.all(group.map((p) => readTextFile(p, MAX_BIBLE_FILE)))
        const parsed = parseBibleFiles(files)
        imported.push(await saveBible(parsed))
      } catch (err) {
        errors.push(`${basename(group[0])}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    return { imported, errors }
  })

  ipcMain.handle('bibles:download', async (_e, catalogId: string) => {
    const entry = CATALOG.find((c) => c.id === catalogId)
    if (!entry) throw new Error('Biblia no encontrada en el catálogo.')
    let response: Response
    try {
      response = await fetch(entry.url, { signal: AbortSignal.timeout(180_000) })
    } catch {
      throw new Error('No se pudo conectar. Revisa tu conexión a internet.')
    }
    if (!response.ok) throw new Error(`El servidor respondió con error ${response.status}.`)
    const parsed = parseJsonBible(await response.text(), entry.name)
    return saveBible(
      { ...parsed, name: entry.name, abbreviation: entry.abbreviation, language: entry.language },
      entry.id
    )
  })

  /* Tipografías */
  ipcMain.handle('fonts:list', () => listFonts())
  ipcMain.handle('fonts:read', (_e, id: string) => readFontFile(String(id)))
  ipcMain.handle('fonts:remove', async (_e, id: string) => {
    await removeFont(String(id))
    broadcast('fonts:changed')
  })
  ipcMain.handle('fonts:import', async () => {
    const res = await openDialog({
      title: 'Importar tipografías',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Tipografías', extensions: FONT_FILTER_EXTENSIONS }]
    })
    const imported: FontInfo[] = []
    const errors: string[] = []
    if (res.canceled) return { imported, errors }
    for (const p of res.filePaths) {
      try {
        imported.push(await importFontFile(p))
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err))
      }
    }
    if (imported.length > 0) broadcast('fonts:changed')
    return { imported, errors }
  })

  /* Canciones */
  ipcMain.handle('songs:list', () => listSongs())
  ipcMain.handle('songs:get', (_e, id: string) => getSong(String(id)))
  ipcMain.handle('songs:save', (_e, song: Song) => saveSong(song))
  ipcMain.handle('songs:remove', (_e, id: string) => removeSong(String(id)))

  ipcMain.handle('songs:import', async () => {
    const res = await openDialog({
      title: 'Importar canciones',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Canciones (TXT, OpenLyrics, ProPresenter 6, ChordPro)', extensions: SONG_EXTENSIONS },
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    })
    const imported: SongInfo[] = []
    const errors: string[] = []
    if (res.canceled) return { imported, errors }
    for (const p of res.filePaths) {
      try {
        const file = await readTextFile(p, MAX_SONG_FILE)
        const draft = parseSongFile(file.name, file.content)
        const saved = await saveSong({ ...draft, id: '', createdAt: 0, updatedAt: 0 })
        imported.push({ id: saved.id, title: saved.title, author: saved.author, updatedAt: saved.updatedAt })
      } catch (err) {
        errors.push(`${basename(p)}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    return { imported, errors }
  })

  ipcMain.handle('songs:export', async (_e, id: string) => {
    const song = await getSong(String(id))
    const defaultName = `${song.title.replace(/[<>:"/\\|?*]/g, '_').trim() || 'cancion'}.xml`
    const opts = {
      title: 'Exportar canción (OpenLyrics)',
      defaultPath: defaultName,
      filters: [{ name: 'OpenLyrics XML', extensions: ['xml'] }]
    }
    const res = mainWindow ? await dialog.showSaveDialog(mainWindow, opts) : await dialog.showSaveDialog(opts)
    if (res.canceled || !res.filePath) return false
    await writeFile(res.filePath, toOpenLyrics(song), 'utf8')
    return true
  })

  ipcMain.handle('songs:searchWeb', async (_e, query: string): Promise<WebSongResult[]> => {
    const q = String(query ?? '').trim()
    if (q.length < 2) return []
    let response: Response
    try {
      const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`
      response = await fetch(url, {
        headers: { 'User-Agent': 'CdD-Presenter/0.8.0 (https://github.com)' },
        signal: AbortSignal.timeout(15_000)
      })
    } catch {
      throw new Error('No se pudo conectar al buscador de letras. Revisa tu conexión a internet.')
    }
    if (!response.ok) throw new Error(`El buscador respondió con error ${response.status}.`)
    const raw = (await response.json()) as Array<{
      id?: number
      trackName?: string
      artistName?: string
      albumName?: string
      plainLyrics?: string
      syncedLyrics?: string
    }>
    const seen = new Set<string>()
    const out: WebSongResult[] = []
    for (const item of raw) {
      const lyrics = (item.plainLyrics || item.syncedLyrics?.replace(/^\[\d+:\d+(?:\.\d+)?\]\s*/gm, '') || '').trim()
      if (!lyrics) continue
      const title = (item.trackName || 'Sin título').trim()
      const artist = (item.artistName || '').trim()
      const dedupeKey = `${title.toLowerCase()}|${artist.toLowerCase()}|${lyrics.slice(0, 60).toLowerCase()}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      out.push({
        id: Number(item.id) || out.length + 1,
        title,
        artist,
        album: (item.albumName || '').trim(),
        lyrics
      })
      if (out.length >= 25) break
    }
    return out
  })

  ipcMain.handle('shell:openExternal', async (_e, url: string) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) {
      await shell.openExternal(url)
    }
  })
  ipcMain.handle('shell:openDataFolder', async () => {
    await shell.openPath(app.getPath('userData'))
  })
  ipcMain.handle('shell:getGpuSafeMode', () => Boolean(readAppSettingsSync().gpuSafeMode))
  ipcMain.handle('shell:setGpuSafeMode', (_e, enabled: boolean) => {
    const cur = readAppSettingsSync()
    writeAppSettingsSync({ ...cur, gpuSafeMode: Boolean(enabled) })
    return Boolean(enabled)
  })

  /* Medios */
  ipcMain.handle('media:list', () => listMedia())
  ipcMain.handle('media:remove', (_e, id: string) => removeMedia(String(id)))
  ipcMain.handle('media:setThumb', (_e, id: string, dataUrl: string) => setMediaThumb(String(id), String(dataUrl)))
  ipcMain.handle('media:setCategory', (_e, id: string, category: MediaCategory) => {
    const valid: MediaCategory = category === 'bg-songs' || category === 'bg-bible' ? category : 'general'
    return setMediaCategory(String(id), valid)
  })
  ipcMain.handle('media:setBackground', (_e, id: string, isBackground: boolean) =>
    setMediaBackground(String(id), Boolean(isBackground))
  )
  ipcMain.handle('media:setFit', (_e, id: string, fit: MediaFit) => {
    const valid: MediaFit =
      fit === 'scale-down' || fit === 'contain' || fit === 'cover' || fit === 'fill' ? fit : 'scale-down'
    return setMediaFit(String(id), valid)
  })
  ipcMain.handle(
    'media:saveGenerated',
    (
      _e,
      name: string,
      ext: 'png' | 'webm',
      bytes: Uint8Array,
      category: MediaCategory,
      thumbDataUrl?: string
    ) => {
      const validCat: MediaCategory = category === 'bg-bible' || category === 'bg-songs' ? category : 'bg-songs'
      return saveGeneratedMedia(String(name), ext, bytes, validCat, thumbDataUrl)
    }
  )

  ipcMain.handle('media:import', async (_e, categoryOrBg?: MediaCategory | boolean) => {
    const title =
      categoryOrBg === 'bg-bible'
        ? 'Importar fondos para Biblias (videos o imágenes)'
        : categoryOrBg === 'bg-songs' || categoryOrBg === true
          ? 'Importar fondos (videos o imágenes)'
          : 'Importar videos, imágenes y audio'
    const res = await openDialog({
      title,
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Medios (Videos, Imágenes, Audio)', extensions: MEDIA_EXTENSIONS },
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    })
    const imported: MediaInfo[] = []
    const errors: string[] = []
    if (res.canceled) return { imported, errors }
    for (const p of res.filePaths) {
      try {
        imported.push(await importMediaFile(p, categoryOrBg ?? 'general'))
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err))
      }
    }
    return { imported, errors }
  })

  /* Presentaciones (PowerPoint, Keynote, PDF, imágenes) */
  ipcMain.handle('presentations:list', () => listPresentations())
  ipcMain.handle('presentations:remove', (_e, id: string) => removePresentation(String(id)))
  ipcMain.handle(
    'presentations:saveRendered',
    (_e, title: string, sourceType: 'pptx' | 'key' | 'pdf' | 'images', dataUrls: string[]) =>
      saveRenderedPresentation(String(title), sourceType, dataUrls)
  )
  ipcMain.handle('presentations:pickAndConvert', async () => {
    const res = await openDialog({
      title: 'Importar presentación (PowerPoint, Keynote, PDF o imágenes)',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Presentaciones (PowerPoint, Keynote, PDF, Imágenes)',
          extensions: ['pptx', 'ppt', 'key', 'pdf', 'odp', 'png', 'jpg', 'jpeg', 'webp']
        },
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return importPresentationPaths(res.filePaths)
  })

  /* Playlists y Paquete completo de Servicio */
  ipcMain.handle('playlists:load', () => loadPlaylists())
  ipcMain.handle('playlists:save', (_e, list: Playlist[]) => {
    if (!Array.isArray(list)) throw new Error('Lista de playlists no válida.')
    return savePlaylists(list)
  })
  ipcMain.handle(
    'playlists:export',
    async (_e, playlist: Playlist, extra?: { timers?: TimerState[]; theme?: Theme }) => {
      const safeName = `${(playlist.name || 'servicio').replace(/[<>:"/\\|?*]/g, '_').trim()}.cddservicio.json`
      const opts = {
        title: 'Guardar servicio completo en la PC',
        defaultPath: safeName,
        filters: [{ name: 'Servicio CdD Presenter (*.json)', extensions: ['json'] }]
      }
      const res = mainWindow ? await dialog.showSaveDialog(mainWindow, opts) : await dialog.showSaveDialog(opts)
      if (res.canceled || !res.filePath) return false
      // Empaqueta las canciones completas referenciadas en el servicio
      const songIds = [...new Set(playlist.items.filter((i) => i.type === 'song').map((i) => i.songId))]
      const bundledSongs: Song[] = []
      for (const sid of songIds) {
        try {
          bundledSongs.push(await getSong(sid))
        } catch {
          /* canción ya eliminada */
        }
      }
      const bundle: ServiceBundle = {
        format: 'cdd-service-v2',
        exportedAt: Date.now(),
        playlist,
        songs: bundledSongs,
        timers: extra?.timers,
        theme: extra?.theme
      }
      await writeFile(res.filePath, JSON.stringify(bundle, null, 2), 'utf8')
      return true
    }
  )
  ipcMain.handle('playlists:import', async () => {
    const res = await openDialog({
      title: 'Cargar servicio guardado desde la PC',
      properties: ['openFile'],
      filters: [{ name: 'Servicio CdD Presenter (*.json)', extensions: ['json'] }]
    })
    if (res.canceled || res.filePaths.length === 0) return null
    const raw = await readFile(res.filePaths[0], 'utf8')
    const data = JSON.parse(raw) as Partial<ServiceBundle> & { playlist?: Playlist }
    const pl = data.playlist ?? (data as unknown as Playlist)
    if (!pl || typeof pl.name !== 'string' || !Array.isArray(pl.items)) {
      throw new Error('El archivo no es un servicio válido de CdD Presenter.')
    }
    // Restaura canciones incluidas en el paquete que no existan aún en esta PC
    let restoredSongs = 0
    const existingSongs = await listSongs()
    const existingIds = new Set(existingSongs.map((s) => s.id))
    const idMap = new Map<string, string>()
    if (Array.isArray(data.songs)) {
      for (const s of data.songs) {
        if (!s || typeof s.title !== 'string') continue
        if (s.id && existingIds.has(s.id)) {
          idMap.set(s.id, s.id)
          continue
        }
        const saved = await saveSong({ ...s, id: '' })
        if (s.id) idMap.set(s.id, saved.id)
        restoredSongs++
      }
    }
    const items = pl.items.map((it) =>
      it.type === 'song' && idMap.has(it.songId) ? { ...it, songId: idMap.get(it.songId)! } : it
    )
    return {
      playlist: { ...pl, id: `pl-${Date.now()}`, items },
      timers: Array.isArray(data.timers) ? data.timers : undefined,
      theme: data.theme,
      restoredSongs
    }
  })

  /* Pantallas y salida */
  ipcMain.handle('displays:list', () => listDisplays())

  ipcMain.handle('output:open', (_e, role: unknown, displayId: unknown) => {
    if (!isOutputRole(role) || typeof displayId !== 'number') throw new Error('Parámetros de pantalla no válidos.')
    openOutput(role, displayId)
  })
  ipcMain.handle('output:close', (_e, role: unknown) => {
    if (!isOutputRole(role)) throw new Error('Rol de salida no válido.')
    closeOutput(role)
    broadcast('output:status', getStatus())
  })
  ipcMain.handle('output:send', (_e, state: unknown) => {
    if (!isOutputState(state)) throw new Error('Estado de salida no válido.')
    outputState = state
    for (const role of ['audience', 'stage'] as const) {
      const w = outputWindows[role]
      if (w && !w.isDestroyed()) w.webContents.send('output:state', state)
    }
  })
  ipcMain.handle('output:getState', () => outputState)
  ipcMain.handle('output:getStatus', () => getStatus())
  ipcMain.handle('output:command', (_e, cmd: MediaCommand) => {
    const w = outputWindows.audience
    if (w && !w.isDestroyed()) w.webContents.send('output:command', cmd)
  })
  ipcMain.handle('output:reportProgress', (_e, progress: MediaProgress) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('output:progress', progress)
  })
}

/* ------------------------------------------------------------------- arranque */

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.on('child-process-gone', (_e, details) => {
    if (details.type === 'GPU' && details.reason !== 'clean-exit') {
      console.error('[CdD Presenter] Proceso GPU caído:', details.reason, details.exitCode)
      const cur = readAppSettingsSync()
      if (!cur.gpuSafeMode) {
        writeAppSettingsSync({ ...cur, gpuSafeMode: true })
      }
    }
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId('org.cdd.presenter')
    setupMacMenu()
    await ensureBundledBibles().catch(() => undefined)
    registerMediaProtocol()
    registerIpc()
    createMainWindow()

    screen.on('display-removed', (_e, display) => {
      let changed = false
      for (const role of ['audience', 'stage'] as const) {
        if (outputDisplays[role] === display.id) {
          closeOutput(role)
          changed = true
        }
      }
      if (changed) broadcast('output:status', getStatus())
    })
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
