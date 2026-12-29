import { useEffect, useMemo, useRef, useState } from 'react'
import { stripRichTags, wrapRichText, type SpanStyle } from '@shared/richText'
import {
  arrangementFromNames,
  arrangementNames,
  groupColor,
  headerName,
  parseSongText,
  shortLabel,
  songToText
} from '@shared/songs'
import { EMPTY_OUTPUT, type FontInfo, type OutputState, type Song, type Theme } from '@shared/types'
import { Slide } from './Slide'
import { SYSTEM_FONTS } from './theme'

interface Props {
  song: Song
  fonts: FontInfo[]
  theme: Theme
  onSave: (song: Song) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onExport: (id: string) => Promise<void>
  onClose: () => void
}

const SECTION_BTNS = ['Verso 1', 'Verso 2', 'Precoro', 'Coro', 'Puente', 'Intro', 'Final']

/** Extrae el bloque (diapositiva) donde está el cursor para la vista previa en vivo. */
function slideAtCursor(text: string, pos: number): string {
  const safePos = Math.max(0, Math.min(text.length, pos))
  const before = text.slice(0, safePos)
  const after = text.slice(safePos)
  const start = Math.max(0, before.lastIndexOf('\n\n') === -1 ? 0 : before.lastIndexOf('\n\n') + 2)
  const nextBreak = after.indexOf('\n\n')
  const end = nextBreak === -1 ? text.length : safePos + nextBreak
  const chunk = text
    .slice(start, end)
    .split('\n')
    .filter((l) => headerName(l) === null)
    .join('\n')
    .trim()
  return chunk || 'Selecciona una palabra o línea para combinar tipografías y efectos neón'
}

export function SongEditor({ song, fonts, theme, onSave, onDelete, onExport, onClose }: Props): JSX.Element {
  const [title, setTitle] = useState(song.title)
  const [author, setAuthor] = useState(song.author)
  const [key, setKey] = useState(song.key)
  const [tempo, setTempo] = useState(song.tempo)
  const [ccli, setCcli] = useState(song.ccli)
  const [copyright, setCopyright] = useState(song.copyright)
  const [notes, setNotes] = useState(song.notes)
  const [text, setText] = useState(() => songToText(song))
  const [orderNames, setOrderNames] = useState<string[]>(() => arrangementNames(song))
  const [saving, setSaving] = useState(false)
  const [cursorPos, setCursorPos] = useState(0)

  /* Controles de estilo combinado por palabra / línea (estilo Holyrics) */
  const [spanFont, setSpanFont] = useState('')
  const [spanSize, setSpanSize] = useState(1.25)
  const [spanColor, setSpanColor] = useState('#ffffff')
  const [spanHollow, setSpanHollow] = useState(true)
  const [spanStroke, setSpanStroke] = useState('#facc15')
  const [spanUseStroke, setSpanUseStroke] = useState(true)
  const [spanUseGlow, setSpanUseGlow] = useState(true)
  const [spanBold, setSpanBold] = useState(true)
  const [spanItalic, setSpanItalic] = useState(false)

  const areaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setTitle(song.title)
    setAuthor(song.author)
    setKey(song.key)
    setTempo(song.tempo)
    setCcli(song.ccli)
    setCopyright(song.copyright)
    setNotes(song.notes)
    setText(songToText(song))
    setOrderNames(arrangementNames(song))
  }, [song])

  const parsed = useMemo(() => parseSongText(text), [text])

  const previewSlideText = useMemo(() => slideAtCursor(text, cursorPos), [text, cursorPos])
  const previewState: OutputState = useMemo(
    () => ({
      ...EMPTY_OUTPUT,
      slide: { kind: 'lyrics', label: 'Vista previa', text: previewSlideText, theme }
    }),
    [previewSlideText, theme]
  )

  const insertSection = (name: string): void => {
    const el = areaRef.current
    const tag = `[${name}]\n`
    if (!el) {
      setText((t) => (t.trim() ? `${t.trim()}\n\n${tag}` : tag))
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const prefix = start > 0 && text[start - 1] !== '\n' ? '\n\n' : ''
    const next = text.slice(0, start) + prefix + tag + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + prefix.length + tag.length
      el.setSelectionRange(pos, pos)
      setCursorPos(pos)
    })
  }

  /** Aplica un estilo combinado a la palabra o línea seleccionada en el editor. */
  const applySpanStyle = (style: SpanStyle): void => {
    const el = areaRef.current
    if (!el) return
    let start = el.selectionStart
    let end = el.selectionEnd
    // Si no hay selección, toma la línea completa donde está el cursor
    if (start === end) {
      start = text.lastIndexOf('\n', start - 1) + 1
      const nl = text.indexOf('\n', end)
      end = nl === -1 ? text.length : nl
    }
    const selected = text.slice(start, end)
    if (!selected.trim()) return
    const wrapped = wrapRichText(selected, style)
    const next = text.slice(0, start) + wrapped + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start, start + wrapped.length)
      setCursorPos(start)
    })
  }

  const removeSpanStyle = (): void => {
    const el = areaRef.current
    if (!el) return
    let start = el.selectionStart
    let end = el.selectionEnd
    if (start === end) {
      start = text.lastIndexOf('\n', start - 1) + 1
      const nl = text.indexOf('\n', end)
      end = nl === -1 ? text.length : nl
    }
    const cleaned = stripRichTags(text.slice(start, end))
    const next = text.slice(0, start) + cleaned + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start, start + cleaned.length)
      setCursorPos(start)
    })
  }

  const applyCustomStyle = (): void => {
    applySpanStyle({
      font: spanFont || undefined,
      size: spanSize,
      color: spanHollow ? 'transparent' : spanColor,
      stroke: spanUseStroke ? spanStroke : undefined,
      glow: spanUseGlow ? spanStroke : undefined,
      bold: spanBold,
      italic: spanItalic
    })
  }

  const addToOrder = (name: string): void => {
    setOrderNames((cur) => {
      const base = cur.length > 0 ? cur : parsed.sections.map((s) => s.name)
      return [...base, name]
    })
  }

  const removeFromOrder = (idx: number): void => {
    setOrderNames((cur) => cur.filter((_, i) => i !== idx))
  }

  const save = async (): Promise<void> => {
    setSaving(true)
    try {
      const sections = parsed.sections
      const effectiveNames = orderNames.length > 0 ? orderNames : parsed.arrangementNames
      const arrangement = arrangementFromNames(sections, effectiveNames)
      await onSave({
        ...song,
        title: title.trim() || 'Sin título',
        author: author.trim(),
        key: key.trim(),
        tempo: tempo.trim(),
        ccli: ccli.trim(),
        copyright: copyright.trim(),
        notes: notes.trim(),
        sections,
        arrangement
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="song-editor">
      <div className="editor-header">
        <div className="row gap grow">
          <input
            className="editor-title"
            value={title}
            placeholder="Título de la canción"
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="row gap">
          {song.id && (
            <>
              <button className="btn" onClick={() => void onExport(song.id)} title="Exportar en formato OpenLyrics XML">
                Exportar XML
              </button>
              <button className="btn danger" onClick={() => void onDelete(song.id)}>
                Eliminar
              </button>
            </>
          )}
          <button className="btn" onClick={onClose}>
            Volver a Mostrar
          </button>
          <button className="btn primary" disabled={saving} onClick={() => void save()}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>

      <div className="editor-meta">
        <label className="field">
          <span>Autor / Artista</span>
          <input value={author} placeholder="Ej. Marcos Witt" onChange={(e) => setAuthor(e.target.value)} />
        </label>
        <label className="field small-field">
          <span>Tono</span>
          <input value={key} placeholder="Ej. G" onChange={(e) => setKey(e.target.value)} />
        </label>
        <label className="field small-field">
          <span>BPM</span>
          <input value={tempo} placeholder="Ej. 72" onChange={(e) => setTempo(e.target.value)} />
        </label>
        <label className="field small-field">
          <span>CCLI</span>
          <input value={ccli} placeholder="Opcional" onChange={(e) => setCcli(e.target.value)} />
        </label>
        <label className="field">
          <span>Derechos / Copyright</span>
          <input value={copyright} placeholder="Opcional" onChange={(e) => setCopyright(e.target.value)} />
        </label>
      </div>

      {/* Barra de secciones */}
      <div className="editor-toolbar">
        <span className="muted">Sección:</span>
        {SECTION_BTNS.map((name) => (
          <button
            key={name}
            className="chip-btn"
            style={{ borderColor: groupColor(name) }}
            onClick={() => insertSection(name)}
          >
            + {name}
          </button>
        ))}
        <span className="muted" style={{ marginLeft: 'auto', fontSize: 11.5 }}>
          Línea en blanco = otra diapositiva
        </span>
      </div>

      {/* Barra de letras combinadas (estilo Holyrics: palabra o línea con otra fuente, hueca, contorno y neón) */}
      <div className="rich-toolbar">
        <div className="row gap wrap">
          <span className="section-label">COMBINAR LETRA (SELECCIONA PALABRA O LÍNEA):</span>
          <button
            className="btn tiny"
            style={{ borderColor: '#ef4444', color: '#fca5a5' }}
            onClick={() =>
              applySpanStyle({ color: 'transparent', stroke: '#ef4444', glow: '#ef4444', bold: true, size: 1.1 })
            }
            title="Letra hueca con contorno y brillo neón rojo (ej. JUDÁ)"
          >
            Neón Rojo
          </button>
          <button
            className="btn tiny"
            style={{ borderColor: '#facc15', color: '#fde047' }}
            onClick={() =>
              applySpanStyle({
                font: spanFont || 'Georgia',
                color: 'transparent',
                stroke: '#facc15',
                glow: '#facc15',
                italic: true,
                size: 1.4
              })
            }
            title="Letra cursiva grande hueca con brillo dorado (ej. DIOS DE JACOB)"
          >
            Neón Dorado
          </button>
          <button
            className="btn tiny"
            style={{ borderColor: '#38bdf8', color: '#7dd3fc' }}
            onClick={() =>
              applySpanStyle({ color: 'transparent', stroke: '#38bdf8', glow: '#38bdf8', bold: true, size: 1.2 })
            }
          >
            Neón Azul
          </button>
          <button
            className="btn tiny"
            onClick={() => applySpanStyle({ color: '#facc15', bold: true, size: 1.15 })}
          >
            Dorado sólido
          </button>
          <button className="btn tiny danger" onClick={removeSpanStyle} title="Quitar estilo de la selección">
            Quitar estilo
          </button>
        </div>

        <div className="row gap wrap">
          <select value={spanFont} onChange={(e) => setSpanFont(e.target.value)} title="Tipografía de la selección">
            <option value="">Misma tipografía</option>
            {fonts.length > 0 && (
              <optgroup label="Mis tipografías">
                {fonts.map((f) => (
                  <option key={f.id} value={f.family}>
                    {f.family}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Del sistema">
              {SYSTEM_FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </optgroup>
          </select>

          <select value={spanSize} onChange={(e) => setSpanSize(Number(e.target.value))} title="Tamaño relativo">
            <option value={0.8}>0.8× Pequeña</option>
            <option value={1}>1.0× Normal</option>
            <option value={1.25}>1.25× Grande</option>
            <option value={1.45}>1.45× Muy grande</option>
            <option value={1.75}>1.75× Gigante</option>
          </select>

          <label className="check">
            <input type="checkbox" checked={spanHollow} onChange={(e) => setSpanHollow(e.target.checked)} /> Hueca
          </label>
          {!spanHollow && (
            <input type="color" value={spanColor} onChange={(e) => setSpanColor(e.target.value)} title="Color de relleno" />
          )}

          <label className="check">
            <input type="checkbox" checked={spanUseStroke} onChange={(e) => setSpanUseStroke(e.target.checked)} /> Borde
          </label>
          <label className="check">
            <input type="checkbox" checked={spanUseGlow} onChange={(e) => setSpanUseGlow(e.target.checked)} /> Neón
          </label>
          {(spanUseStroke || spanUseGlow) && (
            <input type="color" value={spanStroke} onChange={(e) => setSpanStroke(e.target.value)} title="Color de borde / neón" />
          )}

          <label className="check">
            <input type="checkbox" checked={spanBold} onChange={(e) => setSpanBold(e.target.checked)} /> N
          </label>
          <label className="check">
            <input type="checkbox" checked={spanItalic} onChange={(e) => setSpanItalic(e.target.checked)} /> K
          </label>

          <button className="btn primary small" onClick={applyCustomStyle}>
            Aplicar a selección
          </button>
        </div>
      </div>

      {/* Área de letra + vista previa 16:9 en tiempo real */}
      <div className="editor-split">
        <textarea
          ref={areaRef}
          className="editor-textarea"
          value={text}
          placeholder={'[Verso 1]\nEscribe o pega la letra aquí...\n\n[Coro]\n...'}
          onChange={(e) => {
            setText(e.target.value)
            setCursorPos(e.target.selectionStart)
          }}
          onClick={(e) => setCursorPos(e.currentTarget.selectionStart)}
          onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart)}
        />
        <div className="editor-live-col">
          <div className="section-label">VISTA PREVIA EN VIVO</div>
          <div className="editor-preview-box">
            <Slide state={previewState} />
          </div>
          <small className="muted" style={{ fontSize: 11, lineHeight: 1.4 }}>
            Tip: selecciona una palabra (como <b>JUDÁ</b>) o coloca el cursor en una línea (como <b>DIOS DE JACOB</b>) y
            pulsa <b>Neón Rojo</b>, <b>Neón Dorado</b> o <b>Aplicar a selección</b>.
          </small>
        </div>
      </div>

      <div className="editor-arrangement">
        <div className="row gap wrap">
          <span className="muted">Orden de presentación:</span>
          {parsed.sections.map((s) => (
            <button
              key={s.id}
              className="chip-btn"
              style={{ background: groupColor(s.name), color: '#fff', borderColor: 'transparent' }}
              onClick={() => addToOrder(s.name)}
              title={`Agregar ${s.name} al final del orden`}
            >
              + {shortLabel(s.name)}
            </button>
          ))}
          {orderNames.length > 0 && (
            <button className="btn small" onClick={() => setOrderNames([])}>
              Orden original
            </button>
          )}
        </div>
        <div className="arrangement-flow">
          {(orderNames.length > 0 ? orderNames : parsed.sections.map((s) => s.name)).map((name, i) => (
            <span
              key={`${name}-${i}`}
              className="arr-pill"
              style={{ background: groupColor(name) }}
              title={orderNames.length > 0 ? 'Clic para quitar de esta posición' : 'Orden natural de la letra'}
              onClick={() => orderNames.length > 0 && removeFromOrder(i)}
            >
              {name}
              {orderNames.length > 0 ? ' ×' : ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
