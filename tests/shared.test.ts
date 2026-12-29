import { describe, expect, it } from 'vitest'
import { BOOKS, findBook } from '@shared/books'
import { parseReference } from '@shared/reference'
import {
  parseBibleFiles,
  parseJsonBible,
  parseOsis,
  parseUsfmFiles,
  parseZefania
} from '@shared/importers'
import { buildBlock, formatReference, searchBible } from '@shared/bibleUtils'
import type { Bible } from '@shared/types'

describe('libros', () => {
  it('tiene 66 libros con números consecutivos', () => {
    expect(BOOKS).toHaveLength(66)
    BOOKS.forEach((b, i) => expect(b.n).toBe(i + 1))
  })
  it('reconoce nombres, abreviaturas y ordinales', () => {
    expect(findBook('Juan')).toBe(43)
    expect(findBook('Génesis')).toBe(1)
    expect(findBook('1 Co')).toBe(46)
    expect(findBook('I Corintios')).toBe(46)
    expect(findBook('Primera de Juan')).toBe(62)
    expect(findBook('2 Jn')).toBe(63)
    expect(findBook('Isaías')).toBe(23)
    expect(findBook('Sal')).toBe(19)
    expect(findBook('Apoc')).toBe(66)
    expect(findBook('Revelation')).toBe(66)
    expect(findBook('xyz')).toBeNull()
  })
})

describe('referencias', () => {
  it('versículo simple', () => {
    expect(parseReference('Juan 3:16')).toEqual({ book: 43, chapter: 3, verseStart: 16, verseEnd: 16 })
  })
  it('rango y punto como separador', () => {
    expect(parseReference('1 Co 13:4-7')).toEqual({ book: 46, chapter: 13, verseStart: 4, verseEnd: 7 })
    expect(parseReference('jn 3.16')).toEqual({ book: 43, chapter: 3, verseStart: 16, verseEnd: 16 })
  })
  it('capítulo completo y libro solo', () => {
    expect(parseReference('Salmos 23')).toEqual({ book: 19, chapter: 23, verseStart: null, verseEnd: null })
    expect(parseReference('Rut')).toEqual({ book: 8, chapter: 1, verseStart: null, verseEnd: null })
    expect(parseReference('1 Juan')).toEqual({ book: 62, chapter: 1, verseStart: null, verseEnd: null })
  })
  it('rechaza entradas inválidas', () => {
    expect(parseReference('')).toBeNull()
    expect(parseReference('hola mundo 3:1')).toBeNull()
    expect(parseReference('3:16')).toBeNull()
  })
})

const ZEFANIA = `<?xml version="1.0" encoding="UTF-8"?>
<XMLBIBLE biblename="Prueba">
 <INFORMATION><title>Biblia de Prueba</title><language>spa</language></INFORMATION>
 <BIBLEBOOK bnumber="43" bname="John">
  <CHAPTER cnumber="3">
   <VERS vnumber="16">Porque de tal manera amó Dios al mundo</VERS>
   <VERS vnumber="17">Porque no envió Dios a su Hijo <NOTE>nota</NOTE> al mundo</VERS>
  </CHAPTER>
 </BIBLEBOOK>
</XMLBIBLE>`

describe('importadores', () => {
  it('Zefania', () => {
    const b = parseZefania(ZEFANIA)
    expect(b.name).toBe('Prueba')
    expect(b.books[0].n).toBe(43)
    expect(b.books[0].chapters[2][15]).toBe('Porque de tal manera amó Dios al mundo')
    expect(b.books[0].chapters[2][16]).toContain('Hijo')
  })

  it('OSIS (contenedor y milestone)', () => {
    const container = `<osis><osisText><title>Test</title><div type="book" osisID="John"><chapter osisID="John.1">
      <verse osisID="John.1.1">En el principio era el Verbo</verse></chapter></div></osisText></osis>`
    expect(parseOsis(container).books[0].chapters[0][0]).toBe('En el principio era el Verbo')
    const milestone = `<osis><osisText><div type="book" osisID="Gen"><chapter osisID="Gen.1">
      <verse osisID="Gen.1.1" sID="Gen.1.1"/>En el principio<verse eID="Gen.1.1"/>
      <verse osisID="Gen.1.2" sID="Gen.1.2"/>La tierra estaba desordenada<verse eID="Gen.1.2"/></chapter></div></osisText></osis>`
    const b = parseOsis(milestone)
    expect(b.books[0].n).toBe(1)
    expect(b.books[0].chapters[0]).toEqual(['En el principio', 'La tierra estaba desordenada'])
  })

  it('USFM', () => {
    const usfm = `\\id JHN Evangelio
\\c 3
\\p
\\v 16 Porque de tal manera \\nd amó\\nd* Dios
\\q1 al mundo
\\v 17 Porque no envió\\f + \\ft nota\\f* Dios
`
    const b = parseUsfmFiles([{ name: 'JHN.usfm', content: usfm }], 'Prueba')
    expect(b.books[0].n).toBe(43)
    expect(b.books[0].chapters[2][15]).toBe('Porque de tal manera amó Dios al mundo')
    expect(b.books[0].chapters[2][16]).toBe('Porque no envió Dios')
  })

  it('JSON (scrollmapper y array simple)', () => {
    const sm = JSON.stringify({
      translation: 'KJV: King James Version',
      books: [{ name: 'Genesis', chapters: [{ chapter: 1, verses: [{ verse: 1, text: 'In the beginning {H7225}' }] }] }]
    })
    const a = parseJsonBible(sm)
    expect(a.abbreviation).toBe('KJV')
    expect(a.name).toBe('King James Version')
    expect(a.books[0].chapters[0][0]).toBe('In the beginning')
    const simple = JSON.stringify([{ name: 'Juan', chapters: [['a', 'b']] }])
    expect(parseJsonBible('\ufeff' + simple).books[0]).toEqual({ n: 43, chapters: [['a', 'b']] })
  })

  it('rechaza archivos vacíos o inválidos', () => {
    expect(() => parseJsonBible('no es json')).toThrow()
    expect(() => parseJsonBible('{"books":[]}')).toThrow(/versículos/)
    expect(() => parseBibleFiles([{ name: 'x.bin', content: 'hola' }])).toThrow(/Formato/)
  })

  it('detecta el formato automáticamente (Zefania y Quelea/OpenSong .xml/.xmm)', () => {
    expect(parseBibleFiles([{ name: 'a.xml', content: ZEFANIA }]).books[0].n).toBe(43)
    const opensong = `<?xml version="1.0" encoding="iso-8859-1"?><bible><b n="Génesis"><c n="1"><v n="1">En el principio creó Dios</v></c></b><b n="Juan"><c n="3"><v n="16">Porque de tal manera amó Dios</v></c></b></bible>`
    const b = parseBibleFiles([{ name: 'RV1960.xmm', content: opensong }])
    expect(b.name).toBe('RV1960')
    expect(b.books.map((x) => x.n)).toEqual([1, 43])
    expect(b.books[1].chapters[2][15]).toBe('Porque de tal manera amó Dios')
  })
})

describe('utilidades', () => {
  const bible: Bible = {
    id: 't',
    name: 'T',
    abbreviation: 'T',
    language: 'es',
    books: [{ n: 43, chapters: [[], [], ['uno', 'Dos ÁRBOL', '', 'cuatro']] }]
  }
  it('formatea referencias con rangos', () => {
    expect(formatReference(43, 3, [16])).toBe('Juan 3:16')
    expect(formatReference(43, 3, [18, 16, 17, 20])).toBe('Juan 3:16-18, 20')
  })
  it('arma bloques ignorando versículos vacíos', () => {
    const blk = buildBlock(bible, 43, 3, [1, 2, 3])!
    expect(blk.verses.map((v) => v.n)).toEqual([1, 2])
    expect(blk.reference).toBe('Juan 3:1-2 (T)')
    expect(buildBlock(bible, 43, 3, [3])).toBeNull()
  })
  it('busca sin acentos ni mayúsculas', () => {
    expect(searchBible(bible, 'arbol').map((h) => h.verse)).toEqual([2])
  })
})
