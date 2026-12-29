/**
 * Formato seguro y compacto para combinar tipografías, tamaños, colores,
 * letra hueca, contorno y brillo neón por palabra o línea (estilo Holyrics).
 *
 * Ejemplo:
 *   LEÓN DE <s color="transparent" stroke="#ef4444" glow="#ef4444" b="1">JUDÁ</s>
 */

export interface SpanStyle {
  font?: string
  /** Factor de tamaño relativo al tamaño base de la diapositiva (0.5 - 2.5). */
  size?: number
  /** Color hexadecimal (#rrggbb) o 'transparent' para letra hueca. */
  color?: string
  /** Color del contorno (#rrggbb). */
  stroke?: string
  /** Color del brillo neón (#rrggbb). */
  glow?: string
  bold?: boolean
  italic?: boolean
}

export interface TextSpan {
  text: string
  style?: SpanStyle
}

const HEX_RE = /^#[0-9a-f]{3,8}$/i
const TAG_RE = /<s\b([^>]*)>([\s\S]*?)<\/s>/gi
const ATTR_RE = /([a-z]+)="([^"]*)"/gi

function safeColor(v: string | undefined): string | undefined {
  if (!v) return undefined
  const t = v.trim()
  if (t === 'transparent') return 'transparent'
  return HEX_RE.test(t) ? t : undefined
}

function safeFont(v: string | undefined): string | undefined {
  if (!v) return undefined
  const clean = v.replace(/["'\\<>]/g, '').trim()
  return clean || undefined
}

function parseAttrs(raw: string): SpanStyle {
  const style: SpanStyle = {}
  ATTR_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = ATTR_RE.exec(raw)) !== null) {
    const key = m[1].toLowerCase()
    const val = m[2]
    if (key === 'font') style.font = safeFont(val)
    else if (key === 'size') {
      const n = Number(val)
      if (Number.isFinite(n) && n >= 0.4 && n <= 3) style.size = n
    } else if (key === 'color') style.color = safeColor(val)
    else if (key === 'stroke') {
      const c = safeColor(val)
      if (c && c !== 'transparent') style.stroke = c
    } else if (key === 'glow') {
      const c = safeColor(val)
      if (c && c !== 'transparent') style.glow = c
    } else if (key === 'b') style.bold = val === '1' || val === 'true'
    else if (key === 'i') style.italic = val === '1' || val === 'true'
  }
  return style
}

/** Convierte texto con etiquetas <s ...>...</s> en fragmentos seguros para renderizar en React. */
export function parseRichText(input: string): TextSpan[] {
  if (!input.includes('<s')) return [{ text: input }]
  const out: TextSpan[] = []
  TAG_RE.lastIndex = 0
  let last = 0
  let m: RegExpExecArray | null
  while ((m = TAG_RE.exec(input)) !== null) {
    if (m.index > last) out.push({ text: input.slice(last, m.index) })
    const style = parseAttrs(m[1])
    const inner = m[2]
    if (inner) out.push({ text: inner, style: Object.keys(style).length > 0 ? style : undefined })
    last = m.index + m[0].length
  }
  if (last < input.length) out.push({ text: input.slice(last) })
  return out
}

/** Elimina todas las etiquetas de estilo para mostrar texto limpio (Escenario, búsquedas, OpenLyrics). */
export function stripRichTags(input: string): string {
  if (!input.includes('<s')) return input
  return input.replace(TAG_RE, '$2')
}

/** Envuelve un texto seleccionado con una etiqueta <s ...>...</s> limpia (quitando estilos previos dentro). */
export function wrapRichText(text: string, style: SpanStyle): string {
  const cleanInner = stripRichTags(text)
  const attrs: string[] = []
  const font = safeFont(style.font)
  if (font) attrs.push(`font="${font}"`)
  if (style.size && style.size !== 1) attrs.push(`size="${Number(style.size.toFixed(2))}"`)
  const color = safeColor(style.color)
  if (color) attrs.push(`color="${color}"`)
  const stroke = safeColor(style.stroke)
  if (stroke && stroke !== 'transparent') attrs.push(`stroke="${stroke}"`)
  const glow = safeColor(style.glow)
  if (glow && glow !== 'transparent') attrs.push(`glow="${glow}"`)
  if (style.bold) attrs.push('b="1"')
  if (style.italic) attrs.push('i="1"')
  if (attrs.length === 0) return cleanInner
  return `<s ${attrs.join(' ')}>${cleanInner}</s>`
}
