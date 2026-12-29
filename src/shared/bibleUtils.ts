import { bookNameEs } from './books'
import type { Reference } from './reference'
import type { Bible, BibleBlock, BibleBook, VerseLine } from './types'

export function getBook(bible: Bible, n: number): BibleBook | undefined {
  return bible.books.find((b) => b.n === n)
}

/** Lista de versículos existentes (número + texto) de un capítulo. */
export function getChapterVerses(bible: Bible, book: number, chapter: number): VerseLine[] {
  const verses = getBook(bible, book)?.chapters[chapter - 1] ?? []
  const out: VerseLine[] = []
  verses.forEach((text, i) => {
    if (text) out.push({ n: i + 1, text })
  })
  return out
}

export function chapterCount(bible: Bible, book: number): number {
  return getBook(bible, book)?.chapters.length ?? 0
}

/** "Juan 3:16", "Juan 3:16-18" o "Juan 3:16, 18, 20-21" según los versículos dados. */
export function formatReference(book: number, chapter: number, verses: number[]): string {
  const base = `${bookNameEs(book)} ${chapter}`
  if (verses.length === 0) return base
  const sorted = [...new Set(verses)].sort((a, b) => a - b)
  const ranges: string[] = []
  let start = sorted[0]
  let prev = sorted[0]
  for (let i = 1; i <= sorted.length; i++) {
    const cur = sorted[i]
    if (cur === prev + 1) {
      prev = cur
      continue
    }
    ranges.push(start === prev ? `${start}` : `${start}-${prev}`)
    start = cur
    prev = cur
  }
  return `${base}:${ranges.join(', ')}`
}

export function buildBlock(
  bible: Bible,
  book: number,
  chapter: number,
  verseNumbers: number[]
): BibleBlock | null {
  const all = getChapterVerses(bible, book, chapter)
  const wanted = new Set(verseNumbers)
  const verses = all.filter((v) => wanted.has(v.n))
  if (verses.length === 0) return null
  return {
    reference: `${formatReference(book, chapter, verses.map((v) => v.n))} (${bible.abbreviation})`,
    verses
  }
}

/** Versículos que cubre una referencia (capítulo completo si no hay versículo). */
export function versesOfReference(bible: Bible, ref: Reference): number[] {
  const all = getChapterVerses(bible, ref.book, ref.chapter).map((v) => v.n)
  if (ref.verseStart === null) return all
  const end = ref.verseEnd ?? ref.verseStart
  return all.filter((n) => n >= ref.verseStart! && n <= end)
}

export interface SearchHit {
  book: number
  chapter: number
  verse: number
  text: string
}

function foldText(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** Búsqueda de texto sin distinguir acentos ni mayúsculas; todas las palabras deben aparecer. */
export function searchBible(bible: Bible, query: string, limit = 200): SearchHit[] {
  const words = foldText(query)
    .split(/\s+/)
    .filter((w) => w.length > 0)
  if (words.length === 0) return []
  const hits: SearchHit[] = []
  for (const book of bible.books) {
    for (let c = 0; c < book.chapters.length; c++) {
      const verses = book.chapters[c]
      for (let v = 0; v < verses.length; v++) {
        const text = verses[v]
        if (!text) continue
        const key = foldText(text)
        if (words.every((w) => key.includes(w))) {
          hits.push({ book: book.n, chapter: c + 1, verse: v + 1, text })
          if (hits.length >= limit) return hits
        }
      }
    }
  }
  return hits
}
