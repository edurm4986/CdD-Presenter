import { app } from 'electron'
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { promisify } from 'node:util'
import type { Presentation, PresentationImportJob, PresentationSlide, PresentationSourceType } from '../shared/types'

const execFileAsync = promisify(execFile)

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,80}$/
const SLIDE_FILE_RE = /^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i

const presRoot = (): string => join(app.getPath('userData'), 'presentations')
const presIndexFile = (): string => join(presRoot(), 'index.json')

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

async function readIndex(): Promise<Presentation[]> {
  try {
    const raw = await readFile(presIndexFile(), 'utf8')
    const data = JSON.parse(raw)
    return Array.isArray(data) ? (data as Presentation[]) : []
  } catch {
    return []
  }
}

async function writeIndex(list: Presentation[]): Promise<void> {
  await mkdir(presRoot(), { recursive: true })
  await atomicWrite(presIndexFile(), JSON.stringify(list))
}

export async function listPresentations(): Promise<Presentation[]> {
  const list = await readIndex()
  const alive: Presentation[] = []
  for (const p of list) {
    if (ID_RE.test(p.id) && (await exists(join(presRoot(), p.id)))) alive.push(p)
  }
  return alive.sort((a, b) => b.createdAt - a.createdAt)
}

export function getPresentationSlidePath(presId: string, file: string): string | null {
  if (!ID_RE.test(presId) || !SLIDE_FILE_RE.test(file) || file !== basename(file)) return null
  return join(presRoot(), presId, file)
}

export async function removePresentation(id: string): Promise<void> {
  if (!ID_RE.test(id)) throw new Error('Identificador de presentación no válido.')
  await rm(join(presRoot(), id), { recursive: true, force: true })
  const list = await readIndex()
  await writeIndex(list.filter((p) => p.id !== id))
}

function newPresId(): string {
  return `p-${createHash('sha1').update(randomUUID()).digest('hex').slice(0, 12)}`
}

/** Orden natural para archivos tipo Slide1.PNG, Slide2.PNG, Slide10.PNG. */
function naturalSort(files: string[]): string[] {
  return [...files].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
}

async function saveImagesFolderAsPresentation(
  title: string,
  sourceType: PresentationSourceType,
  imagePaths: string[]
): Promise<Presentation> {
  if (imagePaths.length === 0) throw new Error('No se generaron diapositivas.')
  const id = newPresId()
  const dir = join(presRoot(), id)
  await mkdir(dir, { recursive: true })
  const slides: PresentationSlide[] = []
  for (let i = 0; i < imagePaths.length; i++) {
    const ext = extname(imagePaths[i]).toLowerCase() || '.png'
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.png'
    const file = `slide-${String(i + 1).padStart(3, '0')}${safeExt}`
    await copyFile(imagePaths[i], join(dir, file))
    slides.push({ index: i + 1, file })
  }
  const pres: Presentation = { id, title, sourceType, slides, createdAt: Date.now() }
  const list = await readIndex()
  await writeIndex([pres, ...list])
  return pres
}

export async function saveRenderedPresentation(
  title: string,
  sourceType: PresentationSourceType,
  pngDataUrls: string[]
): Promise<Presentation> {
  if (!Array.isArray(pngDataUrls) || pngDataUrls.length === 0) {
    throw new Error('No se recibieron diapositivas renderizadas.')
  }
  const id = newPresId()
  const dir = join(presRoot(), id)
  await mkdir(dir, { recursive: true })
  const slides: PresentationSlide[] = []
  for (let i = 0; i < pngDataUrls.length; i++) {
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(pngDataUrls[i])
    if (!m) continue
    const ext = m[1] === 'jpeg' ? '.jpg' : `.${m[1]}`
    const file = `slide-${String(slides.length + 1).padStart(3, '0')}${ext}`
    await writeFile(join(dir, file), Buffer.from(m[2], 'base64'))
    slides.push({ index: slides.length + 1, file })
  }
  if (slides.length === 0) {
    await rm(dir, { recursive: true, force: true })
    throw new Error('No se pudieron guardar las imágenes de la presentación.')
  }
  const pres: Presentation = {
    id,
    title: title.trim() || 'Presentación',
    sourceType,
    slides,
    createdAt: Date.now()
  }
  const list = await readIndex()
  await writeIndex([pres, ...list])
  return pres
}

/* ----------------------------------------------------- Conversores nativos */

/** Windows: exporta .pptx/.ppt usando Microsoft PowerPoint COM a PNG 1920x1080 (fidelidad 100%). */
async function exportPowerPointCom(filePath: string, outDir: string): Promise<string[] | null> {
  if (process.platform !== 'win32') return null
  const script = `
$ErrorActionPreference = 'Stop'
$src = $env:CDD_PPT_SRC
$out = $env:CDD_PPT_OUT
$ppt = $null
$pres = $null
try {
  $ppt = New-Object -ComObject PowerPoint.Application
  $pres = $ppt.Presentations.Open($src, -1, 0, 0)
  $pres.Export($out, 'PNG', 1920, 1080)
} finally {
  if ($pres) { try { $pres.Close() } catch {} }
  if ($ppt) { try { $ppt.Quit() } catch {} }
}
`
  try {
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      env: { ...process.env, CDD_PPT_SRC: filePath, CDD_PPT_OUT: outDir },
      timeout: 120_000
    })
    const files = naturalSort((await readdir(outDir)).filter((f) => /\.(png|jpg|jpeg)$/i.test(f)))
    return files.length > 0 ? files.map((f) => join(outDir, f)) : null
  } catch {
    return null
  }
}

/** macOS: exporta .key o .pptx usando Apple Keynote a imágenes PNG (fidelidad 100%). */
async function exportKeynoteMac(filePath: string, outDir: string): Promise<string[] | null> {
  if (process.platform !== 'darwin') return null
  const script = `
on run argv
  set srcFile to POSIX file (item 1 of argv)
  set dstFolder to POSIX file (item 2 of argv)
  tell application "Keynote"
    set doc to open srcFile
    export doc to dstFolder as slide images with properties {image format:PNG}
    close doc saving no
  end tell
end run
`
  try {
    await execFileAsync('osascript', ['-e', script, filePath, outDir], { timeout: 120_000 })
    const files = naturalSort((await readdir(outDir)).filter((f) => /\.(png|jpg|jpeg)$/i.test(f)))
    return files.length > 0 ? files.map((f) => join(outDir, f)) : null
  } catch {
    return null
  }
}

/** Multiplataforma: convierte .pptx/.ppt/.odp/.key a PDF usando LibreOffice si está instalado. */
async function convertViaLibreOfficePdf(filePath: string, outDir: string): Promise<Uint8Array | null> {
  const candidates =
    process.platform === 'win32'
      ? [
          'soffice',
          'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
          'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe'
        ]
      : process.platform === 'darwin'
        ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice', 'soffice']
        : ['soffice', 'libreoffice']

  for (const bin of candidates) {
    try {
      await execFileAsync(bin, ['--headless', '--convert-to', 'pdf', '--outdir', outDir, filePath], {
        timeout: 120_000
      })
      const pdfs = (await readdir(outDir)).filter((f) => f.toLowerCase().endsWith('.pdf'))
      if (pdfs.length > 0) {
        const buf = await readFile(join(outDir, pdfs[0]))
        return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
      }
    } catch {
      /* probar siguiente ruta */
    }
  }
  return null
}

/** Windows / sin Keynote: extrae QuickLook/Preview.pdf embebido dentro de archivos .key (ZIP). */
async function extractKeynotePreviewPdf(filePath: string, outDir: string): Promise<Uint8Array | null> {
  try {
    // Algunos .key en macOS son paquetes (carpetas) y otros son ZIP
    const st = await stat(filePath)
    if (st.isDirectory()) {
      const direct = join(filePath, 'QuickLook', 'Preview.pdf')
      if (await exists(direct)) {
        const buf = await readFile(direct)
        return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
      }
      return null
    }
    if (process.platform === 'win32') {
      const zipCopy = join(outDir, 'deck.zip')
      const extracted = join(outDir, 'unzipped')
      await copyFile(filePath, zipCopy)
      await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Expand-Archive -LiteralPath $env:CDD_ZIP -DestinationPath $env:CDD_OUT -Force`
        ],
        { env: { ...process.env, CDD_ZIP: zipCopy, CDD_OUT: extracted }, timeout: 60_000 }
      )
      const pdfPath = join(extracted, 'QuickLook', 'Preview.pdf')
      if (await exists(pdfPath)) {
        const buf = await readFile(pdfPath)
        return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
      }
    }
  } catch {
    /* sin vista previa embebida */
  }
  return null
}

/** Importa una o varias imágenes, PDF, PowerPoint (.pptx/.ppt) o Keynote (.key). */
export async function importPresentationPaths(paths: string[]): Promise<PresentationImportJob> {
  if (paths.length === 0) throw new Error('No se seleccionó ningún archivo.')
  const first = paths[0]
  const ext = extname(first).toLowerCase()
  const title = basename(first, ext).replace(/[_]+/g, ' ').trim() || 'Presentación'

  // 1) Imágenes múltiples -> presentación directa
  const imgExts = new Set(['.png', '.jpg', '.jpeg', '.webp'])
  if (paths.every((p) => imgExts.has(extname(p).toLowerCase()))) {
    const pres = await saveImagesFolderAsPresentation(
      paths.length === 1 ? title : `${title} (${paths.length})`,
      'images',
      naturalSort(paths)
    )
    return { kind: 'ready', presentation: pres }
  }

  // 2) PDF -> se renderiza nativamente con pdfjs-dist en el renderer (100% offline, Windows y Mac)
  if (ext === '.pdf') {
    const buf = await readFile(first)
    return {
      kind: 'pdf',
      title,
      sourceType: 'pdf',
      pdfBytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
    }
  }

  const work = await mkdtemp(join(tmpdir(), 'cdd-pres-'))
  try {
    // 3) PowerPoint (.pptx, .ppt, .odp)
    if (ext === '.pptx' || ext === '.ppt' || ext === '.odp') {
      const comImages = await exportPowerPointCom(first, work)
      if (comImages) {
        return { kind: 'ready', presentation: await saveImagesFolderAsPresentation(title, 'pptx', comImages) }
      }
      const loPdf = await convertViaLibreOfficePdf(first, work)
      if (loPdf) {
        return { kind: 'pdf', title, sourceType: 'pptx', pdfBytes: loPdf }
      }
      const macImages = await exportKeynoteMac(first, work)
      if (macImages) {
        return { kind: 'ready', presentation: await saveImagesFolderAsPresentation(title, 'pptx', macImages) }
      }
      throw new Error(
        'Para importar PowerPoint (.pptx/.ppt) directamente, necesitas tener instalado Microsoft PowerPoint o LibreOffice (gratuito) en esta PC. También puedes guardarlo en PowerPoint como PDF (Archivo → Guardar como → PDF) e importarlo aquí con 100% de fidelidad.'
      )
    }

    // 4) Keynote de Mac (.key)
    if (ext === '.key') {
      const macImages = await exportKeynoteMac(first, work)
      if (macImages) {
        return { kind: 'ready', presentation: await saveImagesFolderAsPresentation(title, 'key', macImages) }
      }
      const keyPdf = await extractKeynotePreviewPdf(first, work)
      if (keyPdf) {
        return { kind: 'pdf', title, sourceType: 'key', pdfBytes: keyPdf }
      }
      const loPdf = await convertViaLibreOfficePdf(first, work)
      if (loPdf) {
        return { kind: 'pdf', title, sourceType: 'key', pdfBytes: loPdf }
      }
      throw new Error(
        'Este archivo de Keynote (.key) no incluye vista previa embebida. En tu Mac, expórtalo como PDF (Archivo → Exportar a → PDF) e impórtalo aquí para conservar el 100% de los estilos y tipografías.'
      )
    }

    throw new Error('Formato de presentación no soportado. Usa PowerPoint (.pptx/.ppt), Keynote (.key), PDF o imágenes.')
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
