import { stripRichTags } from './richText'
import type { Song, SongDraft, SongSection, SongSlide } from './types'

/* ------------------------------------------------------------------ utilidades */

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function decodeXmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => safeChar(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

function safeChar(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return ''
  try {
    return String.fromCodePoint(code)
  } catch {
    return ''
  }
}

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function stripBom(s: string): string {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s
}

/** Normaliza saltos de línea, recorta y deja como máximo una línea en blanco seguida. */
export function tidyText(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function emptySong(title = ''): SongDraft {
  return {
    title,
    author: '',
    copyright: '',
    ccli: '',
    key: '',
    tempo: '',
    notes: '',
    sections: [],
    arrangement: []
  }
}

/* ------------------------------------------------------------- tipos de sección */

interface Kind {
  words: string[]
  name: string
  short: string
  color: string
}

const KINDS: Kind[] = [
  { words: ['precoro', 'pre-coro', 'pre coro', 'prechorus', 'pre-chorus', 'pre chorus'], name: 'Precoro', short: 'PC', color: '#e8a33d' },
  { words: ['verso', 'verse', 'estrofa'], name: 'Verso', short: 'V', color: '#3d7be0' },
  { words: ['coro', 'chorus', 'estribillo', 'refrain'], name: 'Coro', short: 'C', color: '#d9455f' },
  { words: ['puente', 'bridge'], name: 'Puente', short: 'P', color: '#8f5bd6' },
  { words: ['intro', 'introduccion', 'introduction'], name: 'Intro', short: 'I', color: '#2fa36b' },
  { words: ['final', 'outro', 'ending', 'cierre'], name: 'Final', short: 'F', color: '#6b7280' },
  { words: ['tag', 'vamp'], name: 'Tag', short: 'T', color: '#d6b52f' },
  { words: ['interludio', 'interlude', 'instrumental'], name: 'Interludio', short: 'In', color: '#2aa7b8' }
]

const HEADER_RE = new RegExp(
  `^(${KINDS.flatMap((k) => k.words)
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[-\s]/g, '[-\\s]?'))
    .join('|')})\\s*(\\d+[a-z]?)?\\s*(\\(.*\\))?\\s*:?$`
)

function kindOf(name: string): Kind | null {
  const f = fold(name)
  for (const k of KINDS) {
    if (k.words.some((w) => f === w || f.startsWith(w + ' ') || f.startsWith(w + '-') || new RegExp(`^${w}\\d`).test(f))) {
      return k
    }
  }
  return null
}

export function groupColor(name: string): string {
  return kindOf(name)?.color ?? '#7a8496'
}

/** Abreviatura para chips de orden: "Verso 2" -> "V2", "Coro" -> "C". */
export function shortLabel(name: string): string {
  const k = kindOf(name)
  const num = /(\d+)/.exec(name)?.[1] ?? ''
  if (k) return `${k.short}${num}`
  return name.slice(0, 3)
}

/** Si la línea es un encabezado de sección devuelve su nombre, si no null. */
export function headerName(line: string): string | null {
  const t = line.trim()
  if (!t) return null
  const br = /^\[([^\]]{1,40})\]$/.exec(t)
  if (br) return br[1].trim() || null
  if (t.length > 40) return null
  const f = fold(t)
  if (!HEADER_RE.test(f)) return null
  const clean = t.replace(/:\s*$/, '').trim()
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

/* -------------------------------------------------------- análisis del texto */

export interface ParsedSongText {
  sections: SongSection[]
  /** Orden por nombres; vacío si el texto no repite encabezados. */
  arrangementNames: string[]
}

/**
 * Convierte texto con encabezados ("[Coro]", "Verso 1:") en secciones.
 * Un encabezado repetido sin texto se interpreta como repetición en el orden.
 */
export function parseSongText(raw: string): ParsedSongText {
  const lines = stripBom(raw).replace(/\r\n?/g, '\n').split('\n')
  const sections: { name: string; lines: string[] }[] = []
  let current: { name: string; lines: string[] } | null = null
  let repeated = false

  for (const line of lines) {
    const h = headerName(line)
    if (h !== null) {
      current = { name: h, lines: [] }
      sections.push(current)
      continue
    }
    if (!current) {
      if (!line.trim()) continue
      current = { name: 'Letra', lines: [] }
      sections.push(current)
    }
    current.lines.push(line)
  }

  const out: SongSection[] = []
  const firstName = new Map<string, string>() // encabezado plegado -> nombre final
  const used = new Set<string>()
  const finalOrder: string[] = []
  for (const s of sections) {
    const text = tidyText(s.lines.join('\n'))
    const key = fold(s.name)
    if (!text) {
      const known = firstName.get(key)
      if (known) {
        repeated = true
        finalOrder.push(known)
      }
      continue
    }
    let name = s.name
    if (used.has(fold(name))) {
      let n = 2
      while (used.has(fold(`${s.name} (${n})`))) n++
      name = `${s.name} (${n})`
    }
    used.add(fold(name))
    if (!firstName.has(key)) firstName.set(key, name)
    out.push({ id: `s${out.length + 1}`, name, text })
    finalOrder.push(name)
  }
  return { sections: out, arrangementNames: repeated ? finalOrder : [] }
}
/** Texto editable de una canción (secciones en orden de definición). */
export function songToText(song: Pick<Song, 'sections'>): string {
  return song.sections.map((s) => `[${s.name}]\n${s.text}`).join('\n\n')
}

/** Aplica nombres de orden a ids de sección (ignora nombres desconocidos). */
export function arrangementFromNames(sections: SongSection[], names: string[]): string[] {
  const byName = new Map(sections.map((s) => [fold(s.name), s.id]))
  return names.map((n) => byName.get(fold(n))).filter((x): x is string => !!x)
}

export function arrangementNames(song: Pick<Song, 'sections' | 'arrangement'>): string[] {
  const byId = new Map(song.sections.map((s) => [s.id, s.name]))
  return song.arrangement.map((id) => byId.get(id)).filter((x): x is string => !!x)
}

/** Divide el texto de una sección en diapositivas. */
export function splitSlides(text: string, maxLines: number): string[] {
  const limit = Math.max(1, Math.floor(maxLines))
  const out: string[] = []
  for (const chunk of tidyText(text).split(/\n\s*\n/)) {
    const lines = chunk.split('\n').filter((l) => l.trim() !== '')
    if (lines.length === 0) continue
    for (let i = 0; i < lines.length; i += limit) out.push(lines.slice(i, i + limit).join('\n'))
  }
  return out
}

export function buildSlides(song: Pick<Song, 'sections' | 'arrangement'>, maxLines = 4): SongSlide[] {
  const byId = new Map(song.sections.map((s) => [s.id, s]))
  const order = song.arrangement.filter((id) => byId.has(id))
  const seq = order.length > 0 ? order.map((id) => byId.get(id)!) : song.sections
  const slides: SongSlide[] = []
  seq.forEach((section, si) => {
    splitSlides(section.text, maxLines).forEach((text, j) => {
      slides.push({
        key: `${si}-${j}`,
        sectionId: section.id,
        label: section.name,
        color: groupColor(section.name),
        text
      })
    })
  })
  return slides
}

/* ------------------------------------------------------------- texto plano */

export function parsePlainSong(content: string, fallbackTitle: string): SongDraft {
  const { sections, arrangementNames: names } = parseSongText(content)
  if (sections.length === 0) throw new Error('El archivo no contiene letra.')
  return { ...emptySong(fallbackTitle), sections, arrangement: arrangementFromNames(sections, names) }
}

/* ---------------------------------------------------------------- OpenLyrics */

const OL_KIND: Record<string, string> = {
  v: 'Verso',
  c: 'Coro',
  b: 'Puente',
  p: 'Precoro',
  i: 'Intro',
  e: 'Final',
  o: 'Final'
}

function openLyricsName(code: string): string {
  const m = /^([a-z]+)(\d*)([a-z]*)$/i.exec(code.trim())
  if (!m) return code
  const base = OL_KIND[m[1].toLowerCase()] ?? m[1]
  const num = m[2] && !(m[1].toLowerCase() === 'c' && m[2] === '1') ? ` ${parseInt(m[2], 10)}` : ''
  return `${base}${num}`
}

function tagText(xml: string, tag: string): string {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(xml)
  return m ? decodeXmlEntities(m[1].replace(/<[^>]+>/g, '')).trim() : ''
}

export function parseOpenLyrics(xml: string, fallbackTitle = 'Canción'): SongDraft {
  const text = stripBom(xml)
  if (!/<song\b/i.test(text) || !/<lyrics\b/i.test(text)) throw new Error('No es un archivo OpenLyrics.')
  const authors = [...text.matchAll(/<author\b[^>]*>([\s\S]*?)<\/author>/gi)]
    .map((m) => decodeXmlEntities(m[1]).trim())
    .filter(Boolean)
  const draft: SongDraft = {
    ...emptySong(tagText(text, 'title') || fallbackTitle),
    author: authors.join(', '),
    copyright: tagText(text, 'copyright'),
    ccli: tagText(text, 'ccliNo'),
    key: tagText(text, 'key'),
    tempo: tagText(text, 'tempo')
  }
  const codeToId = new Map<string, string>()
  const nameToSection = new Map<string, SongSection>()
  for (const v of text.matchAll(/<verse\b([^>]*)>([\s\S]*?)<\/verse>/gi)) {
    const code = /\bname="([^"]*)"/i.exec(v[1])?.[1] ?? `v${draft.sections.length + 1}`
    const slides = [...v[2].matchAll(/<lines\b[^>]*>([\s\S]*?)<\/lines>/gi)].map((l) =>
      tidyText(
        decodeXmlEntities(
          l[1]
            .replace(/<comment\b[\s\S]*?<\/comment>/gi, '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, '')
        )
      )
    )
    const body = slides.filter(Boolean).join('\n\n')
    if (!body) continue
    const name = openLyricsName(code)
    let section = nameToSection.get(fold(name))
    if (section) {
      section.text = `${section.text}\n\n${body}`
    } else {
      section = { id: `s${draft.sections.length + 1}`, name, text: body }
      draft.sections.push(section)
      nameToSection.set(fold(name), section)
    }
    codeToId.set(code.toLowerCase(), section.id)
  }
  if (draft.sections.length === 0) throw new Error('La canción no tiene letra.')
  const order = tagText(text, 'verseOrder')
  if (order) {
    const ids = order.split(/\s+/).map((code) => codeToId.get(code.toLowerCase())).filter((x): x is string => !!x)
    draft.arrangement = ids
  }
  return draft
}

export function toOpenLyrics(song: Song): string {
  const used = new Set<string>()
  const codeOf = new Map<string, string>()
  for (const s of song.sections) {
    const k = kindOf(s.name)
    const letter = k ? ({ Verso: 'v', Coro: 'c', Puente: 'b', Precoro: 'p', Intro: 'i', Final: 'e' } as Record<string, string>)[k.name] ?? 'o' : 'o'
    let num = parseInt(/(\d+)/.exec(s.name)?.[1] ?? '1', 10)
    let code = `${letter}${num}`
    while (used.has(code)) code = `${letter}${++num}`
    used.add(code)
    codeOf.set(s.id, code)
  }
  const order = song.arrangement.map((id) => codeOf.get(id)).filter(Boolean).join(' ')
  const verses = song.sections
    .map((s) => {
      const lines = splitSlides(s.text, 1000)
        .map((slide) => `      <lines>${stripRichTags(slide).split('\n').map(escapeXml).join('<br/>')}</lines>`)
        .join('\n')
      return `    <verse name="${codeOf.get(s.id)}">\n${lines}\n    </verse>`
    })
    .join('\n')
  const prop = (tag: string, value: string): string => (value ? `    <${tag}>${escapeXml(value)}</${tag}>\n` : '')
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9" createdIn="CdD Presenter">\n` +
    `  <properties>\n` +
    `    <titles>\n      <title>${escapeXml(song.title)}</title>\n    </titles>\n` +
    (song.author
      ? `    <authors>\n${song.author
          .split(/\s*,\s*/)
          .filter(Boolean)
          .map((a) => `      <author>${escapeXml(a)}</author>`)
          .join('\n')}\n    </authors>\n`
      : '') +
    prop('copyright', song.copyright) +
    prop('ccliNo', song.ccli) +
    prop('key', song.key) +
    prop('tempo', song.tempo) +
    prop('verseOrder', order) +
    `  </properties>\n  <lyrics>\n${verses}\n  </lyrics>\n</song>\n`
  )
}

/* ------------------------------------------------------------------ ChordPro */

export function parseChordPro(content: string, fallbackTitle: string): SongDraft {
  const draft = emptySong(fallbackTitle)
  const out: string[] = []
  const verseCount = { n: 0 }
  for (const raw of stripBom(content).replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    const dir = /^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i.exec(line)
    if (dir) {
      const key = dir[1].toLowerCase()
      const val = (dir[2] ?? '').trim()
      if (key === 'title' || key === 't') draft.title = val || draft.title
      else if (['artist', 'subtitle', 'st', 'composer'].includes(key)) draft.author = draft.author || val
      else if (key === 'key') draft.key = val
      else if (key === 'tempo') draft.tempo = val
      else if (key === 'copyright') draft.copyright = val
      else if (key === 'ccli') draft.ccli = val
      else if (key === 'soc' || key === 'start_of_chorus') out.push('', `[${val || 'Coro'}]`)
      else if (key === 'sov' || key === 'start_of_verse') out.push('', `[${val || `Verso ${++verseCount.n}`}]`)
      else if (key === 'sob' || key === 'start_of_bridge') out.push('', `[${val || 'Puente'}]`)
      else if (['c', 'comment', 'ci', 'comment_italic'].includes(key) && headerName(val)) out.push('', `[${headerName(val)}]`)
      else if (key.startsWith('eo') || key.startsWith('end_of')) out.push('')
      continue
    }
    if (line.startsWith('#')) continue
    const stripped = raw.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim()
    if (line && !stripped) continue // línea solo de acordes
    out.push(stripped)
  }
  const { sections, arrangementNames: names } = parseSongText(out.join('\n'))
  if (sections.length === 0) throw new Error('El archivo ChordPro no contiene letra.')
  return { ...draft, sections, arrangement: arrangementFromNames(sections, names) }
}

/* ---------------------------------------------------------- ProPresenter 6 */

/** Convierte RTF sencillo a texto plano. */
export function rtfToText(rtf: string): string {
  let out = ''
  let i = 0
  const skipStack: boolean[] = []
  let skip = false
  let ucSkip = 1
  const n = rtf.length
  while (i < n) {
    const c = rtf[i]
    if (c === '{') {
      skipStack.push(skip)
      i++
      // Grupos de destino que no son texto
      const m = /^\\(\*|fonttbl|colortbl|stylesheet|info|pict|expandedcolortbl|listtable|listoverridetable|header|footer)\b/.exec(rtf.slice(i, i + 25))
      if (m) skip = true
      continue
    }
    if (c === '}') {
      skip = skipStack.pop() ?? false
      i++
      continue
    }
    if (c === '\\') {
      const next = rtf[i + 1]
      if (next === '\\' || next === '{' || next === '}') {
        if (!skip) out += next
        i += 2
        continue
      }
      if (next === "'") {
        if (!skip) out += String.fromCharCode(parseInt(rtf.substr(i + 2, 2), 16))
        i += 4
        continue
      }
      if (next === '\n' || next === '\r') {
        if (!skip) out += '\n'
        i += 2
        continue
      }
      const m = /^\\([a-z]+)(-?\d+)? ?/i.exec(rtf.slice(i, i + 40))
      if (!m) {
        i += 2
        continue
      }
      const word = m[1]
      const param = m[2]
      i += m[0].length
      if (skip) continue
      if (word === 'par' || word === 'line' || word === 'sect') out += '\n'
      else if (word === 'tab') out += '\t'
      else if (word === 'uc') ucSkip = parseInt(param ?? '1', 10)
      else if (word === 'u') {
        let code = parseInt(param ?? '0', 10)
        if (code < 0) code += 65536
        out += safeChar(code)
        i += ucSkip // carácter alternativo
      }
      continue
    }
    if (c === '\r' || c === '\n') {
      i++
      continue
    }
    if (!skip) out += c
    i++
  }
  return tidyText(out)
}

function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '')
  if (typeof Buffer !== 'undefined') return Buffer.from(clean, 'base64').toString('utf8')
  const bin = atob(clean)
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function parsePro6(xml: string, fallbackTitle: string): SongDraft {
  const text = stripBom(xml)
  if (!/<RVPresentationDocument\b/i.test(text)) throw new Error('No es un archivo de ProPresenter 6.')
  const attr = (name: string): string => decodeXmlEntities(new RegExp(`\\b${name}="([^"]*)"`).exec(text)?.[1] ?? '').trim()
  const draft: SongDraft = {
    ...emptySong(attr('CCLISongTitle') || fallbackTitle),
    author: attr('CCLIArtistCredits') || attr('CCLIAuthor'),
    copyright: attr('CCLIPublisher'),
    ccli: attr('CCLISongNumber')
  }
  for (const g of text.matchAll(/<RVSlideGrouping\b([^>]*)>([\s\S]*?)<\/RVSlideGrouping>/gi)) {
    const name = decodeXmlEntities(/\bname="([^"]*)"/.exec(g[1])?.[1] ?? '').trim() || `Sección ${draft.sections.length + 1}`
    const slides: string[] = []
    for (const s of g[2].matchAll(/<RVDisplaySlide\b[\s\S]*?<\/RVDisplaySlide>/gi)) {
      const plain = [...s[0].matchAll(/<NSString\b[^>]*rvXMLIvarName="PlainText"[^>]*>([^<]*)<\/NSString>/gi)]
      const rtf = [...s[0].matchAll(/<NSString\b[^>]*rvXMLIvarName="RTFData"[^>]*>([^<]*)<\/NSString>/gi)]
      const legacy = [...s[0].matchAll(/\bRTFData="([^"]*)"/gi)]
      let slideText = ''
      try {
        if (plain.length) slideText = plain.map((m) => decodeBase64Utf8(m[1])).join('\n')
        else if (rtf.length) slideText = rtf.map((m) => rtfToText(decodeBase64Utf8(m[1]))).join('\n')
        else if (legacy.length) slideText = legacy.map((m) => rtfToText(decodeBase64Utf8(m[1]))).join('\n')
      } catch {
        slideText = ''
      }
      slideText = tidyText(slideText).replace(/\n\n+/g, '\n')
      if (slideText) slides.push(slideText)
    }
    if (slides.length) draft.sections.push({ id: `s${draft.sections.length + 1}`, name, text: slides.join('\n\n') })
  }
  if (draft.sections.length === 0) throw new Error('La presentación no contiene texto.')
  return draft
}

/* ---------------------------------------------------------------- detección */

export const SONG_EXTENSIONS = ['txt', 'xml', 'pro6', 'cho', 'chopro', 'chordpro', 'crd']

const CHORD_TOKEN_RE =
  /^(?:[A-G](?:#|b)?|Do|Re|Mi|Fa|Sol|La|Si)(?:m|maj|min|dim|aug|sus|add|M)?\d?(?:\/(?:[A-G](?:#|b)?|Do|Re|Mi|Fa|Sol|La|Si))?$/

/** Detecta si una línea está compuesta únicamente de acordes (ej. "G   D/F#   Em7   C"). */
export function isChordLine(line: string): boolean {
  const clean = line.replace(/[|()[\]\-–—.,/]+/g, (m) => (m === '/' ? '/' : ' ')).trim()
  if (!clean) return false
  const tokens = clean.split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return false
  let matches = 0
  for (const t of tokens) {
    if (CHORD_TOKEN_RE.test(t)) matches++
  }
  return matches / tokens.length >= 0.75
}

/**
 * Limpia letras traídas de la web o pegadas desde sitios de acordes:
 * - Detecta y separa líneas de acordes (opcionalmente los conserva en `chordsSheet` para músicos).
 * - Si no tiene etiquetas [Verso]/[Coro], detecta estrofas repetidas y las etiqueta automáticamente.
 */
export function autoStructureLyrics(
  raw: string,
  options: { stripChords?: boolean } = {}
): { text: string; chordsSheet: string; hasSections: boolean } {
  const stripChords = options.stripChords !== false
  const rawLines = stripBom(raw).replace(/\r\n?/g, '\n').split('\n')
  const kept: string[] = []
  let foundChords = false

  for (const line of rawLines) {
    if (isChordLine(line)) {
      foundChords = true
      if (!stripChords) kept.push(line)
      continue
    }
    // También quita acordes en línea estilo [G]Letra si se pidió limpiar acordes
    const cleaned = stripChords && !headerName(line) ? line.replace(/\[([A-G][#b]?[^\]]{0,8})\]/g, '') : line
    kept.push(cleaned)
  }

  const cleanedText = tidyText(kept.join('\n'))
  const chordsSheet = foundChords ? tidyText(rawLines.join('\n')) : ''
  const alreadyHasHeaders = cleanedText.split('\n').some((l) => headerName(l) !== null)
  if (alreadyHasHeaders || !cleanedText) {
    return { text: cleanedText, chordsSheet, hasSections: alreadyHasHeaders }
  }

  // Sin encabezados: divide por párrafos y detecta estrofas repetidas como [Coro]
  const blocks = cleanedText.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  if (blocks.length <= 1) {
    return { text: `[Verso 1]\n${cleanedText}`, chordsSheet, hasSections: false }
  }
  const freq = new Map<string, number>()
  const norm = (s: string): string => fold(s).replace(/[^a-z0-9]/g, '')
  for (const b of blocks) {
    const k = norm(b)
    freq.set(k, (freq.get(k) ?? 0) + 1)
  }
  const chorusKeys = new Set<string>()
  for (const [k, count] of freq) {
    if (count >= 2) chorusKeys.add(k)
  }
  const seenChorus = new Map<string, string>()
  let chorusCount = 0
  let verseCount = 0
  const out: string[] = []
  for (const b of blocks) {
    const k = norm(b)
    if (chorusKeys.has(k)) {
      let label = seenChorus.get(k)
      if (!label) {
        chorusCount++
        label = chorusCount === 1 ? 'Coro' : `Coro ${chorusCount}`
        seenChorus.set(k, label)
        out.push(`[${label}]\n${b}`)
      } else {
        out.push(`[${label}]`)
      }
    } else {
      verseCount++
      out.push(`[Verso ${verseCount}]\n${b}`)
    }
  }
  return { text: out.join('\n\n'), chordsSheet, hasSections: false }
}

export function parseSongFile(fileName: string, content: string): SongDraft {
  const ext = (fileName.split('.').pop() ?? '').toLowerCase()
  const title = fileName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Canción'
  const head = stripBom(content).slice(0, 4000)
  if (ext === 'pro6' || /<RVPresentationDocument\b/i.test(head)) return parsePro6(content, title)
  if (/<song\b/i.test(head)) return parseOpenLyrics(content, title)
  if (['cho', 'chopro', 'chordpro', 'crd'].includes(ext) || /^\s*\{\s*(title|t)\s*:/im.test(head)) {
    return parseChordPro(content, title)
  }
  if (ext === 'xml') throw new Error('Formato XML no reconocido (se espera OpenLyrics).')
  return parsePlainSong(content, title)
}
