import { parseRichText, wrapRichText, type SpanStyle } from '@shared/richText'
import { cssFont } from './theme'

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Convierte un SpanStyle en CSS inline seguro para visualizar en el editor WYSIWYG. */
export function spanStyleToEditorCss(s: SpanStyle): string {
  const parts: string[] = []
  if (s.font) parts.push(`font-family:${cssFont(s.font)}`)
  if (s.size && s.size !== 1) {
    // Escala legible dentro del editor sin desbordar líneas
    const clamped = Math.max(0.85, Math.min(1.55, s.size))
    parts.push(`font-size:${clamped}em`)
  }
  if (s.color === 'transparent') {
    parts.push('color:transparent')
    parts.push('-webkit-text-fill-color:transparent')
  } else if (s.color) {
    parts.push(`color:${s.color}`)
    parts.push(`-webkit-text-fill-color:${s.color}`)
  }
  if (s.stroke) {
    parts.push(`-webkit-text-stroke:1px ${s.stroke}`)
    parts.push('paint-order:stroke fill')
  }
  if (s.glow) {
    parts.push(`text-shadow:0 0 6px ${s.glow}, 0 0 14px ${s.glow}`)
  }
  if (s.bold) parts.push('font-weight:800')
  if (s.italic) parts.push('font-style:italic')
  return parts.join(';')
}

/** Convierte texto interno (con <s ...>...</s>) a HTML visual seguro para contentEditable. */
export function richTextToEditorHtml(richText: string): string {
  const lines = richText.replace(/\r\n?/g, '\n').split('\n')
  return lines
    .map((line) => {
      if (!line) return '<div><br></div>'
      const spans = parseRichText(line)
      const inner = spans
        .map((sp) => {
          const safeText = escapeHtml(sp.text)
          if (!sp.style) return safeText
          const dataAttr = escapeHtml(JSON.stringify(sp.style))
          const css = escapeHtml(spanStyleToEditorCss(sp.style))
          return `<span class="rich-inline" data-rich="${dataAttr}" style="${css}">${safeText}</span>`
        })
        .join('')
      return `<div>${inner || '<br>'}</div>`
    })
    .join('')
}

function serializeInline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? '').replace(/\u00a0/g, ' ')
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  if (el.tagName === 'BR') return ''
  let inner = ''
  for (const child of Array.from(el.childNodes)) {
    inner += serializeInline(child)
  }
  const rawStyle = el.getAttribute('data-rich')
  if (rawStyle && inner) {
    try {
      const style = JSON.parse(rawStyle) as SpanStyle
      return wrapRichText(inner, style)
    } catch {
      return inner
    }
  }
  return inner
}

/** Convierte el DOM del editor contentEditable de vuelta a texto con etiquetas <s ...> limpias por debajo. */
export function editorDomToRichText(root: HTMLElement): string {
  const lines: string[] = []
  let loose = ''

  const flushLoose = (): void => {
    if (loose !== '') {
      lines.push(loose)
      loose = ''
    }
  }

  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as HTMLElement
      const tag = el.tagName
      if (tag === 'DIV' || tag === 'P') {
        flushLoose()
        // Un <div><br></div> representa una línea vacía
        if (el.childNodes.length === 1 && el.firstChild?.nodeName === 'BR') {
          lines.push('')
        } else {
          lines.push(serializeInline(el))
        }
        continue
      }
      if (tag === 'BR') {
        lines.push(loose)
        loose = ''
        continue
      }
    }
    loose += serializeInline(child)
  }
  flushLoose()
  return lines.join('\n')
}

/** Obtiene el desplazamiento aproximado en caracteres dentro del texto rico para actualizar la vista previa. */
export function getEditorCaretOffset(root: HTMLElement): number {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return 0
  const range = sel.getRangeAt(0)
  if (!root.contains(range.startContainer)) return 0
  try {
    const pre = document.createRange()
    pre.selectNodeContents(root)
    pre.setEnd(range.startContainer, range.startOffset)
    const frag = pre.cloneContents()
    const tmp = document.createElement('div')
    tmp.appendChild(frag)
    return editorDomToRichText(tmp).length
  } catch {
    return 0
  }
}
