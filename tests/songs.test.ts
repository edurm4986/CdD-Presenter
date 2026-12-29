import { describe, expect, it } from 'vitest'
import {
  arrangementFromNames,
  autoStructureLyrics,
  buildSlides,
  headerName,
  isChordLine,
  parseChordPro,
  parseOpenLyrics,
  parsePlainSong,
  parsePro6,
  parseSongFile,
  parseSongText,
  rtfToText,
  shortLabel,
  songToText,
  splitSlides,
  toOpenLyrics
} from '@shared/songs'
import { parseBibleFiles, parseDelimitedBible, parseRefLinesBible, splitDelimited } from '@shared/importers'
import { formatDuration, parseDuration, timerValue } from '@shared/timers'
import { bookDivision } from '@shared/books'
import { parseRichText, stripRichTags, wrapRichText } from '@shared/richText'
import type { Song, TimerState } from '@shared/types'

const LETRA = `[Verso 1]
Línea uno
Línea dos

Línea tres

Coro:
Santo, santo
Santo es el Señor

[Verso 2]
Otra estrofa

[Coro]
`

describe('canciones: texto', () => {
  it('reconoce encabezados en español e inglés', () => {
    expect(headerName('[Puente]')).toBe('Puente')
    expect(headerName('Coro:')).toBe('Coro')
    expect(headerName('verso 2')).toBe('Verso 2')
    expect(headerName('Pre-Coro')).toBe('Pre-Coro')
    expect(headerName('Chorus')).toBe('Chorus')
    expect(headerName('Coro de alegría que no termina nunca')).toBeNull()
    expect(headerName('Santo, santo')).toBeNull()
  })

  it('divide secciones y detecta repeticiones', () => {
    const r = parseSongText(LETRA)
    expect(r.sections.map((s) => s.name)).toEqual(['Verso 1', 'Coro', 'Verso 2'])
    expect(r.sections[0].text).toBe('Línea uno\nLínea dos\n\nLínea tres')
    expect(r.arrangementNames).toEqual(['Verso 1', 'Coro', 'Verso 2', 'Coro'])
  })

  it('sin encabezados crea una sección "Letra"', () => {
    const r = parseSongText('a\nb\n\nc')
    expect(r.sections).toEqual([{ id: 's1', name: 'Letra', text: 'a\nb\n\nc' }])
    expect(r.arrangementNames).toEqual([])
  })

  it('renombra encabezados duplicados con texto', () => {
    const r = parseSongText('[Coro]\nuno\n[Coro]\ndos')
    expect(r.sections.map((s) => s.name)).toEqual(['Coro', 'Coro (2)'])
  })

  it('genera diapositivas respetando el orden y el máximo de líneas', () => {
    const r = parseSongText(LETRA)
    const song = { sections: r.sections, arrangement: arrangementFromNames(r.sections, r.arrangementNames) }
    const slides = buildSlides(song, 4)
    expect(slides.map((s) => s.label)).toEqual(['Verso 1', 'Verso 1', 'Coro', 'Verso 2', 'Coro'])
    expect(new Set(slides.map((s) => s.key)).size).toBe(slides.length)
    expect(splitSlides('1\n2\n3\n4\n5', 2)).toEqual(['1\n2', '3\n4', '5'])
    expect(slides[2].color).not.toBe(slides[0].color)
  })

  it('ida y vuelta texto <-> secciones', () => {
    const r = parseSongText(LETRA)
    const again = parseSongText(songToText({ sections: r.sections }))
    expect(again.sections).toEqual(r.sections)
  })

  it('abreviaturas', () => {
    expect(shortLabel('Verso 2')).toBe('V2')
    expect(shortLabel('Coro')).toBe('C')
    expect(shortLabel('Precoro')).toBe('PC')
  })
})

describe('canciones: formatos', () => {
  it('OpenLyrics ida y vuelta', () => {
    const xml = `<?xml version="1.0"?><song xmlns="http://openlyrics.info/namespace/2009/song"><properties>
      <titles><title>Sublime Gracia &amp; Amor</title></titles><authors><author>John Newton</author></authors>
      <verseOrder>v1 c v2 c</verseOrder></properties><lyrics>
      <verse name="v1"><lines>Sublime gracia<br/>del <chord name="G"/>Señor</lines><lines>Segunda</lines></verse>
      <verse name="c"><lines>Coro aquí</lines></verse>
      <verse name="v2"><lines>Otra</lines></verse></lyrics></song>`
    const d = parseOpenLyrics(xml)
    expect(d.title).toBe('Sublime Gracia & Amor')
    expect(d.author).toBe('John Newton')
    expect(d.sections.map((s) => s.name)).toEqual(['Verso 1', 'Coro', 'Verso 2'])
    expect(d.sections[0].text).toBe('Sublime gracia\ndel Señor\n\nSegunda')
    expect(d.arrangement).toEqual(['s1', 's2', 's3', 's2'])

    const song: Song = { ...d, id: 'x', createdAt: 0, updatedAt: 0 }
    const back = parseOpenLyrics(toOpenLyrics(song))
    expect(back.sections).toEqual(d.sections)
    expect(back.arrangement).toEqual(d.arrangement)
    expect(back.title).toBe(d.title)
  })

  it('ChordPro quita acordes y usa directivas', () => {
    const d = parseChordPro(
      `{title: Cuán grande es Él}\n{artist: Hine}\n{soc}\n[G]Cuán grande es [C]Él\n[D] [G]\n{eoc}\n{c: Verso 2}\nMi corazón`,
      'x'
    )
    expect(d.title).toBe('Cuán grande es Él')
    expect(d.author).toBe('Hine')
    expect(d.sections).toEqual([
      { id: 's1', name: 'Coro', text: 'Cuán grande es Él' },
      { id: 's2', name: 'Verso 2', text: 'Mi corazón' }
    ])
  })

  it('ProPresenter 6 con PlainText y RTF', () => {
    const b64 = (s: string): string => Buffer.from(s, 'utf8').toString('base64')
    const rtf = '{\\rtf1\\ansi{\\fonttbl\\f0 Arial;}{\\colortbl;\\red255\\green255\\blue255;}\\f0 Canci\\u243 ?n de\\par prueba}'
    const xml = `<RVPresentationDocument CCLISongTitle="Mi canción" CCLIArtistCredits="Autor">
      <RVSlideGrouping name="Verse 1"><RVDisplaySlide><NSString rvXMLIvarName="PlainText">${b64('Hola\nmundo')}</NSString></RVDisplaySlide></RVSlideGrouping>
      <RVSlideGrouping name="Chorus"><RVDisplaySlide><NSString rvXMLIvarName="RTFData">${b64(rtf)}</NSString></RVDisplaySlide></RVSlideGrouping>
    </RVPresentationDocument>`
    const d = parsePro6(xml, 'x')
    expect(d.title).toBe('Mi canción')
    expect(d.sections).toEqual([
      { id: 's1', name: 'Verse 1', text: 'Hola\nmundo' },
      { id: 's2', name: 'Chorus', text: 'Canción de\nprueba' }
    ])
    expect(rtfToText('{\\rtf1 a\\line b}')).toBe('a\nb')
  })

  it('detecta el formato por extensión y contenido', () => {
    expect(parseSongFile('Mi_Canción.txt', 'hola').title).toBe('Mi Canción')
    expect(parseSongFile('a.cho', '{t: Hola}\nletra').title).toBe('Hola')
    expect(() => parseSongFile('a.xml', '<foo/>')).toThrow(/OpenLyrics/)
    expect(() => parsePlainSong('   \n ', 'x')).toThrow()
  })
})

describe('Biblias: formatos fáciles', () => {
  it('CSV con comillas, encabezado y nombres de libro', () => {
    const csv = 'libro,capitulo,versiculo,texto\nJuan,3,16,"Porque de tal manera, amó Dios"\n43,3,17,"Dijo ""hola"""\n'
    const b = parseDelimitedBible(csv, 'Mi Biblia')
    expect(b.books[0].n).toBe(43)
    expect(b.books[0].chapters[2][15]).toBe('Porque de tal manera, amó Dios')
    expect(b.books[0].chapters[2][16]).toBe('Dijo "hola"')
    expect(splitDelimited('a;"b;c";d', ';')).toEqual(['a', 'b;c', 'd'])
  })

  it('TSV y líneas con referencia', () => {
    const tsv = 'Génesis\t1\t1\tEn el principio\n'
    expect(parseBibleFiles([{ name: 'x.tsv', content: tsv }]).books[0].chapters[0][0]).toBe('En el principio')
    const txt = 'Juan 3:16 Porque de tal manera\n1 Juan 1:1 Lo que era desde el principio\n'
    const b = parseBibleFiles([{ name: 'facil.txt', content: txt }])
    expect(b.books.map((x) => x.n)).toEqual([43, 62])
    expect(() => parseRefLinesBible('hola\nmundo', 'x')).toThrow()
  })
})

describe('temporizadores', () => {
  const base: TimerState = {
    id: 't',
    name: 'T',
    mode: 'countdown',
    seconds: 300,
    target: '10:00',
    running: true,
    startedAt: 1000,
    accumulated: 0
  }
  it('cuenta regresiva, pausa y tiempo transcurrido', () => {
    expect(timerValue(base, 1000)).toBe(300000)
    expect(timerValue(base, 61000)).toBe(240000)
    expect(timerValue({ ...base, running: false, accumulated: 10000 }, 999999)).toBe(290000)
    expect(timerValue({ ...base, mode: 'elapsed' }, 11000)).toBe(10000)
  })
  it('formatos', () => {
    expect(formatDuration(300000)).toBe('5:00')
    expect(formatDuration(3723000)).toBe('1:02:03')
    expect(formatDuration(-61000)).toBe('-1:01')
    expect(formatDuration(0)).toBe('0:00')
    expect(parseDuration('5:30')).toBe(330)
    expect(parseDuration('10')).toBe(600)
    expect(parseDuration('1:75')).toBeNull()
  })
})

describe('web lyrics y colores de Biblia', () => {
  it('detecta líneas de acordes americanos y latinos', () => {
    expect(isChordLine('G   D/F#   Em7   C')).toBe(true)
    expect(isChordLine('Sol  Re  Mim  Do')).toBe(true)
    expect(isChordLine('Sublime gracia del Señor')).toBe(false)
  })

  it('limpia acordes y detecta estrofas repetidas como Coro', () => {
    const raw = `G        C\nLínea verso uno\n\nEm   D\nCoro repetido\n\nG        C\nLínea verso dos\n\nEm   D\nCoro repetido`
    const res = autoStructureLyrics(raw, { stripChords: true })
    expect(res.chordsSheet).toContain('G        C')
    expect(res.text).toContain('[Verso 1]')
    expect(res.text).toContain('[Coro]')
    expect(res.text).toContain('[Verso 2]')
    expect(res.text).not.toContain('Em   D')
  })

  it('clasifica libros bíblicos por división y color', () => {
    expect(bookDivision(1).name).toBe('Pentateuco')
    expect(bookDivision(19).name).toBe('Poéticos')
    expect(bookDivision(43).name).toBe('Evangelios')
    expect(bookDivision(66).name).toBe('Profético')
  })

  it('parsea, envuelve y limpia texto enriquecido combinado (estilo Holyrics)', () => {
    const wrapped = wrapRichText('JUDÁ', { color: 'transparent', stroke: '#ef4444', glow: '#ef4444', bold: true })
    const line = `LEÓN DE ${wrapped}`
    expect(stripRichTags(line)).toBe('LEÓN DE JUDÁ')
    const spans = parseRichText(line)
    expect(spans).toHaveLength(2)
    expect(spans[0]).toEqual({ text: 'LEÓN DE ' })
    expect(spans[1].text).toBe('JUDÁ')
    expect(spans[1].style).toEqual({ color: 'transparent', stroke: '#ef4444', glow: '#ef4444', bold: true })
  })
})
