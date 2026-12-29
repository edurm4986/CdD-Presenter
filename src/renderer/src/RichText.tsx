import type { CSSProperties } from 'react'
import { parseRichText, type SpanStyle } from '@shared/richText'
import { cssFont } from './theme'

function toSpanCss(st: SpanStyle): CSSProperties {
  const css: CSSProperties = {}
  if (st.font) css.fontFamily = cssFont(st.font)
  if (st.size && st.size !== 1) css.fontSize = `${st.size}em`
  if (st.color) css.color = st.color
  if (st.bold) css.fontWeight = 800
  if (st.italic) css.fontStyle = 'italic'
  if (st.stroke) {
    ;(css as Record<string, unknown>).WebkitTextStroke = `0.055em ${st.stroke}`
    ;(css as Record<string, unknown>).paintOrder = 'stroke fill'
    if (st.color === 'transparent') {
      ;(css as Record<string, unknown>).WebkitTextFillColor = 'transparent'
    }
  }
  if (st.glow) {
    css.textShadow = `0 0 0.12em ${st.glow}, 0 0 0.32em ${st.glow}, 0 0 0.6em ${st.glow}`
  }
  return css
}

/** Renderiza letras con soporte para estilos combinados por palabra o línea (estilo Holyrics). */
export function RichText({ text }: { text: string }): JSX.Element {
  const spans = parseRichText(text)
  if (spans.length === 1 && !spans[0].style) return <>{spans[0].text}</>
  return (
    <>
      {spans.map((sp, i) =>
        sp.style ? (
          <span key={i} style={toSpanCss(sp.style)}>
            {sp.text}
          </span>
        ) : (
          <span key={i}>{sp.text}</span>
        )
      )}
    </>
  )
}
