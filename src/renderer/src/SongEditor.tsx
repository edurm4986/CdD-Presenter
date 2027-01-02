import { useEffect, useMemo, useRef, useState } from 'react'
import type { SpanStyle } from '@shared/richText'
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
import {
  editorDomToRichText,
  getEditorCaretOffset,
  richTextToEditorHtml,
  spanStyleToEditorCss
} from './richEditorHtml'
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

function closestLineBlock(root: HTMLElement, node: Node | null): HTMLElement | null {
  let cur: Node | null = node
  while (cur && cur !== root) {
    if (cur.nodeType === Node.ELEMENT_NODE) {
      const el = cur as HTMLElement
      if (el.parentNode === root && (el.tagName === 'DIV' || el.tagName === 'P')) return el
    }
    cur = cur.parentNode
  }
  return null
}

function closestRichSpan(root: HTMLElement, node: Node | null): HTMLElement | null {
  let cur: Node | null = node
  while (cur && cur !== root) {
    if (cur.nodeType === Node.ELEMENT_NODE && (cur as HTMLElement).hasAttribute('data-rich')) {
      return cur as HTMLElement
    }
    cur = cur.parentNode
  }
  return null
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

  /* Controles de estilo combinado por palabra / línea (estilo Holyrics, 100% visual) */
  const [spanFont, setSpanFont] = useState('')
  const [spanSize, setSpanSize] = useState(1.25)
  const [spanColor, setSpanColor] = useState('#ffffff')
  const [spanHollow, setSpanHollow] = useState(true)
  const [spanStroke, setSpanStroke] = useState('#facc15')
  const [spanUseStroke, setSpanUseStroke] = useState(true)
  const [spanUseGlow, setSpanUseGlow] = useState(true)
  const [spanBold, setSpanBold] = useState(true)
  const [spanItalic, setSpanItalic] = useState(false)

  const editorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const initial = songToText(song)
    setTitle(song.title)
    setAuthor(song.author)
    setKey(song.key)
    setTempo(song.tempo)
    setCcli(song.ccli)
    setCopyright(song.copyright)
    setNotes(song.notes)
    setText(initial)
    setOrderNames(arrangementNames(song))
    setCursorPos(0)
    if (editorRef.current) {
      editorRef.current.innerHTML = richTextToEditorHtml(initial)
    }
  }, [song])

  const syncFromDom = (): void => {
    const el = editorRef.current
    if (!el) return
    setText(editorDomToRichText(el))
    setCursorPos(getEditorCaretOffset(el))
  }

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
    const el = editorRef.current
    const tag = `[${name}]`
    if (!el) return
    el.focus()
    const sel = window.getSelection()
    const div = document.createElement('div')
    div.textContent = tag
    const emptyLine = document.createElement('div')
    emptyLine.innerHTML = '<br>'

    const line = sel && sel.rangeCount > 0 ? closestLineBlock(el, sel.anchorNode) : null
    if (line && line.parentNode === el) {
      line.after(div, emptyLine)
    } else {
      el.appendChild(div)
      el.appendChild(emptyLine)
    }
    const r = document.createRange()
    r.setStart(emptyLine, 0)
    r.collapse(true)
    sel?.removeAllRanges()
    sel?.addRange(r)
    syncFromDom()
  }

  /** Aplica un estilo visual directamente sobre la palabra seleccionada o la línea actual (sin mostrar código). */
  const applySpanStyle = (style: SpanStyle): void => {
    const el = editorRef.current
    if (!el) return
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      el.focus()
      return
    }

    const range = sel.getRangeAt(0)
    const createStyledSpan = (plainText: string): HTMLSpanElement => {
      const span = document.createElement('span')
      span.className = 'rich-inline'
      span.setAttribute('data-rich', JSON.stringify(style))
      span.setAttribute('style', spanStyleToEditorCss(style))
      span.textContent = plainText
      return span
    }

    if (range.collapsed) {
      // Sin selección: estiliza la línea completa donde está el cursor
      const line = closestLineBlock(el, range.startContainer)
      if (line) {
        const plain = (line.textContent ?? '').trimEnd()
        if (!plain.trim() || headerName(plain) !== null) return
        line.innerHTML = ''
        const span = createStyledSpan(plain)
        line.appendChild(span)
        const nextRange = document.createRange()
        nextRange.selectNodeContents(span)
        sel.removeAllRanges()
        sel.addRange(nextRange)
        syncFromDom()
      }
      return
    }

    // Con selección: envuelve exactamente el texto seleccionado (limpiando spans anidados)
    const plainSelected = range.toString()
    if (!plainSelected.trim()) return

    // Si la selección está completamente dentro de un span existente y coincide con todo su texto, actualiza ese span
    const parentSpan = closestRichSpan(el, range.commonAncestorContainer)
    if (parentSpan && parentSpan.textContent === plainSelected) {
      parentSpan.setAttribute('data-rich', JSON.stringify(style))
      parentSpan.setAttribute('style', spanStyleToEditorCss(style))
      syncFromDom()
      return
    }

    // Si abarca varias líneas, aplica línea por línea preservando los saltos
    if (plainSelected.includes('\n')) {
      const lines = plainSelected.split('\n')
      range.deleteContents()
      const frag = document.createDocumentFragment()
      lines.forEach((ln, idx) => {
        if (idx > 0) frag.appendChild(document.createElement('br'))
        if (ln.trim()) frag.appendChild(createStyledSpan(ln))
        else frag.appendChild(document.createTextNode(ln))
      })
      range.insertNode(frag)
      syncFromDom()
      return
    }

    range.deleteContents()
    const span = createStyledSpan(plainSelected)
    range.insertNode(span)
    // Deja la selección sobre el span recién estilizado para poder seguir ajustando color/tamaño
    const nextRange = document.createRange()
    nextRange.selectNodeContents(span)
    sel.removeAllRanges()
    sel.addRange(nextRange)
    syncFromDom()
  }

  const removeSpanStyle = (): void => {
    const el = editorRef.current
    if (!el) return
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) return

    const range = sel.getRangeAt(0)
    const parentSpan = closestRichSpan(el, range.commonAncestorContainer)
    if (parentSpan && (range.collapsed || parentSpan.textContent === range.toString())) {
      const txt = document.createTextNode(parentSpan.textContent ?? '')
      parentSpan.replaceWith(txt)
      const nr = document.createRange()
      nr.selectNodeContents(txt)
      sel.removeAllRanges()
      sel.addRange(nr)
      syncFromDom()
      return
    }

    if (range.collapsed) {
      const line = closestLineBlock(el, range.startContainer)
      if (line) {
        const plain = line.textContent ?? ''
        line.textContent = plain
        syncFromDom()
      }
      return
    }

    const plain = range.toString()
    range.deleteContents()
    const txt = document.createTextNode(plain)
    range.insertNode(txt)
    const nr = document.createRange()
    nr.selectNodeContents(txt)
    sel.removeAllRanges()
    sel.addRange(nr)
    syncFromDom()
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
      const latestText = editorRef.current ? editorDomToRichText(editorRef.current) : text
      const latestParsed = parseSongText(latestText)
      const sections = latestParsed.sections
      const effectiveNames = orderNames.length > 0 ? orderNames : latestParsed.arrangementNames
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

  const keepSel = (e: React.MouseEvent): void => e.preventDefault()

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
            onMouseDown={keepSel}
            onClick={() => insertSection(name)}
          >
            + {name}
          </button>
        ))}
        <span className="muted" style={{ marginLeft: 'auto', fontSize: 11.5 }}>
          Línea en blanco = otra diapositiva
        </span>
      </div>

      {/* Barra de letras combinadas 100% visual (sin código visible en la letra) */}
      <div className="rich-toolbar">
        <div className="row gap wrap">
          <span className="section-label">COMBINAR LETRA (SELECCIONA PALABRA O LÍNEA):</span>
          <button
            className="btn tiny"
            style={{ borderColor: '#ef4444', color: '#fca5a5' }}
            onMouseDown={keepSel}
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
            onMouseDown={keepSel}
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
            onMouseDown={keepSel}
            onClick={() =>
              applySpanStyle({ color: 'transparent', stroke: '#38bdf8', glow: '#38bdf8', bold: true, size: 1.2 })
            }
          >
            Neón Azul
          </button>
          <button
            className="btn tiny"
            onMouseDown={keepSel}
            onClick={() => applySpanStyle({ color: '#facc15', bold: true, size: 1.15 })}
          >
            Dorado sólido
          </button>
          <button
            className="btn tiny danger"
            onMouseDown={keepSel}
            onClick={removeSpanStyle}
            title="Quitar estilo de la selección o línea actual"
          >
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

          <button className="btn primary small" onMouseDown={keepSel} onClick={applyCustomStyle}>
            Aplicar a selección
          </button>
        </div>
      </div>

      {/* Editor visual WYSIWYG + vista previa 16:9 en tiempo real */}
      <div className="editor-split">
        <div
          ref={editorRef}
          className="editor-rich"
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          data-placeholder={'[Verso 1]\nEscribe o pega la letra aquí...\n\n[Coro]\n...'}
          onInput={syncFromDom}
          onClick={() => editorRef.current && setCursorPos(getEditorCaretOffset(editorRef.current))}
          onKeyUp={() => editorRef.current && setCursorPos(getEditorCaretOffset(editorRef.current))}
          onPaste={(e) => {
            e.preventDefault()
            const plain = e.clipboardData.getData('text/plain')
            document.execCommand('insertText', false, plain)
          }}
        />
        <div className="editor-live-col">
          <div className="section-label">VISTA PREVIA EN VIVO</div>
          <div className="editor-preview-box">
            <Slide state={previewState} />
          </div>
          <small className="muted" style={{ fontSize: 11, lineHeight: 1.4 }}>
            Editor visual limpio: selecciona una palabra o coloca el cursor en una línea y pulsa <b>Neón Rojo</b>,{' '}
            <b>Neón Dorado</b> o <b>Aplicar a selección</b>. Los estilos se guardan internamente sin mostrar código.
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
              title={`Agregar "${s.name}" al orden de proyección`}
            >
              + {shortLabel(s.name)}
            </button>
          ))}
          {orderNames.length > 0 && (
            <button className="btn tiny" onClick={() => setOrderNames([])}>
              Orden original
            </button>
          )}
        </div>
        {orderNames.length > 0 && (
          <div className="arrangement-flow">
            {orderNames.map((name, i) => (
              <span
                key={`${name}-${i}`}
                className="arr-pill"
                style={{ background: groupColor(name) }}
                onClick={() => removeFromOrder(i)}
                title="Clic para quitar de este lugar"
              >
                {name} ×
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
