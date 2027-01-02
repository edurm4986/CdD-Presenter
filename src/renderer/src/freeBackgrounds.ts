import type { MediaCategory } from '@shared/types'

export interface FreeBgPreset {
  id: string
  name: string
  desc: string
  kind: 'video' | 'image'
  recommendedCategory: Extract<MediaCategory, 'bg-songs' | 'bg-bible'>
  /** Dibuja un frame determinista en el instante t ∈ [0, 1) para bucle perfecto. */
  render: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void
}

export interface FreeBgWebsite {
  name: string
  badge: string
  desc: string
  url: string
  quickLinks: { label: string; url: string }[]
}

/** Generador pseudoaleatorio determinista (Mulberry32) para bucles suaves y repetibles. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number, strength = 0.55): void {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.15, w * 0.5, h * 0.5, w * 0.72)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, `rgba(0,0,0,${strength})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

function drawParticlesScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  opts: {
    topColor: string
    midColor: string
    botColor: string
    colors: string[]
    seed: number
    count: number
    rise: boolean
  }
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, opts.topColor)
  bg.addColorStop(0.55, opts.midColor)
  bg.addColorStop(1, opts.botColor)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Resplandores ambientales lentos (bucle perfecto con sin/cos(2πt))
  const angle = t * Math.PI * 2
  const glow1 = ctx.createRadialGradient(
    w * (0.3 + 0.08 * Math.sin(angle)),
    h * (0.4 + 0.06 * Math.cos(angle)),
    0,
    w * 0.3,
    h * 0.4,
    w * 0.55
  )
  glow1.addColorStop(0, opts.colors[0] + '38')
  glow1.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow1
  ctx.fillRect(0, 0, w, h)

  const rand = mulberry32(opts.seed)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < opts.count; i++) {
    const x0 = rand()
    const y0 = rand()
    const size = (0.004 + rand() * 0.022) * Math.min(w, h)
    const speed = 1 + Math.floor(rand() * 2) // entero para loop exacto
    const sway = (rand() - 0.5) * 0.04
    const phase = rand() * Math.PI * 2
    const col = opts.colors[Math.floor(rand() * opts.colors.length)]
    const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(angle + phase))

    const x = ((x0 + sway * Math.sin(angle + phase) + 1) % 1) * w
    const y = opts.rise ? ((y0 - t * speed + 10) % 1) * h : ((y0 + 0.02 * Math.cos(angle + phase) + 1) % 1) * h

    const g = ctx.createRadialGradient(x, y, 0, x, y, size)
    g.addColorStop(0, col + Math.round(alpha * 255).toString(16).padStart(2, '0'))
    g.addColorStop(0.45, col + Math.round(alpha * 110).toString(16).padStart(2, '0'))
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, size, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  drawVignette(ctx, w, h, 0.52)
}

function drawAuroraScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#040b18')
  bg.addColorStop(0.6, '#0a1f38')
  bg.addColorStop(1, '#05101f')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  const angle = t * Math.PI * 2
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const bands = [
    { y: 0.36, amp: 0.08, c1: 'rgba(16, 185, 129, 0.34)', c2: 'rgba(56, 189, 248, 0.0)', phase: 0 },
    { y: 0.48, amp: 0.09, c1: 'rgba(56, 189, 248, 0.32)', c2: 'rgba(99, 102, 241, 0.0)', phase: 2.1 },
    { y: 0.58, amp: 0.06, c1: 'rgba(139, 92, 246, 0.25)', c2: 'rgba(16, 185, 129, 0.0)', phase: 4.2 }
  ]
  for (const b of bands) {
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += Math.max(12, Math.floor(w / 48))) {
      const nx = x / w
      const yy =
        h * b.y +
        Math.sin(nx * Math.PI * 2.2 + angle + b.phase) * h * b.amp +
        Math.cos(nx * Math.PI * 3.5 - angle + b.phase) * h * (b.amp * 0.4)
      ctx.lineTo(x, yy)
    }
    ctx.lineTo(w, h)
    ctx.closePath()
    const g = ctx.createLinearGradient(0, h * (b.y - 0.15), 0, h * (b.y + 0.32))
    g.addColorStop(0, b.c2)
    g.addColorStop(0.45, b.c1)
    g.addColorStop(1, b.c2)
    ctx.fillStyle = g
    ctx.fill()
  }
  ctx.restore()
  drawVignette(ctx, w, h, 0.55)
}

function drawGloryRaysScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#1e1206')
  bg.addColorStop(0.5, '#120a04')
  bg.addColorStop(1, '#070402')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  const angle = t * Math.PI * 2
  const cx = w * 0.5
  const cy = -h * 0.15

  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  for (let i = 0; i < 9; i++) {
    const baseA = Math.PI * 0.22 + (i / 8) * Math.PI * 0.56
    const a = baseA + 0.03 * Math.sin(angle + i * 0.9)
    const spread = 0.055 + 0.015 * Math.cos(angle + i * 1.3)
    const len = h * 1.5
    const alpha = 0.08 + 0.06 * (0.5 + 0.5 * Math.sin(angle + i * 1.7))

    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(a - spread) * len, cy + Math.sin(a - spread) * len)
    ctx.lineTo(cx + Math.cos(a + spread) * len, cy + Math.sin(a + spread) * len)
    ctx.closePath()
    const g = ctx.createLinearGradient(cx, 0, cx, h)
    g.addColorStop(0, `rgba(251, 191, 36, ${alpha * 1.6})`)
    g.addColorStop(0.7, `rgba(245, 158, 11, ${alpha * 0.45})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fill()
  }
  ctx.restore()
  drawVignette(ctx, w, h, 0.5)
}

function drawCrossLightImage(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#0f172a')
  bg.addColorStop(0.55, '#1e293b')
  bg.addColorStop(1, '#090d16')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.44, 0, w * 0.5, h * 0.44, w * 0.42)
  glow.addColorStop(0, 'rgba(253, 224, 71, 0.28)')
  glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.12)')
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)

  // Cruz sutil centrada
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)'
  const armW = Math.round(w * 0.022)
  ctx.fillRect(w * 0.5 - armW / 2, h * 0.18, armW, h * 0.64)
  ctx.fillRect(w * 0.5 - w * 0.13, h * 0.36, w * 0.26, armW)
  drawVignette(ctx, w, h, 0.58)
}

function drawParchmentBibleImage(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.05, w * 0.5, h * 0.5, w * 0.72)
  bg.addColorStop(0, '#2c2219')
  bg.addColorStop(0.65, '#1a140f')
  bg.addColorStop(1, '#0c0907')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Marco sutil dorado clásico
  ctx.strokeStyle = 'rgba(217, 179, 108, 0.22)'
  ctx.lineWidth = Math.max(2, w * 0.002)
  const pad = Math.round(Math.min(w, h) * 0.045)
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2)
  drawVignette(ctx, w, h, 0.45)
}

function drawSunriseHopeImage(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#0c1a35')
  bg.addColorStop(0.48, '#2b3a67')
  bg.addColorStop(0.76, '#7c3f2c')
  bg.addColorStop(1, '#1a1014')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  const sun = ctx.createRadialGradient(w * 0.5, h * 0.78, 0, w * 0.5, h * 0.78, w * 0.45)
  sun.addColorStop(0, 'rgba(253, 186, 116, 0.45)')
  sun.addColorStop(0.45, 'rgba(245, 158, 11, 0.16)')
  sun.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, w, h)
  drawVignette(ctx, w, h, 0.48)
}

function drawDarkGridImage(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#0b101b')
  bg.addColorStop(0.5, '#111827')
  bg.addColorStop(1, '#070a12')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)'
  ctx.lineWidth = 1
  const step = Math.max(24, Math.round(w / 24))
  for (let x = 0; x < w; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
    ctx.stroke()
  }
  for (let y = 0; y < h; y += step) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
  drawVignette(ctx, w, h, 0.6)
}

export const FREE_BG_PRESETS: FreeBgPreset[] = [
  {
    id: 'gold-particles',
    name: 'Partículas Doradas (Adoración)',
    desc: 'Video animado en bucle suave · Destellos dorados cálidos',
    kind: 'video',
    recommendedCategory: 'bg-songs',
    render: (ctx, w, h, t) =>
      drawParticlesScene(ctx, w, h, t, {
        topColor: '#120b03',
        midColor: '#1f1407',
        botColor: '#090602',
        colors: ['#fbbf24', '#f59e0b', '#fde68a'],
        seed: 101,
        count: 55,
        rise: true
      })
  },
  {
    id: 'celestial-aurora',
    name: 'Aurora Celestial (Azul)',
    desc: 'Video animado en bucle suave · Ondas luminosas tranquilas',
    kind: 'video',
    recommendedCategory: 'bg-songs',
    render: drawAuroraScene
  },
  {
    id: 'starry-night',
    name: 'Noche Estrellada (Contemplación)',
    desc: 'Video animado en bucle suave · Estrellas titilantes sobre azul profundo',
    kind: 'video',
    recommendedCategory: 'bg-songs',
    render: (ctx, w, h, t) =>
      drawParticlesScene(ctx, w, h, t, {
        topColor: '#040814',
        midColor: '#0c1833',
        botColor: '#040711',
        colors: ['#e0f2fe', '#93c5fd', '#c4b5fd'],
        seed: 202,
        count: 70,
        rise: false
      })
  },
  {
    id: 'purple-worship',
    name: 'Púrpura Culto (Alabanza)',
    desc: 'Video animado en bucle suave · Bokeh violeta y rosa cálido',
    kind: 'video',
    recommendedCategory: 'bg-songs',
    render: (ctx, w, h, t) =>
      drawParticlesScene(ctx, w, h, t, {
        topColor: '#130720',
        midColor: '#230d38',
        botColor: '#0b0514',
        colors: ['#c084fc', '#e879f9', '#818cf8'],
        seed: 303,
        count: 50,
        rise: true
      })
  },
  {
    id: 'glory-rays',
    name: 'Rayos de Gloria (Ámbar)',
    desc: 'Video animado en bucle suave · Haces de luz cálida',
    kind: 'video',
    recommendedCategory: 'bg-songs',
    render: drawGloryRaysScene
  },
  {
    id: 'bible-motion-blue',
    name: 'Biblia Azul Noche (Animado)',
    desc: 'Video animado discreto · Alto contraste ideal para versículos',
    kind: 'video',
    recommendedCategory: 'bg-bible',
    render: (ctx, w, h, t) =>
      drawParticlesScene(ctx, w, h, t, {
        topColor: '#071121',
        midColor: '#0c1a30',
        botColor: '#050b16',
        colors: ['#38bdf8', '#60a5fa', '#bae6fd'],
        seed: 404,
        count: 28,
        rise: true
      })
  },
  {
    id: 'bible-classic-navy',
    name: 'Biblia Clásica Azul Profundo',
    desc: 'Imagen HD 1080p · Máxima legibilidad para lectura bíblica',
    kind: 'image',
    recommendedCategory: 'bg-bible',
    render: (ctx, w, h) =>
      drawParticlesScene(ctx, w, h, 0.2, {
        topColor: '#081224',
        midColor: '#10213d',
        botColor: '#060c18',
        colors: ['#38bdf8', '#93c5fd'],
        seed: 505,
        count: 18,
        rise: false
      })
  },
  {
    id: 'bible-parchment',
    name: 'Pergamino Oscuro (Biblia)',
    desc: 'Imagen HD 1080p · Marco dorado sutil para citas bíblicas',
    kind: 'image',
    recommendedCategory: 'bg-bible',
    render: (ctx, w, h) => drawParchmentBibleImage(ctx, w, h)
  },
  {
    id: 'cross-light',
    name: 'Cruz Minimalista en Luz',
    desc: 'Imagen HD 1080p · Silueta sutil de cruz con resplandor',
    kind: 'image',
    recommendedCategory: 'bg-bible',
    render: (ctx, w, h) => drawCrossLightImage(ctx, w, h)
  },
  {
    id: 'sunrise-hope',
    name: 'Amanecer de Esperanza',
    desc: 'Imagen HD 1080p · Horizonte cálido dorado y azul',
    kind: 'image',
    recommendedCategory: 'bg-songs',
    render: (ctx, w, h) => drawSunriseHopeImage(ctx, w, h)
  },
  {
    id: 'purple-bokeh-hd',
    name: 'Adoración Púrpura HD',
    desc: 'Imagen HD 1080p · Bokeh suave sin movimiento (0% GPU)',
    kind: 'image',
    recommendedCategory: 'bg-songs',
    render: (ctx, w, h) =>
      drawParticlesScene(ctx, w, h, 0.35, {
        topColor: '#160926',
        midColor: '#291142',
        botColor: '#0d0618',
        colors: ['#a855f7', '#ec4899', '#6366f1'],
        seed: 606,
        count: 42,
        rise: false
      })
  },
  {
    id: 'dark-cabin-grid',
    name: 'Cabina Oscura Elegante',
    desc: 'Imagen HD 1080p · Malla sutil para predicación y Biblia',
    kind: 'image',
    recommendedCategory: 'bg-bible',
    render: (ctx, w, h) => drawDarkGridImage(ctx, w, h)
  }
]

/** Genera un PNG 1920x1080 y su miniatura JPG. */
export async function generatePresetImage(
  preset: FreeBgPreset
): Promise<{ bytes: Uint8Array; thumbDataUrl: string }> {
  const canvas = document.createElement('canvas')
  canvas.width = 1920
  canvas.height = 1080
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo inicializar el lienzo 2D.')
  preset.render(ctx, 1920, 1080, 0.25)

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Error al codificar PNG.'))), 'image/png')
  )
  const bytes = new Uint8Array(await blob.arrayBuffer())

  const tCanvas = document.createElement('canvas')
  tCanvas.width = 320
  tCanvas.height = 180
  tCanvas.getContext('2d')?.drawImage(canvas, 0, 0, 320, 180)
  const thumbDataUrl = tCanvas.toDataURL('image/jpeg', 0.8)

  return { bytes, thumbDataUrl }
}

/** Genera un video WebM 1280x720 en bucle perfecto de 5 segundos (~25 fps) + miniatura JPG. */
export async function generatePresetVideo(
  preset: FreeBgPreset,
  onProgress?: (pct: number) => void
): Promise<{ bytes: Uint8Array; thumbDataUrl: string }> {
  const W = 1280
  const H = 720
  const DURATION_MS = 5000
  const FPS = 25

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo inicializar el lienzo 2D.')

  // Miniatura del primer frame
  preset.render(ctx, W, H, 0.2)
  const tCanvas = document.createElement('canvas')
  tCanvas.width = 320
  tCanvas.height = 180
  tCanvas.getContext('2d')?.drawImage(canvas, 0, 0, 320, 180)
  const thumbDataUrl = tCanvas.toDataURL('image/jpeg', 0.8)

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
    ? 'video/webm;codecs=vp8'
    : 'video/webm'

  const stream = canvas.captureStream(FPS)
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 })
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data)
  }

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))
    recorder.onerror = () => reject(new Error('Error al grabar el video animado.'))
  })

  recorder.start()
  const start = performance.now()
  await new Promise<void>((resolve) => {
    const step = (): void => {
      const elapsed = performance.now() - start
      if (elapsed >= DURATION_MS) {
        onProgress?.(100)
        resolve()
        return
      }
      const t = (elapsed / DURATION_MS) % 1
      preset.render(ctx, W, H, t)
      onProgress?.(Math.min(99, Math.round((elapsed / DURATION_MS) * 100)))
      window.setTimeout(step, Math.round(1000 / FPS))
    }
    step()
  })

  recorder.stop()
  stream.getTracks().forEach((tr) => tr.stop())
  const blob = await done
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return { bytes, thumbDataUrl }
}

export const FREE_BG_WEBSITES: FreeBgWebsite[] = [
  {
    name: 'Pixabay Videos',
    badge: '100% Gratis · Sin registro',
    desc: 'Miles de videos en bucle (MP4 HD/4K) libres de derechos para uso en iglesias sin atribución.',
    url: 'https://pixabay.com/es/videos/search/worship%20background/',
    quickLinks: [
      { label: 'Partículas doradas', url: 'https://pixabay.com/es/videos/search/golden%20particles/' },
      { label: 'Fondos adoración', url: 'https://pixabay.com/es/videos/search/abstract%20light%20background/' },
      { label: 'Cielos y naturaleza', url: 'https://pixabay.com/es/videos/search/peaceful%20nature%20sky/' },
      { label: 'Fondos oscuros Biblia', url: 'https://pixabay.com/es/videos/search/dark%20abstract%20loop/' }
    ]
  },
  {
    name: 'Pexels Videos',
    badge: '100% Gratis · HD / 4K',
    desc: 'Videos e imágenes de alta calidad de uso libre para proyecciones y transmisiones en vivo.',
    url: 'https://www.pexels.com/es-es/buscar/videos/abstract%20background/',
    quickLinks: [
      { label: 'Luces y bokeh', url: 'https://www.pexels.com/es-es/buscar/videos/bokeh%20lights/' },
      { label: 'Estrellas y cielo', url: 'https://www.pexels.com/es-es/buscar/videos/night%20stars/' },
      { label: 'Nubes y amanecer', url: 'https://www.pexels.com/es-es/buscar/videos/sunrise%20clouds/' },
      { label: 'Texturas oscuras', url: 'https://www.pexels.com/es-es/buscar/videos/dark%20background/' }
    ]
  },
  {
    name: 'Church Motion Graphics (CMG Free)',
    badge: 'Especial para Iglesias',
    desc: 'Paquete oficial gratuito de fondos en movimiento diseñados específicamente para letras y Biblias en iglesias.',
    url: 'https://www.churchmotiongraphics.com/free-worship-media/',
    quickLinks: [
      { label: 'Fondos gratis CMG', url: 'https://www.churchmotiongraphics.com/free-worship-media/' }
    ]
  },
  {
    name: 'Mixkit',
    badge: '100% Gratis · Sin marca de agua',
    desc: 'Videos de fondo en bucle MP4 descargables en 1 clic sin crear cuenta.',
    url: 'https://mixkit.co/free-stock-video/background/',
    quickLinks: [
      { label: 'Fondos abstractos', url: 'https://mixkit.co/free-stock-video/abstract/' },
      { label: 'Naturaleza', url: 'https://mixkit.co/free-stock-video/nature/' },
      { label: 'Luces', url: 'https://mixkit.co/free-stock-video/lights/' }
    ]
  },
  {
    name: 'Coverr',
    badge: '100% Gratis · Loops MP4',
    desc: 'Videos cortos en bucle listos para usar detrás de canciones y anuncios.',
    url: 'https://coverr.co/stock-video-footage/backgrounds',
    quickLinks: [{ label: 'Ver fondos gratis', url: 'https://coverr.co/stock-video-footage/backgrounds' }]
  },
  {
    name: 'Life.Church Open Network',
    badge: 'Recursos gratuitos para Iglesias',
    desc: 'Gráficos, fondos de sermones y recursos audiovisuales gratuitos creados para iglesias.',
    url: 'https://open.life.church/categories/352-church-media',
    quickLinks: [{ label: 'Abrir recursos de iglesia', url: 'https://open.life.church/categories/352-church-media' }]
  }
]
