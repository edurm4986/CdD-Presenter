import { useState } from 'react'
import { arrangementFromNames, autoStructureLyrics, emptySong, parseSongText } from '@shared/songs'
import type { Song, WebSongResult } from '@shared/types'

interface Props {
  onImport: (song: Song, addToProgram: boolean) => Promise<void>
  onClose: () => void
  notify: (msg: string, kind?: 'error' | 'ok' | 'info') => void
}

export function WebSongSearch({ onImport, onClose, notify }: Props): JSX.Element {
  const [mode, setMode] = useState<'search' | 'paste'>('search')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<WebSongResult[]>([])
  const [selected, setSelected] = useState<WebSongResult | null>(null)

  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [rawText, setRawText] = useState('')
  const [stripChords, setStripChords] = useState(true)
  const [saving, setSaving] = useState(false)

  const doSearch = async (): Promise<void> => {
    const q = query.trim()
    if (q.length < 2) return
    setLoading(true)
    try {
      const list = await window.api.songs.searchWeb(q)
      setResults(list)
      if (list.length > 0) {
        pickResult(list[0])
      } else {
        setSelected(null)
        notify('No se encontraron resultados directos. Puedes buscar en LaCuerda/Letras y pegar la letra.', 'info')
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setLoading(false)
    }
  }

  const pickResult = (r: WebSongResult): void => {
    setSelected(r)
    setTitle(r.title)
    setArtist(r.artist)
    const structured = autoStructureLyrics(r.lyrics, { stripChords: true })
    setRawText(structured.text)
  }

  const pasteClipboard = async (): Promise<void> => {
    try {
      const clip = await navigator.clipboard.readText()
      if (!clip.trim()) {
        notify('El portapapeles está vacío.', 'info')
        return
      }
      const structured = autoStructureLyrics(clip, { stripChords })
      setRawText(structured.text)
      notify('Letra pegada y estructurada automáticamente.', 'ok')
    } catch {
      notify('No se pudo leer el portapapeles. Usa Ctrl+V en el cuadro de texto.', 'info')
    }
  }

  const save = async (addToProgram: boolean): Promise<void> => {
    if (!rawText.trim()) {
      notify('Primero selecciona o pega la letra de la canción.', 'error')
      return
    }
    setSaving(true)
    try {
      const structured = autoStructureLyrics(rawText, { stripChords })
      const parsed = parseSongText(structured.text)
      if (parsed.sections.length === 0) {
        notify('No se detectó letra válida.', 'error')
        return
      }
      const draft = emptySong(title.trim() || query.trim() || 'Canción importada')
      const song: Song = {
        ...draft,
        id: '',
        author: artist.trim(),
        notes: structured.chordsSheet ? `Acordes originales:\n${structured.chordsSheet}` : '',
        sections: parsed.sections,
        arrangement: arrangementFromNames(parsed.sections, parsed.arrangementNames),
        createdAt: 0,
        updatedAt: 0
      }
      await onImport(song, addToProgram)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const openWebSite = (base: string): void => {
    const q = encodeURIComponent(query.trim() || title.trim() || 'alabanza cristiana')
    void window.api.shell.openExternal(`${base}${q}`)
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card web-song-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="row gap">
            <strong>Buscador web de canciones</strong>
            <div className="segmented">
              <button className={mode === 'search' ? 'active' : ''} onClick={() => setMode('search')}>
                Buscar en línea
              </button>
              <button className={mode === 'paste' ? 'active' : ''} onClick={() => setMode('paste')}>
                Pegar letra / acordes
              </button>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} title="Cerrar">
            ×
          </button>
        </div>

        <div className="web-search-bar">
          <input
            className="grow"
            autoFocus
            value={query}
            placeholder="Escribe el nombre de la canción o artista (ej. No hay lugar más alto Miel San Marcos)…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void doSearch()}
          />
          <button className="btn primary" disabled={loading || query.trim().length < 2} onClick={() => void doSearch()}>
            {loading ? 'Buscando…' : 'Buscar'}
          </button>
        </div>

        <div className="web-external-bar">
          <span className="muted">¿Buscas acordes oficiales o cifras? Abre en el navegador y pega aquí:</span>
          <button className="btn tiny" onClick={() => openWebSite('https://acordes.lacuerda.net/busca.php?exp=')}>
            LaCuerda.net
          </button>
          <button className="btn tiny" onClick={() => openWebSite('https://www.cifraclub.com/?q=')}>
            CifraClub
          </button>
          <button className="btn tiny" onClick={() => openWebSite('https://www.letras.com/?q=')}>
            Letras.com
          </button>
        </div>

        <div className={`web-song-body ${mode === 'paste' ? 'single' : ''}`}>
          {mode === 'search' && (
            <div className="web-results">
              {results.length === 0 ? (
                <p className="muted" style={{ padding: 12, margin: 0 }}>
                  {loading
                    ? 'Buscando canciones…'
                    : 'Escribe el título o artista arriba y pulsa Buscar para traer la letra automáticamente.'}
                </p>
              ) : (
                results.map((r) => (
                  <button
                    key={r.id}
                    className={`web-result-item ${selected?.id === r.id ? 'active' : ''}`}
                    onClick={() => pickResult(r)}
                  >
                    <strong className="truncate">{r.title}</strong>
                    <small className="truncate">
                      {r.artist}
                      {r.album ? ` · ${r.album}` : ''}
                    </small>
                  </button>
                ))
              )}
            </div>
          )}

          <div className="web-preview">
            <div className="row gap">
              <input
                className="grow"
                value={title}
                placeholder="Título de la canción"
                onChange={(e) => setTitle(e.target.value)}
              />
              <input
                className="grow"
                value={artist}
                placeholder="Artista / Ministerio"
                onChange={(e) => setArtist(e.target.value)}
              />
            </div>

            <div className="row between wrap" style={{ marginTop: 6 }}>
              <label className="check">
                <input type="checkbox" checked={stripChords} onChange={(e) => setStripChords(e.target.checked)} />
                Quitar acordes de las diapositivas (y guardarlos en notas)
              </label>
              <button className="btn small" onClick={() => void pasteClipboard()}>
                Pegar y detectar [Verso] / [Coro]
              </button>
            </div>

            <textarea
              className="web-textarea"
              value={rawText}
              placeholder="Aquí verás la letra lista con secciones [Verso 1], [Coro], [Puente]… También puedes pegarla con Ctrl+V."
              onChange={(e) => setRawText(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn" disabled={saving || !rawText.trim()} onClick={() => void save(false)}>
            Importar a Biblioteca
          </button>
          <button className="btn primary" disabled={saving || !rawText.trim()} onClick={() => void save(true)}>
            {saving ? 'Guardando…' : 'Importar y agregar al Programa'}
          </button>
        </div>
      </div>
    </div>
  )
}
