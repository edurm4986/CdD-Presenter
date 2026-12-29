import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { bookDivision, bookNameEs } from '@shared/books'
import { parseReference } from '@shared/reference'
import {
  buildBlock,
  chapterCount,
  formatReference,
  getChapterVerses,
  searchBible,
  versesOfReference,
  type SearchHit
} from '@shared/bibleUtils'
import type { Bible, BibleBlock, BibleInfo } from '@shared/types'
import { loadBible } from './bibleCache'

interface Props {
  bibles: BibleInfo[]
  /** Se incrementa cuando una Biblia se reinstala/elimina para forzar recarga. */
  rev: number
  onStage: (blocks: BibleBlock[]) => void
  onProject: (blocks: BibleBlock[]) => void
  onAddToPlaylist?: (title: string, blocks: BibleBlock[]) => void
  notify: (msg: string, kind?: 'error' | 'ok') => void
  goLibrary: () => void
}

const SEL_KEY = 'cdd.bibleSel.v1'

function loadSel(): { primary: string; secondary: string } {
  try {
    const v = JSON.parse(localStorage.getItem(SEL_KEY) ?? '{}')
    return { primary: String(v.primary ?? ''), secondary: String(v.secondary ?? '') }
  } catch {
    return { primary: '', secondary: '' }
  }
}

function buildAll(
  primary: Bible | null,
  secondary: Bible | null,
  book: number,
  chapter: number,
  selected: number[]
): BibleBlock[] {
  if (!primary || selected.length === 0) return []
  const out: BibleBlock[] = []
  const a = buildBlock(primary, book, chapter, selected)
  if (a) out.push(a)
  if (secondary) {
    const b = buildBlock(secondary, book, chapter, selected)
    if (b) out.push(b)
  }
  return out
}

function neighborChapter(bible: Bible, book: number, chapter: number, dir: 1 | -1): { book: number; chapter: number } | null {
  let bi = bible.books.findIndex((b) => b.n === book)
  if (bi < 0) return null
  let c = chapter + dir
  for (;;) {
    const bk = bible.books[bi]
    if (!bk) return null
    if (c < 1) {
      bi--
      if (bi < 0) return null
      c = bible.books[bi].chapters.length
      continue
    }
    if (c > bk.chapters.length) {
      bi++
      if (bi >= bible.books.length) return null
      c = 1
      continue
    }
    if (bk.chapters[c - 1].some(Boolean)) return { book: bk.n, chapter: c }
    c += dir
  }
}

export function BibleTab({ bibles, rev, onStage, onProject, onAddToPlaylist, notify, goLibrary }: Props): JSX.Element {
  const [primaryId, setPrimaryId] = useState(() => loadSel().primary)
  const [secondaryId, setSecondaryId] = useState(() => loadSel().secondary)
  const [primary, setPrimary] = useState<Bible | null>(null)
  const [secondary, setSecondary] = useState<Bible | null>(null)
  const [book, setBook] = useState(43)
  const [chapter, setChapter] = useState(1)
  const [selected, setSelected] = useState<number[]>([])
  const anchor = useRef<number | null>(null)
  const [refInput, setRefInput] = useState('')
  const [refError, setRefError] = useState('')
  const [mode, setMode] = useState<'browse' | 'search'>('browse')
  const [testament, setTestament] = useState<'all' | 'AT' | 'NT'>('all')
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)

  // Elige Biblias por defecto cuando cambia la lista instalada.
  useEffect(() => {
    if (bibles.length === 0) return
    if (!bibles.some((b) => b.id === primaryId)) {
      setPrimaryId((bibles.find((b) => b.language.startsWith('es')) ?? bibles[0]).id)
    }
    if (secondaryId && !bibles.some((b) => b.id === secondaryId)) setSecondaryId('')
  }, [bibles, primaryId, secondaryId])

  useEffect(() => {
    try {
      localStorage.setItem(SEL_KEY, JSON.stringify({ primary: primaryId, secondary: secondaryId }))
    } catch {
      /* sin almacenamiento disponible */
    }
  }, [primaryId, secondaryId])

  // Carga de las Biblias elegidas.
  useEffect(() => {
    let alive = true
    if (!primaryId || !bibles.some((b) => b.id === primaryId)) {
      setPrimary(null)
      return
    }
    loadBible(primaryId)
      .then((b) => alive && setPrimary(b))
      .catch((e) => alive && notify(`No se pudo abrir la Biblia: ${e instanceof Error ? e.message : e}`, 'error'))
    return () => {
      alive = false
    }
  }, [primaryId, bibles, rev, notify])

  useEffect(() => {
    let alive = true
    if (!secondaryId || !bibles.some((b) => b.id === secondaryId)) {
      setSecondary(null)
      return
    }
    loadBible(secondaryId)
      .then((b) => alive && setSecondary(b))
      .catch((e) => alive && notify(`No se pudo abrir la Biblia: ${e instanceof Error ? e.message : e}`, 'error'))
    return () => {
      alive = false
    }
  }, [secondaryId, bibles, rev, notify])

  // Si el libro actual no existe en la Biblia principal, pasa al primero disponible.
  useEffect(() => {
    if (primary && !primary.books.some((b) => b.n === book)) {
      setBook(primary.books[0]?.n ?? 1)
      setChapter(1)
      setSelected([])
    }
  }, [primary, book])

  const verses = useMemo(() => (primary ? getChapterVerses(primary, book, chapter) : []), [primary, book, chapter])
  const chapters = primary ? chapterCount(primary, book) : 0

  // Vista previa en preparación
  useEffect(() => {
    onStage(buildAll(primary, secondary, book, chapter, selected))
  }, [primary, secondary, book, chapter, selected, onStage])

  const select = useCallback((n: number, e?: MouseEvent) => {
    setSelected((cur) => {
      if (e && (e.ctrlKey || e.metaKey)) {
        anchor.current = n
        return cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n].sort((a, b) => a - b)
      }
      if (e && e.shiftKey && anchor.current !== null) {
        const [lo, hi] = [Math.min(anchor.current, n), Math.max(anchor.current, n)]
        return verses.map((v) => v.n).filter((x) => x >= lo && x <= hi)
      }
      anchor.current = n
      return [n]
    })
  }, [verses])

  const project = useCallback(
    (b: number, c: number, sel: number[]) => {
      const blocks = buildAll(primary, secondary, b, c, sel)
      if (blocks.length === 0) {
        notify('Selecciona al menos un versículo para proyectar.', 'error')
        return
      }
      onProject(blocks)
    },
    [primary, secondary, onProject, notify]
  )

  const goTo = (b: number, c: number, sel: number[], andProject: boolean): void => {
    setBook(b)
    setChapter(c)
    setSelected(sel)
    anchor.current = sel[0] ?? null
    if (andProject) project(b, c, sel)
  }

  const submitRef = (andProject: boolean): void => {
    setRefError('')
    if (!primary) {
      setRefError('Primero instala una Biblia.')
      return
    }
    const ref = parseReference(refInput)
    if (!ref) {
      setRefError('Referencia no reconocida. Ejemplo: Juan 3:16')
      return
    }
    if (!primary.books.some((b) => b.n === ref.book)) {
      setRefError(`${bookNameEs(ref.book)} no está en esta Biblia.`)
      return
    }
    if (ref.chapter > chapterCount(primary, ref.book) || getChapterVerses(primary, ref.book, ref.chapter).length === 0) {
      setRefError(`${bookNameEs(ref.book)} no tiene el capítulo ${ref.chapter}.`)
      return
    }
    const list = ref.verseStart === null ? [] : versesOfReference(primary, ref)
    if (ref.verseStart !== null && list.length === 0) {
      setRefError(`El versículo ${ref.verseStart} no existe en ${bookNameEs(ref.book)} ${ref.chapter}.`)
      return
    }
    setMode('browse')
    goTo(ref.book, ref.chapter, list, andProject && list.length > 0)
    if (andProject && list.length === 0) notify('Indica también el versículo para proyectar.', 'error')
  }

  const onRefKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') submitRef(e.ctrlKey || e.metaKey)
  }

  const step = (dir: 1 | -1): void => {
    if (!primary) return
    const nums = verses.map((v) => v.n)
    if (nums.length === 0) return
    let b = book
    let c = chapter
    let n: number
    if (selected.length === 0) {
      n = dir > 0 ? nums[0] : nums[nums.length - 1]
    } else {
      const cur = dir > 0 ? Math.max(...selected) : Math.min(...selected)
      const idx = nums.indexOf(cur) + dir
      if (idx >= 0 && idx < nums.length) {
        n = nums[idx]
      } else {
        const nb = neighborChapter(primary, book, chapter, dir)
        if (!nb) {
          notify(dir > 0 ? 'Es el último versículo de la Biblia.' : 'Es el primer versículo de la Biblia.')
          return
        }
        b = nb.book
        c = nb.chapter
        const list = getChapterVerses(primary, b, c).map((v) => v.n)
        n = dir > 0 ? list[0] : list[list.length - 1]
      }
    }
    goTo(b, c, [n], true)
  }

  const runSearch = (): void => {
    if (!primary) return
    if (!query.trim()) {
      setHits(null)
      return
    }
    setHits(searchBible(primary, query, 300))
  }

  if (bibles.length === 0) {
    return (
      <div className="empty-state">
        <h2>Aún no hay Biblias instaladas</h2>
        <p>Descarga una Biblia gratuita (Reina-Valera, KJV…) o importa tus propios archivos.</p>
        <button className="btn primary" onClick={goLibrary}>
          Ir a Biblias
        </button>
      </div>
    )
  }

  const availableBooks = primary?.books ?? []

  return (
    <div className="bible-tab">
      <div className="row gap">
        <label className="field">
          <span>Biblia principal</span>
          <select value={primaryId} onChange={(e) => setPrimaryId(e.target.value)}>
            {bibles.map((b) => (
              <option key={b.id} value={b.id}>
                {b.abbreviation} — {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Segunda versión (opcional)</span>
          <select value={secondaryId} onChange={(e) => setSecondaryId(e.target.value)}>
            <option value="">Ninguna</option>
            {bibles
              .filter((b) => b.id !== primaryId)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.abbreviation} — {b.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field grow">
          <span>Ir a referencia (Enter = ir, Ctrl+Enter = ir y proyectar)</span>
          <div className="row">
            <input
              className={refError ? 'invalid' : ''}
              value={refInput}
              placeholder="Juan 3:16   ·   1 Co 13:4-7   ·   Salmos 23"
              onChange={(e) => setRefInput(e.target.value)}
              onKeyDown={onRefKey}
            />
            <button className="btn" onClick={() => submitRef(false)}>
              Ir
            </button>
          </div>
          {refError && <small className="error-text">{refError}</small>}
        </label>
      </div>

      <div className="row gap between">
        <div className="segmented">
          <button className={mode === 'browse' ? 'active' : ''} onClick={() => setMode('browse')}>
            Navegar
          </button>
          <button className={mode === 'search' ? 'active' : ''} onClick={() => setMode('search')}>
            Buscar texto
          </button>
        </div>
        <div className="row gap">
          <button className="btn" onClick={() => step(-1)} title="Versículo anterior (proyecta)">
            ◀ Anterior
          </button>
          <button className="btn" onClick={() => step(1)} title="Versículo siguiente (proyecta)">
            Siguiente ▶
          </button>
          {onAddToPlaylist && (
            <button
              className="btn accent-outline"
              disabled={selected.length === 0}
              onClick={() => {
                const blocks = buildAll(primary, secondary, book, chapter, selected)
                if (blocks.length > 0) onAddToPlaylist(blocks[0].reference, blocks)
              }}
              title="Precargar estos versículos en el programa del servicio"
            >
              + Al programa
            </button>
          )}
          <button
            className="btn primary"
            disabled={selected.length === 0}
            onClick={() => project(book, chapter, selected)}
          >
            Proyectar{selected.length > 0 ? `: ${formatReference(book, chapter, selected)}` : ''}
          </button>
        </div>
      </div>

      {mode === 'browse' ? (
        <div className="columns">
          <div className="col books">
            <div className="row between" style={{ marginBottom: 6 }}>
              <h4 style={{ margin: 0 }}>Libros</h4>
              <div className="segmented">
                {(
                  [
                    ['all', 'Todos'],
                    ['AT', 'AT'],
                    ['NT', 'NT']
                  ] as const
                ).map(([t, label]) => (
                  <button
                    key={t}
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                    className={testament === t ? 'active' : ''}
                    onClick={() => setTestament(t)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="list">
              {(() => {
                let lastDivId = ''
                return availableBooks
                  .filter((b) => testament === 'all' || bookDivision(b.n).testament === testament)
                  .map((b) => {
                    const div = bookDivision(b.n)
                    const showHeader = div.id !== lastDivId
                    lastDivId = div.id
                    return (
                      <div key={b.n}>
                        {showHeader && (
                          <div className="book-div-header" style={{ color: div.color }}>
                            {div.name}
                          </div>
                        )}
                        <button
                          className={`item book-item ${b.n === book ? 'active' : ''}`}
                          style={{ borderLeftColor: div.color }}
                          onClick={() => goTo(b.n, 1, [], false)}
                        >
                          {bookNameEs(b.n)}
                        </button>
                      </div>
                    )
                  })
              })()}
            </div>
          </div>
          <div className="col chapters">
            <h4>Capítulos</h4>
            <div className="grid">
              {Array.from({ length: chapters }, (_, i) => i + 1).map((c) => (
                <button
                  key={c}
                  className={`cell ${c === chapter ? 'active' : ''}`}
                  onClick={() => goTo(book, c, [], false)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="col verses">
            <h4>
              {bookNameEs(book)} {chapter}
              <small> — clic: seleccionar · Ctrl/Mayús: varios · doble clic: proyectar</small>
            </h4>
            <div className="list">
              {verses.map((v) => (
                <div
                  key={v.n}
                  className={`verse ${selected.includes(v.n) ? 'active' : ''}`}
                  onClick={(e) => select(v.n, e)}
                  onDoubleClick={() => {
                    setSelected([v.n])
                    anchor.current = v.n
                    project(book, chapter, [v.n])
                  }}
                >
                  <b>{v.n}</b>
                  <span>{v.text}</span>
                </div>
              ))}
              {primary && verses.length === 0 && <p className="muted">Este capítulo no tiene texto en esta Biblia.</p>}
            </div>
          </div>
        </div>
      ) : (
        <div className="search">
          <div className="row">
            <input
              value={query}
              placeholder="Palabras a buscar en la Biblia principal…"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch()}
            />
            <button className="btn primary" onClick={runSearch}>
              Buscar
            </button>
          </div>
          <div className="list results">
            {hits === null && <p className="muted">Escribe una o varias palabras y presiona Enter.</p>}
            {hits !== null && hits.length === 0 && <p className="muted">Sin resultados.</p>}
            {hits?.map((h) => (
              <div
                key={`${h.book}-${h.chapter}-${h.verse}`}
                className="verse"
                onClick={() => {
                  setMode('browse')
                  goTo(h.book, h.chapter, [h.verse], false)
                }}
                onDoubleClick={() => goTo(h.book, h.chapter, [h.verse], true)}
              >
                <b className="wide">
                  {bookNameEs(h.book)} {h.chapter}:{h.verse}
                </b>
                <span>{h.text}</span>
              </div>
            ))}
            {hits !== null && hits.length >= 300 && <p className="muted">Se muestran los primeros 300 resultados.</p>}
          </div>
        </div>
      )}
    </div>
  )
}
