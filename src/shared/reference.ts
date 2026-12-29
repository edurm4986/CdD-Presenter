import { findBook } from './books'

export interface Reference {
  book: number
  chapter: number
  /** null = capítulo completo */
  verseStart: number | null
  verseEnd: number | null
}

/**
 * Interpreta referencias como "Juan 3:16", "1 Co 13:4-7", "Salmos 23", "Jn 3.16".
 * Devuelve null si no se reconoce el libro o el formato.
 */
export function parseReference(input: string): Reference | null {
  const text = input.trim()
  if (!text) return null
  const m = /^(.*?)\s*(\d+)?(?:\s*[:.,]\s*(\d+)(?:\s*[-–—]\s*(\d+))?)?$/.exec(text)
  if (!m) return null
  const bookPart = m[1].trim()
  if (!bookPart) return null
  const book = findBook(bookPart)
  if (book === null) return null
  const chapter = m[2] ? parseInt(m[2], 10) : 1
  if (chapter < 1) return null
  if (m[3] === undefined) return { book, chapter, verseStart: null, verseEnd: null }
  const start = parseInt(m[3], 10)
  let end = m[4] !== undefined ? parseInt(m[4], 10) : start
  if (start < 1) return null
  if (end < start) end = start
  return { book, chapter, verseStart: start, verseEnd: end }
}
