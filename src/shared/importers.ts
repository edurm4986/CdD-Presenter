import { XMLParser } from 'fast-xml-parser'
import { BOOKS, findBook } from './books'
import type { BibleBook, ParsedBible } from './types'

const MAX_CHAPTER = 200
const MAX_VERSE = 300

/** Limpia un texto de versículo: etiquetas, numeración Strong y espacios repetidos. */
export function cleanVerse(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\{[HG]?\d+[^}]*\}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Acumula versículos dispersos y los convierte a la estructura final. */
class BibleBuilder {
  private books = new Map<number, Map<number, Map<number, string>>>()

  add(book: number, chapter: number, verse: number, text: string): void {
    if (!Number.isInteger(book) || book < 1 || book > 66) return
    if (!Number.isInteger(chapter) || chapter < 1 || chapter > MAX_CHAPTER) return
    if (!Number.isInteger(verse) || verse < 1 || verse > MAX_VERSE) return
    const clean = cleanVerse(text)
    if (!clean) return
    let b = this.books.get(book)
    if (!b) this.books.set(book, (b = new Map()))
    let c = b.get(chapter)
    if (!c) b.set(chapter, (c = new Map()))
    const prev = c.get(verse)
    c.set(verse, prev ? `${prev} ${clean}` : clean)
  }

  build(): BibleBook[] {
    const out: BibleBook[] = []
    for (const n of [...this.books.keys()].sort((a, b) => a - b)) {
      const chMap = this.books.get(n)!
      const maxCh = Math.max(...chMap.keys())
      const chapters: string[][] = []
      for (let c = 1; c <= maxCh; c++) {
        const vMap = chMap.get(c)
        if (!vMap) {
          chapters.push([])
          continue
        }
        const maxV = Math.max(...vMap.keys())
        const verses: string[] = []
        for (let v = 1; v <= maxV; v++) verses.push(vMap.get(v) ?? '')
        chapters.push(verses)
      }
      out.push({ n, chapters })
    }
    return out
  }
}

function finalize(
  builder: BibleBuilder,
  meta: { name: string; abbreviation: string; language: string }
): ParsedBible {
  const books = builder.build()
  const verses = books.reduce((s, b) => s + b.chapters.reduce((t, c) => t + c.filter(Boolean).length, 0), 0)
  if (verses === 0) throw new Error('No se encontraron versículos en el archivo.')
  return { ...meta, books }
}

function makeAbbreviation(name: string): string {
  const words = name.split(/[\s\-_:()]+/).filter(Boolean)
  const short = words.length > 1 ? words.map((w) => w[0]).join('') : name
  return short.toUpperCase().slice(0, 8)
}

function stripBom(s: string): string {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''
}

/* ----------------------------------------------------------------------- JSON */

/**
 * Formatos JSON soportados:
 *  - { translation, books: [{ name, chapters: [{ chapter, verses: [{ verse, text }] }] }] }
 *  - [{ name, abbrev, chapters: [["v1", "v2"], ...] }]
 *  - Formato propio de la app: { name, abbreviation, language, books: [{ n, chapters: string[][] }] }
 */
export function parseJsonBible(content: string, fallbackName = 'Biblia importada'): ParsedBible {
  let data: unknown
  try {
    data = JSON.parse(stripBom(content))
  } catch {
    throw new Error('El archivo JSON no es válido.')
  }
  const builder = new BibleBuilder()
  let name = fallbackName
  let abbreviation = ''
  let language = ''

  const bookNumber = (rawName: unknown, index: number, total: number): number | null => {
    const byName = typeof rawName === 'string' ? findBook(rawName) : null
    if (byName) return byName
    return total === 66 ? index + 1 : null
  }

  if (Array.isArray(data)) {
    data.forEach((bk: any, i: number) => {
      const n = bookNumber(bk?.name ?? bk?.abbrev, i, data.length)
      if (!n || !Array.isArray(bk?.chapters)) return
      bk.chapters.forEach((ch: unknown, ci: number) => {
        if (!Array.isArray(ch)) return
        ch.forEach((txt: unknown, vi: number) => builder.add(n, ci + 1, vi + 1, asString(txt)))
      })
    })
  } else if (data && typeof data === 'object' && Array.isArray((data as any).books)) {
    const d = data as any
    name = asString(d.translation) || asString(d.name) || name
    abbreviation = asString(d.abbreviation)
    language = asString(d.language)
    d.books.forEach((bk: any, i: number) => {
      const n = typeof bk?.n === 'number' ? bk.n : bookNumber(bk?.name, i, d.books.length)
      if (!n || !Array.isArray(bk?.chapters)) return
      bk.chapters.forEach((ch: any, ci: number) => {
        if (Array.isArray(ch)) {
          ch.forEach((txt: unknown, vi: number) => builder.add(n, ci + 1, vi + 1, asString(txt)))
        } else if (ch && Array.isArray(ch.verses)) {
          const chNum = typeof ch.chapter === 'number' ? ch.chapter : ci + 1
          ch.verses.forEach((v: any, vi: number) => {
            const vNum = typeof v?.verse === 'number' ? v.verse : vi + 1
            builder.add(n, chNum, vNum, asString(v?.text))
          })
        }
      })
    })
  } else {
    throw new Error('Formato JSON de Biblia no reconocido.')
  }
  // "KJV: King James Version" -> abreviatura KJV, nombre completo
  const m = /^([^:]{1,12}):\s*(.+)$/.exec(name)
  if (m) {
    abbreviation = abbreviation || m[1].trim()
    name = m[2].trim()
  }
  return finalize(builder, { name, abbreviation: abbreviation || makeAbbreviation(name), language })
}

/* -------------------------------------------------------------------- Zefania */

function collectText(node: unknown): string {
  if (node === null || node === undefined) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(collectText).join(' ')
  if (typeof node === 'object') {
    let out = ''
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k.startsWith('@_')) continue
      out += ' ' + collectText(v)
    }
    return out
  }
  return ''
}

export function parseZefania(content: string, fallbackName = 'Biblia importada'): ParsedBible {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
    isArray: (tag) => ['BIBLEBOOK', 'CHAPTER', 'VERS'].includes(tag.toUpperCase())
  })
  let doc: any
  try {
    doc = parser.parse(stripBom(content))
  } catch {
    throw new Error('El archivo XML no es válido.')
  }
  const root = doc?.XMLBIBLE ?? doc?.xmlbible
  if (!root) throw new Error('No es un archivo Zefania XML (falta <XMLBIBLE>).')
  const info = root.INFORMATION ?? {}
  const name =
    asString(root['@_biblename']) || asString(info.title) || asString(info.description) || fallbackName
  const abbreviation = asString(info.identifier) || asString(root['@_biblename'])
  const language = asString(info.language)
  const builder = new BibleBuilder()
  for (const bk of root.BIBLEBOOK ?? []) {
    const n = parseInt(asString(bk['@_bnumber']), 10)
    const num = Number.isInteger(n) && n >= 1 && n <= 66 ? n : findBook(asString(bk['@_bname']))
    if (!num) continue
    for (const ch of bk.CHAPTER ?? []) {
      const cn = parseInt(asString(ch['@_cnumber']), 10)
      for (const v of ch.VERS ?? []) {
        const vn = parseInt(asString(v['@_vnumber']), 10)
        builder.add(num, cn, vn, collectText(v))
      }
    }
  }
  return finalize(builder, {
    name,
    abbreviation: abbreviation && abbreviation.length <= 12 ? abbreviation : makeAbbreviation(name),
    language
  })
}

/* ----------------------------------------------------------------------- OSIS */

const OSIS_TO_N = new Map<string, number>(BOOKS.map((b) => [b.osis.toLowerCase(), b.n]))

export function parseOsis(content: string, fallbackName = 'Biblia importada'): ParsedBible {
  const text = stripBom(content)
  if (!/<osis\b/i.test(text)) throw new Error('No es un archivo OSIS XML.')
  const builder = new BibleBuilder()
  const tagRe = /<verse\b[^>]*>/gi
  const tags: { index: number; end: number; tag: string }[] = []
  let m: RegExpExecArray | null
  while ((m = tagRe.exec(text)) !== null) tags.push({ index: m.index, end: m.index + m[0].length, tag: m[0] })

  const osisIdOf = (tag: string): string | null => /\bosisID="([^"]+)"/i.exec(tag)?.[1] ?? null
  const handle = (id: string, body: string): void => {
    // Puede venir como "Gen.1.1" o como "Gen.1.1 Gen.1.2" (rango)
    const first = id.split(/\s+/)[0]
    const parts = first.split('.')
    if (parts.length < 3) return
    const n = OSIS_TO_N.get(parts[0].toLowerCase())
    if (!n) return
    builder.add(n, parseInt(parts[1], 10), parseInt(parts[2], 10), body)
  }

  for (let i = 0; i < tags.length; i++) {
    const t = tags[i]
    if (/\beID=/i.test(t.tag)) continue
    const id = osisIdOf(t.tag)
    if (!id) continue
    if (t.tag.endsWith('/>')) {
      // Estilo "milestone": el texto llega hasta la siguiente etiqueta <verse> o el fin del capítulo
      const next = tags[i + 1]
      let stop = next ? next.index : text.length
      const chapterEnd = text.slice(t.end, stop).search(/<\/(chapter|div)>|<chapter\b/i)
      if (chapterEnd >= 0) stop = t.end + chapterEnd
      handle(id, text.slice(t.end, stop))
    } else {
      const close = text.indexOf('</verse>', t.end)
      if (close < 0) continue
      handle(id, text.slice(t.end, close))
    }
  }
  const name = /<title[^>]*>([^<]+)<\/title>/i.exec(text)?.[1]?.trim() || fallbackName
  const language = /<language[^>]*>([^<]+)<\/language>/i.exec(text)?.[1]?.trim() ?? ''
  return finalize(builder, { name, abbreviation: makeAbbreviation(name), language })
}

/* ----------------------------------------------------------------------- USFM */

const USFM_TO_N = new Map<string, number>(BOOKS.map((b) => [b.usfm, b.n]))

interface VerseSink {
  add(book: number, chapter: number, verse: number, text: string): void
}

/** Convierte un archivo USFM (un libro) en versículos dentro del sink. */
function parseUsfmInto(builder: VerseSink, content: string): boolean {
  const text = stripBom(content)
  const idMatch = /\\id\s+([A-Z0-9]{3})/.exec(text)
  const n = idMatch ? USFM_TO_N.get(idMatch[1].toUpperCase()) : undefined
  if (!n) return false
  let chapter = 0
  let verse = 0
  let buffer = ''
  const flush = (): void => {
    if (chapter > 0 && verse > 0 && buffer) builder.add(n, chapter, verse, buffer)
    buffer = ''
  }
  const body = text
    .replace(/\\f\s[\s\S]*?\\f\*/g, '')
    .replace(/\\x\s[\s\S]*?\\x\*/g, '')
    .replace(/\\\+?w\s+([^|\\]*)(?:\|[^\\]*)?\\\+?w\*/g, '$1')
    .replace(/\s*(\\[vc]\s+\d)/g, '\n$1')
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim()
    const c = /^\\c\s+(\d+)/.exec(line)
    if (c) {
      flush()
      chapter = parseInt(c[1], 10)
      verse = 0
      continue
    }
    const v = /^\\v\s+(\d+)\S*\s*(.*)$/.exec(line)
    if (v) {
      flush()
      verse = parseInt(v[1], 10)
      buffer = v[2]
      continue
    }
    if (verse > 0 && line && !/^\\(id|h|toc\d|mt\d?|s\d?|r|d|cl|rem|ide)\b/.test(line)) {
      buffer += ' ' + line
    }
  }
  flush()
  return true
}

/** Quita marcadores USFM restantes (\p, \q1, \nd ... \nd*). */
function stripUsfmMarkers(s: string): string {
  return s.replace(/\\[a-z]+\d*\*?/gi, ' ')
}

/** Importa uno o varios archivos USFM (uno por libro) como una sola Biblia. */
export function parseUsfmFiles(files: { name: string; content: string }[], fallbackName = 'Biblia USFM'): ParsedBible {
  const builder = new BibleBuilder()
  const sink: VerseSink = {
    add: (book, chapter, verse, text) => builder.add(book, chapter, verse, stripUsfmMarkers(text))
  }
  let ok = 0
  for (const f of files) if (parseUsfmInto(sink, f.content)) ok++
  if (ok === 0) throw new Error('No se reconoció ningún archivo USFM (falta la línea \\id).')
  return finalize(builder, { name: fallbackName, abbreviation: makeAbbreviation(fallbackName), language: '' })
}

/* ------------------------------------------------------- CSV / TSV / TXT fácil */

/** Divide una línea CSV respetando comillas dobles. */
export function splitDelimited(line: string, delim: string): string[] {
  if (delim === '\t') return line.split('\t')
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"' && cur.trim() === '') {
      quoted = true
      cur = ''
    } else if (c === delim) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out
}

function resolveBookCell(cell: string): number | null {
  const t = cell.trim()
  if (/^\d{1,2}$/.test(t)) {
    const n = parseInt(t, 10)
    return n >= 1 && n <= 66 ? n : null
  }
  return findBook(t)
}

/**
 * Formato de tabla: libro, capítulo, versículo, texto (una fila por versículo).
 * El libro puede ser número (1-66) o nombre. Acepta coma, punto y coma, tabulador o barra vertical.
 */
export function parseDelimitedBible(content: string, name: string): ParsedBible {
  const lines = stripBom(content).replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim())
  if (lines.length === 0) throw new Error('El archivo está vacío.')
  const sample = lines.slice(0, 5).join('\n')
  const delim = ['\t', ';', '|', ','].find((d) => sample.includes(d)) ?? ','
  const builder = new BibleBuilder()
  let bad = 0
  for (const line of lines) {
    const cells = splitDelimited(line, delim)
    if (cells.length < 4) {
      bad++
      continue
    }
    const book = resolveBookCell(cells[0])
    const chapter = parseInt(cells[1].trim(), 10)
    const verse = parseInt(cells[2].trim(), 10)
    const text = cells.slice(3).join(delim === '\t' ? ' ' : delim)
    if (!book || !Number.isInteger(chapter) || !Number.isInteger(verse)) {
      bad++
      continue
    }
    builder.add(book, chapter, verse, text)
  }
  if (bad > lines.length / 2) {
    throw new Error('No se reconocieron las columnas. Usa: libro, capítulo, versículo, texto.')
  }
  return finalize(builder, { name, abbreviation: makeAbbreviation(name), language: '' })
}

const REF_LINE = /^\s*((?:[1-3]\s*)?[^\d:]+?)\s+(\d+)\s*[:.]\s*(\d+)\s+(.+)$/

/** Formato de texto: una línea por versículo, por ejemplo "Juan 3:16 Porque de tal manera…". */
export function parseRefLinesBible(content: string, name: string): ParsedBible {
  const lines = stripBom(content).replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim())
  const builder = new BibleBuilder()
  let bad = 0
  for (const line of lines) {
    const m = REF_LINE.exec(line)
    const book = m ? findBook(m[1]) : null
    if (!m || !book) {
      bad++
      continue
    }
    builder.add(book, parseInt(m[2], 10), parseInt(m[3], 10), m[4])
  }
  if (bad > lines.length / 2) {
    throw new Error('No se reconoció el formato. Cada línea debe ser: Libro capítulo:versículo texto.')
  }
  return finalize(builder, { name, abbreviation: makeAbbreviation(name), language: '' })
}
/* --------------------------------------------------------- OpenSong / Quelea */

/**
 * Formato OpenSong / Quelea / Holyrics (.xml, .xmm):
 * <bible><b n="Génesis"><c n="1"><v n="1">Texto</v></c></b></bible>
 */
export function parseOpenSong(content: string, fallbackName = 'Biblia importada'): ParsedBible {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
    isArray: (tag) => ['b', 'c', 'v', 'book', 'chapter', 'verse'].includes(tag.toLowerCase())
  })
  let doc: any
  try {
    doc = parser.parse(stripBom(content))
  } catch {
    throw new Error('El archivo XML de Biblia no es válido.')
  }
  const root = doc?.bible ?? doc?.BIBLE ?? doc?.Bible
  if (!root) throw new Error('No es un archivo OpenSong/Quelea (falta <bible>).')

  const rawBooks: any[] = root.b ?? root.B ?? root.book ?? root.BOOK ?? []
  const builder = new BibleBuilder()
  rawBooks.forEach((bk: any, i: number) => {
    const rawName = asString(bk['@_n'] ?? bk['@_name'] ?? bk['@_bname'])
    const rawNum = parseInt(asString(bk['@_bnumber'] ?? bk['@_num'] ?? bk['@_id']), 10)
    const num =
      (Number.isInteger(rawNum) && rawNum >= 1 && rawNum <= 66 ? rawNum : null) ??
      findBook(rawName) ??
      (rawBooks.length === 66 ? i + 1 : null)
    if (!num) return
    const rawChapters: any[] = bk.c ?? bk.C ?? bk.chapter ?? bk.CHAPTER ?? []
    rawChapters.forEach((ch: any, ci: number) => {
      const cn = parseInt(asString(ch['@_n'] ?? ch['@_cnumber'] ?? ch['@_num']), 10) || ci + 1
      const rawVerses: any[] = ch.v ?? ch.V ?? ch.verse ?? ch.VERSE ?? []
      rawVerses.forEach((v: any, vi: number) => {
        const vn = parseInt(asString(v['@_n'] ?? v['@_vnumber'] ?? v['@_num']), 10) || vi + 1
        builder.add(num, cn, vn, collectText(v))
      })
    })
  })

  const name = asString(root['@_name'] ?? root['@_title'] ?? root['@_translation']) || fallbackName
  const abbreviation = asString(root['@_abbreviation'] ?? root['@_abbr'])
  const language = asString(root['@_language'] ?? root['@_lang'])
  return finalize(builder, {
    name,
    abbreviation: abbreviation && abbreviation.length <= 12 ? abbreviation : makeAbbreviation(name),
    language
  })
}

/* ------------------------------------------------------------------- Detección */

export type ImportFile = { name: string; content: string }

/** Detecta el formato por extensión/contenido. Para USFM acepta varios archivos. */
export function parseBibleFiles(files: ImportFile[]): ParsedBible {
  if (files.length === 0) throw new Error('No se seleccionó ningún archivo.')
  const baseName = (n: string): string => n.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Biblia importada'
  const first = files[0]
  const ext = (first.name.split('.').pop() ?? '').toLowerCase()
  const usfmExt = ['usfm', 'sfm', 'ptx']
  if (usfmExt.includes(ext) || /^\s*\\id\s/m.test(first.content.slice(0, 2000))) {
    return parseUsfmFiles(files, files.length === 1 ? baseName(first.name) : 'Biblia USFM')
  }
  if (files.length > 1) throw new Error('Solo se pueden seleccionar varios archivos en formato USFM.')
  if (ext === 'csv' || ext === 'tsv') return parseDelimitedBible(first.content, baseName(first.name))
  if (ext === 'txt') {
    const firstLine = stripBom(first.content).split(/\r?\n/).find((l) => l.trim()) ?? ''
    if (REF_LINE.test(firstLine) && !firstLine.includes('\t')) return parseRefLinesBible(first.content, baseName(first.name))
    return parseDelimitedBible(first.content, baseName(first.name))
  }
  const head = stripBom(first.content).slice(0, 4000)
  if (ext === 'json' || /^\s*[[{]/.test(head)) return parseJsonBible(first.content, baseName(first.name))
  if (/<XMLBIBLE/i.test(head) || /<XMLBIBLE/i.test(first.content.slice(0, 20000))) {
    return parseZefania(first.content, baseName(first.name))
  }
  if (/<osis\b/i.test(head) || /<osis\b/i.test(first.content.slice(0, 20000))) {
    return parseOsis(first.content, baseName(first.name))
  }
  if (/<bible\b/i.test(head) || /<bible\b/i.test(first.content.slice(0, 20000))) {
    return parseOpenSong(first.content, baseName(first.name))
  }
  throw new Error('Formato no soportado. Usa Quelea/OpenSong (.xml/.xmm), Zefania XML, OSIS XML, USFM, JSON o CSV/TXT.')
}
