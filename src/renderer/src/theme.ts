import type { Theme } from '@shared/types'

export const DEFAULT_THEME: Theme = {
  fontFamily: 'Segoe UI',
  fontSize: 7,
  refFontSize: 3.8,
  color: '#ffffff',
  refColor: '#f5c451',
  bgColor: '#000000',
  bgImage: null,
  align: 'center',
  vAlign: 'center',
  bold: true,
  italic: false,
  uppercase: false,
  shadow: true,
  padding: 7,
  lineHeight: 1.24,
  boxColor: null,
  boxOpacity: 0.72,
  refPosition: 'bottom',
  showNumbers: false
}

export const THEME_PRESETS: { name: string; theme: Partial<Theme> }[] = [
  {
    name: 'Clásico oscuro',
    theme: {
      color: '#ffffff',
      refColor: '#f5c451',
      bgColor: '#0b1426',
      bgImage: null,
      vAlign: 'center',
      bold: true,
      uppercase: false,
      shadow: true,
      boxColor: null
    }
  },
  {
    name: 'Caja negra',
    theme: {
      color: '#ffffff',
      refColor: '#f5c451',
      bgColor: '#000000',
      bgImage: null,
      vAlign: 'center',
      bold: true,
      uppercase: true,
      shadow: false,
      boxColor: '#000000',
      boxOpacity: 0.78
    }
  },
  {
    name: 'Caja blanca',
    theme: {
      color: '#111111',
      refColor: '#b45309',
      bgColor: '#000000',
      bgImage: null,
      vAlign: 'center',
      bold: true,
      uppercase: true,
      shadow: false,
      boxColor: '#ffffff',
      boxOpacity: 0.92
    }
  },
  {
    name: 'Tercio inferior',
    theme: {
      color: '#ffffff',
      refColor: '#fbbf24',
      bgColor: '#000000',
      bgImage: null,
      vAlign: 'bottom',
      fontSize: 5.5,
      refFontSize: 3.2,
      bold: true,
      uppercase: false,
      shadow: true,
      boxColor: '#000000',
      boxOpacity: 0.65
    }
  },
  {
    name: 'Negro limpio',
    theme: {
      color: '#ffffff',
      refColor: '#93c5fd',
      bgColor: '#000000',
      bgImage: null,
      vAlign: 'center',
      bold: false,
      uppercase: false,
      shadow: true,
      boxColor: null
    }
  }
]

const KEY = 'cdd.theme.v2'

export function loadTheme(): Theme {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem('cdd.theme.v1')
    if (!raw) return DEFAULT_THEME
    const parsed = JSON.parse(raw) as Partial<Theme>
    return { ...DEFAULT_THEME, ...parsed }
  } catch {
    return DEFAULT_THEME
  }
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(theme))
  } catch {
    // Cuota excedida (imagen de fondo muy grande)
  }
}

export const SYSTEM_FONTS = [
  'Segoe UI',
  'Arial',
  'Arial Black',
  'Calibri',
  'Cambria',
  'Georgia',
  'Impact',
  'Palatino Linotype',
  'Tahoma',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
  'Helvetica Neue',
  'Helvetica',
  'Garamond'
]

export function cssFont(family: string): string {
  const clean = family.replace(/["'\\]/g, '')
  return `"${clean}", "Segoe UI", system-ui, sans-serif`
}

export function mediaUrl(id: string): string {
  return `cdd-media://file/${encodeURIComponent(id)}`
}

export function thumbUrl(id: string): string {
  return `cdd-media://thumb/${encodeURIComponent(id)}`
}

export function presSlideUrl(presId: string, file: string): string {
  return `cdd-media://pres/${encodeURIComponent(presId)}/${encodeURIComponent(file)}`
}

export function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return `rgba(0,0,0,${alpha})`
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

/** Lee una imagen y la reduce para guardarla como fondo sin agotar el almacenamiento. */
export async function imageToDataUrl(file: File, maxWidth = 1920): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxWidth / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo procesar la imagen.')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
