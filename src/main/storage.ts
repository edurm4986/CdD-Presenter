import { app } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { copyFile, mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import type {
  Bible,
  BibleInfo,
  FontInfo,
  MediaCategory,
  MediaFit,
  MediaInfo,
  MediaKind,
  ParsedBible,
  Playlist,
  Song,
  SongInfo
} from '../shared/types'

/* ------------------------------------------------------------------ utilidades */

const biblesDir = (): string => join(app.getPath('userData'), 'bibles')
const fontsDir = (): string => join(app.getPath('userData'), 'fonts')
const songsDir = (): string => join(app.getPath('userData'), 'songs')
const mediaDir = (): string => join(app.getPath('userData'), 'media')
const thumbsDir = (): string => join(app.getPath('userData'), 'media', 'thumbs')
const playlistsFile = (): string => join(app.getPath('userData'), 'playlists.json')

async function atomicWrite(file: string, data: string | Buffer): Promise<void> {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, data)
  await rename(tmp, file)
}

async function exists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

/** Serializa operaciones de escritura para evitar condiciones de carrera en los índices. */
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn)
  queue = run.catch(() => undefined)
  return run
}

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,80}$/

function slug(s: string, fallback = 'item'): string {
  const base = s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return base || fallback
}

/* ---------------------------------------------------------------------- Biblias */

function countVerses(b: ParsedBible): number {
  return b.books.reduce((s, bk) => s + bk.chapters.reduce((t, c) => t + c.filter(Boolean).length, 0), 0)
}

function toBibleInfo(b: Bible): BibleInfo {
  return {
    id: b.id,
    name: b.name,
    abbreviation: b.abbreviation,
    language: b.language,
    verseCount: countVerses(b)
  }
}

async function readBibleIndex(): Promise<BibleInfo[]> {
  try {
    const raw = await readFile(join(biblesDir(), 'index.json'), 'utf8')
    const data = JSON.parse(raw)
    return Array.isArray(data) ? (data as BibleInfo[]) : []
  } catch {
    return []
  }
}

async function writeBibleIndex(list: BibleInfo[]): Promise<void> {
  await atomicWrite(join(biblesDir(), 'index.json'), JSON.stringify(list))
}

export async function listBibles(): Promise<BibleInfo[]> {
  const list = await readBibleIndex()
  const alive: BibleInfo[] = []
  for (const info of list) {
    if (ID_RE.test(info.id) && (await exists(join(biblesDir(), `${info.id}.json`)))) alive.push(info)
  }
  return alive.sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

export async function getBible(id: string): Promise<Bible> {
  if (!ID_RE.test(id)) throw new Error('Identificador de Biblia no válido.')
  const raw = await readFile(join(biblesDir(), `${id}.json`), 'utf8')
  return JSON.parse(raw) as Bible
}

export function saveBible(parsed: ParsedBible, forcedId?: string): Promise<BibleInfo> {
  return serial(async () => {
    await mkdir(biblesDir(), { recursive: true })
    const index = await readBibleIndex()
    let id = forcedId
    if (!id) {
      const base = slug(parsed.abbreviation || parsed.name, 'biblia')
      id = base
      let i = 2
      while (index.some((x) => x.id === id) || (await exists(join(biblesDir(), `${id}.json`)))) id = `${base}-${i++}`
    }
    if (!ID_RE.test(id)) throw new Error('Identificador de Biblia no válido.')
    const bible: Bible = { id, ...parsed }
    await atomicWrite(join(biblesDir(), `${id}.json`), JSON.stringify(bible))
    const info = toBibleInfo(bible)
    await writeBibleIndex([...index.filter((x) => x.id !== id), info])
    return info
  })
}

export function removeBible(id: string): Promise<void> {
  return serial(async () => {
    if (!ID_RE.test(id)) throw new Error('Identificador de Biblia no válido.')
    await rm(join(biblesDir(), `${id}.json`), { force: true })
    const index = await readIndexOrEmpty()
    await writeBibleIndex(index.filter((x) => x.id !== id))
  })
}

async function readIndexOrEmpty(): Promise<BibleInfo[]> {
  return readBibleIndex()
}

/**
 * En la primera ejecución (cuando no hay Biblias instaladas), instala automáticamente las Biblias
 * de dominio público incluidas en el instalador (Reina-Valera 1909) para usar de inmediato.
 */
export async function ensureBundledBibles(): Promise<void> {
  const existing = await listBibles()
  if (existing.length > 0) return
  const bundledDir = join(app.getAppPath(), 'build', 'bundled-bibles')
  try {
    const files = (await readdir(bundledDir)).filter((f) => f.endsWith('.json'))
    for (const file of files) {
      const raw = await readFile(join(bundledDir, file), 'utf8')
      const bible = JSON.parse(raw) as Bible
      if (bible && bible.id && Array.isArray(bible.books) && bible.books.length > 0) {
        await saveBible(
          { name: bible.name, abbreviation: bible.abbreviation, language: bible.language, books: bible.books },
          bible.id
        )
      }
    }
  } catch {
    /* sin Biblias empaquetadas */
  }
}

/* ------------------------------------------------------------------ Tipografías */

const FONT_EXT = new Set(['.ttf', '.otf', '.woff', '.woff2'])

export const FONT_FILTER_EXTENSIONS = ['ttf', 'otf', 'woff', 'woff2']

function familyOf(file: string): string {
  return basename(file, extname(file)).replace(/["'\\]/g, '').trim() || 'Fuente'
}

export async function listFonts(): Promise<FontInfo[]> {
  try {
    const names = await readdir(fontsDir())
    return names
      .filter((n) => FONT_EXT.has(extname(n).toLowerCase()))
      .sort((a, b) => a.localeCompare(b))
      .map((n) => ({ id: n, family: familyOf(n) }))
  } catch {
    return []
  }
}

async function isValidFontFile(path: string): Promise<boolean> {
  const fh = await open(path, 'r')
  try {
    const buf = Buffer.alloc(4)
    const { bytesRead } = await fh.read(buf, 0, 4, 0)
    if (bytesRead < 4) return false
    const tag = buf.toString('latin1')
    return (
      tag === 'OTTO' ||
      tag === 'wOFF' ||
      tag === 'wOF2' ||
      tag === 'true' ||
      buf.equals(Buffer.from([0x00, 0x01, 0x00, 0x00]))
    )
  } finally {
    await fh.close()
  }
}

export function importFontFile(source: string): Promise<FontInfo> {
  return serial(async () => {
    const ext = extname(source).toLowerCase()
    if (!FONT_EXT.has(ext)) throw new Error(`${basename(source)}: formato no soportado.`)
    if (!(await isValidFontFile(source))) throw new Error(`${basename(source)}: no es un archivo de tipografía válido.`)
    await mkdir(fontsDir(), { recursive: true })
    const clean = basename(source, ext).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'Fuente'
    let name = `${clean}${ext}`
    let i = 2
    while (await exists(join(fontsDir(), name))) name = `${clean} (${i++})${ext}`
    await copyFile(source, join(fontsDir(), name))
    return { id: name, family: familyOf(name) }
  })
}

function safeFontPath(id: string): string {
  if (id !== basename(id) || !FONT_EXT.has(extname(id).toLowerCase())) throw new Error('Tipografía no válida.')
  return join(fontsDir(), id)
}

export async function readFontFile(id: string): Promise<Uint8Array> {
  const buf = await readFile(safeFontPath(id))
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
}

export function removeFont(id: string): Promise<void> {
  return serial(async () => {
    await rm(safeFontPath(id), { force: true })
  })
}

/* ------------------------------------------------------------------- Canciones */

async function readSongIndex(): Promise<SongInfo[]> {
  try {
    const raw = await readFile(join(songsDir(), 'index.json'), 'utf8')
    const data = JSON.parse(raw)
    return Array.isArray(data) ? (data as SongInfo[]) : []
  } catch {
    return []
  }
}

async function writeSongIndex(list: SongInfo[]): Promise<void> {
  await atomicWrite(join(songsDir(), 'index.json'), JSON.stringify(list))
}

export async function listSongs(): Promise<SongInfo[]> {
  const list = await readSongIndex()
  const alive: SongInfo[] = []
  for (const info of list) {
    if (ID_RE.test(info.id) && (await exists(join(songsDir(), `${info.id}.json`)))) alive.push(info)
  }
  return alive.sort((a, b) => a.title.localeCompare(b.title, 'es'))
}

export async function getSong(id: string): Promise<Song> {
  if (!ID_RE.test(id)) throw new Error('Identificador de canción no válido.')
  const raw = await readFile(join(songsDir(), `${id}.json`), 'utf8')
  return JSON.parse(raw) as Song
}

export function saveSong(input: Song): Promise<Song> {
  return serial(async () => {
    await mkdir(songsDir(), { recursive: true })
    const index = await readSongIndex()
    const now = Date.now()
    let id = input.id.trim()
    if (!id) {
      const base = slug(input.title, 'cancion')
      id = base
      let i = 2
      while (index.some((x) => x.id === id) || (await exists(join(songsDir(), `${id}.json`)))) id = `${base}-${i++}`
    }
    if (!ID_RE.test(id)) throw new Error('Identificador de canción no válido.')
    const song: Song = {
      ...input,
      id,
      title: input.title.trim() || 'Sin título',
      createdAt: input.createdAt || now,
      updatedAt: now
    }
    await atomicWrite(join(songsDir(), `${id}.json`), JSON.stringify(song))
    const info: SongInfo = { id: song.id, title: song.title, author: song.author, updatedAt: song.updatedAt }
    await writeSongIndex([...index.filter((x) => x.id !== id), info])
    return song
  })
}

export function removeSong(id: string): Promise<void> {
  return serial(async () => {
    if (!ID_RE.test(id)) throw new Error('Identificador de canción no válido.')
    await rm(join(songsDir(), `${id}.json`), { force: true })
    const index = await readSongIndex()
    await writeSongIndex(index.filter((x) => x.id !== id))
  })
}

/* ---------------------------------------------------------------------- Medios */

export interface MediaRecord {
  id: string
  name: string
  kind: MediaKind
  path: string
  size: number
  addedAt: number
  category?: MediaCategory
  isBackground?: boolean
  fit?: MediaFit
}

function resolveMediaCategory(r: Pick<MediaRecord, 'kind' | 'category' | 'isBackground'>): MediaCategory {
  if (r.kind === 'audio') return 'general'
  if (r.category === 'bg-songs' || r.category === 'bg-bible' || r.category === 'general') return r.category
  return r.isBackground ? 'bg-songs' : 'general'
}

function normalizeImportCategory(arg?: MediaCategory | boolean): MediaCategory {
  if (arg === 'bg-bible' || arg === 'bg-songs' || arg === 'general') return arg
  return arg ? 'bg-songs' : 'general'
}

const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.m4v', '.mkv', '.ogv'])
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif'])
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac'])

export const MEDIA_EXTENSIONS = [
  'mp4',
  'webm',
  'mov',
  'm4v',
  'mkv',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'mp3',
  'wav',
  'ogg',
  'm4a',
  'aac',
  'flac'
]

export function mediaKindOf(filePath: string): MediaKind | null {
  const ext = extname(filePath).toLowerCase()
  if (VIDEO_EXT.has(ext)) return 'video'
  if (IMAGE_EXT.has(ext)) return 'image'
  if (AUDIO_EXT.has(ext)) return 'audio'
  return null
}

export function mimeOf(filePath: string): string {
  const ext = extname(filePath).toLowerCase()
  const map: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.mkv': 'video/x-matroska',
    '.ogv': 'video/ogg',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.avif': 'image/avif',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.flac': 'audio/flac'
  }
  return map[ext] ?? 'application/octet-stream'
}

async function readMediaIndex(): Promise<MediaRecord[]> {
  try {
    const raw = await readFile(join(mediaDir(), 'index.json'), 'utf8')
    const data = JSON.parse(raw)
    return Array.isArray(data) ? (data as MediaRecord[]) : []
  } catch {
    return []
  }
}

async function writeMediaIndex(list: MediaRecord[]): Promise<void> {
  await mkdir(mediaDir(), { recursive: true })
  await atomicWrite(join(mediaDir(), 'index.json'), JSON.stringify(list))
}

export async function listMedia(): Promise<MediaInfo[]> {
  const records = await readMediaIndex()
  const out: MediaInfo[] = []
  for (const r of records) {
    const ok = await exists(r.path)
    const hasThumb = await exists(join(thumbsDir(), `${r.id}.jpg`))
    const category = resolveMediaCategory(r)
    out.push({
      id: r.id,
      name: r.name,
      kind: r.kind,
      size: r.size,
      addedAt: r.addedAt,
      missing: !ok,
      hasThumb,
      category,
      isBackground: category !== 'general',
      fit: r.fit
    })
  }
  return out.sort((a, b) => b.addedAt - a.addedAt)
}

export async function getMediaRecord(id: string): Promise<MediaRecord | null> {
  if (!ID_RE.test(id)) return null
  const records = await readMediaIndex()
  return records.find((r) => r.id === id) ?? null
}

export function getThumbPath(id: string): string | null {
  if (!ID_RE.test(id)) return null
  return join(thumbsDir(), `${id}.jpg`)
}

export function importMediaFile(source: string, categoryOrBg: MediaCategory | boolean = 'general'): Promise<MediaInfo> {
  return serial(async () => {
    const kind = mediaKindOf(source)
    if (!kind) throw new Error(`${basename(source)}: formato de medio no soportado.`)
    const st = await stat(source)
    const records = await readMediaIndex()
    const targetCategory: MediaCategory = kind === 'audio' ? 'general' : normalizeImportCategory(categoryOrBg)
    const isBg = targetCategory !== 'general'
    // Evita duplicar exactamente el mismo archivo
    const existing = records.find((r) => r.path.toLowerCase() === source.toLowerCase())
    if (existing) {
      const curCat = resolveMediaCategory(existing)
      if (targetCategory !== 'general' && curCat !== targetCategory) {
        existing.category = targetCategory
        existing.isBackground = true
        await writeMediaIndex(records)
      }
      const finalCat = resolveMediaCategory(existing)
      const hasThumb = await exists(join(thumbsDir(), `${existing.id}.jpg`))
      return {
        id: existing.id,
        name: existing.name,
        kind: existing.kind,
        size: st.size,
        addedAt: existing.addedAt,
        missing: false,
        hasThumb,
        category: finalCat,
        isBackground: finalCat !== 'general'
      }
    }
    const hash = createHash('sha1').update(randomUUID()).digest('hex').slice(0, 12)
    const id = `m-${hash}`
    const rec: MediaRecord = {
      id,
      name: basename(source, extname(source)),
      kind,
      path: source,
      size: st.size,
      addedAt: Date.now(),
      category: targetCategory,
      isBackground: isBg
    }
    await writeMediaIndex([...records, rec])
    return {
      id: rec.id,
      name: rec.name,
      kind: rec.kind,
      size: rec.size,
      addedAt: rec.addedAt,
      missing: false,
      hasThumb: false,
      category: targetCategory,
      isBackground: isBg
    }
  })
}

export function setMediaCategory(id: string, category: MediaCategory): Promise<void> {
  return serial(async () => {
    if (!ID_RE.test(id)) throw new Error('Identificador de medio no válido.')
    const records = await readMediaIndex()
    const next = records.map((r) =>
      r.id === id && r.kind !== 'audio'
        ? { ...r, category, isBackground: category !== 'general' }
        : r
    )
    await writeMediaIndex(next)
  })
}

export function setMediaFit(id: string, fit: MediaFit): Promise<void> {
  return serial(async () => {
    if (!ID_RE.test(id)) throw new Error('Identificador de medio no válido.')
    const records = await readMediaIndex()
    const next = records.map((r) => (r.id === id && r.kind !== 'audio' ? { ...r, fit } : r))
    await writeMediaIndex(next)
  })
}

export function setMediaBackground(id: string, isBackground: boolean): Promise<void> {
  return setMediaCategory(id, isBackground ? 'bg-songs' : 'general')
}

export function setMediaThumb(id: string, dataUrl: string): Promise<void> {
  return serial(async () => {
    if (!ID_RE.test(id)) throw new Error('Identificador de medio no válido.')
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
    if (!m) throw new Error('Miniatura no válida.')
    const buf = Buffer.from(m[2], 'base64')
    if (buf.length > 512 * 1024) throw new Error('Miniatura demasiado grande.')
    await mkdir(thumbsDir(), { recursive: true })
    await atomicWrite(join(thumbsDir(), `${id}.jpg`), buf)
  })
}

export function saveGeneratedMedia(
  name: string,
  ext: 'png' | 'webm',
  bytes: Uint8Array,
  category: MediaCategory = 'bg-songs',
  thumbDataUrl?: string
): Promise<MediaInfo> {
  return serial(async () => {
    if (ext !== 'png' && ext !== 'webm') throw new Error('Formato generado no permitido.')
    const buf = Buffer.from(bytes)
    if (buf.length === 0 || buf.length > 30 * 1024 * 1024) {
      throw new Error('Tamaño de fondo generado fuera de límites.')
    }
    const genDir = join(mediaDir(), 'generated')
    await mkdir(genDir, { recursive: true })
    const hash = createHash('sha1').update(randomUUID()).digest('hex').slice(0, 12)
    const id = `m-${hash}`
    const filePath = join(genDir, `${id}.${ext}`)
    await atomicWrite(filePath, buf)

    let hasThumb = false
    if (thumbDataUrl) {
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(thumbDataUrl)
      if (m) {
        const tBuf = Buffer.from(m[2], 'base64')
        if (tBuf.length <= 512 * 1024) {
          await mkdir(thumbsDir(), { recursive: true })
          await atomicWrite(join(thumbsDir(), `${id}.jpg`), tBuf)
          hasThumb = true
        }
      }
    }

    const targetCategory: MediaCategory = category === 'bg-bible' || category === 'bg-songs' ? category : 'bg-songs'
    const kind: MediaKind = ext === 'webm' ? 'video' : 'image'
    const cleanName = (name || 'Fondo gratis').trim().slice(0, 80)
    const rec: MediaRecord = {
      id,
      name: cleanName,
      kind,
      path: filePath,
      size: buf.length,
      addedAt: Date.now(),
      category: targetCategory,
      isBackground: true,
      fit: 'cover'
    }
    const records = await readMediaIndex()
    await writeMediaIndex([...records, rec])
    return {
      id: rec.id,
      name: rec.name,
      kind: rec.kind,
      size: rec.size,
      addedAt: rec.addedAt,
      missing: false,
      hasThumb,
      category: targetCategory,
      isBackground: true,
      fit: 'cover'
    }
  })
}

export function removeMedia(id: string): Promise<void> {
  return serial(async () => {
    if (!ID_RE.test(id)) throw new Error('Identificador de medio no válido.')
    const records = await readMediaIndex()
    const target = records.find((r) => r.id === id)
    await writeMediaIndex(records.filter((r) => r.id !== id))
    await rm(join(thumbsDir(), `${id}.jpg`), { force: true })
    if (target && target.path.startsWith(join(mediaDir(), 'generated'))) {
      await rm(target.path, { force: true }).catch(() => undefined)
    }
  })
}

/* ------------------------------------------------------------------- Playlists */

export async function loadPlaylists(): Promise<Playlist[]> {
  try {
    const raw = await readFile(playlistsFile(), 'utf8')
    const data = JSON.parse(raw)
    return Array.isArray(data) ? (data as Playlist[]) : []
  } catch {
    return []
  }
}

export function savePlaylists(list: Playlist[]): Promise<void> {
  return serial(async () => {
    await atomicWrite(playlistsFile(), JSON.stringify(list))
  })
}
