import { mediaUrl } from './theme'

export interface VideoMeta {
  width: number
  height: number
  duration: number
}

/** Inspecciona dimensiones y duración reales de un video sin dejar decodificadores abiertos. */
export async function probeVideoMeta(mediaId: string): Promise<VideoMeta | null> {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    v.muted = true
    v.preload = 'metadata'
    const clean = (): void => {
      try {
        v.pause()
        v.removeAttribute('src')
        v.load()
      } catch {
        /* ignorar */
      }
    }
    const timer = window.setTimeout(() => {
      clean()
      resolve(null)
    }, 8000)

    v.onloadedmetadata = () => {
      window.clearTimeout(timer)
      const meta: VideoMeta = {
        width: v.videoWidth || 0,
        height: v.videoHeight || 0,
        duration: Number.isFinite(v.duration) ? v.duration : 0
      }
      clean()
      resolve(meta.width > 0 && meta.height > 0 ? meta : null)
    }
    v.onerror = () => {
      window.clearTimeout(timer)
      clean()
      resolve(null)
    }
    v.src = mediaUrl(mediaId)
  })
}

export function formatResolutionLabel(w: number, h: number): string {
  const maxDim = Math.max(w, h)
  if (maxDim >= 7000) return `${w}×${h} (8K)`
  if (maxDim >= 3600) return `${w}×${h} (4K)`
  if (maxDim >= 2400) return `${w}×${h} (2K)`
  if (h >= 1000) return `${w}×${h} (1080p)`
  if (h >= 700) return `${w}×${h} (720p)`
  return `${w}×${h}`
}

/**
 * Re-codifica un video de fondo (silencioso) a una altura máxima (1080p o 720p)
 * usando Canvas + MediaRecorder 100% offline (sin requerir FFmpeg externo).
 */
export async function transcodeBackgroundVideo(
  mediaId: string,
  targetHeight: 1080 | 720,
  onProgress: (pct: number) => void,
  signal: AbortSignal
): Promise<{ bytes: Uint8Array; thumbDataUrl: string; width: number; height: number }> {
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  v.src = mediaUrl(mediaId)

  const cleanupVideo = (): void => {
    try {
      v.pause()
      v.removeAttribute('src')
      v.load()
    } catch {
      /* ignorar */
    }
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const onAbort = (): void => reject(new Error('Optimización cancelada.'))
      signal.addEventListener('abort', onAbort, { once: true })
      v.onloadeddata = () => {
        signal.removeEventListener('abort', onAbort)
        resolve()
      }
      v.onerror = () => {
        signal.removeEventListener('abort', onAbort)
        reject(new Error('No se pudo leer el video para optimizarlo.'))
      }
    })

    const srcW = v.videoWidth || 1920
    const srcH = v.videoHeight || 1080
    const scale = Math.min(1, targetHeight / srcH)
    // Dimensiones pares para máxima compatibilidad con codecs de video
    const outW = Math.max(2, Math.round((srcW * scale) / 2) * 2)
    const outH = Math.max(2, Math.round((srcH * scale) / 2) * 2)

    const canvas = document.createElement('canvas')
    canvas.width = outW
    canvas.height = outH
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('No se pudo inicializar el lienzo 2D.')

    // Captura miniatura limpia
    ctx.drawImage(v, 0, 0, outW, outH)
    const tCanvas = document.createElement('canvas')
    tCanvas.width = 320
    tCanvas.height = Math.max(1, Math.round((outH / outW) * 320))
    tCanvas.getContext('2d')?.drawImage(canvas, 0, 0, tCanvas.width, tCanvas.height)
    const thumbDataUrl = tCanvas.toDataURL('image/jpeg', 0.8)

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm'
    const bitrate = targetHeight === 1080 ? 5_500_000 : 2_800_000
    const stream = canvas.captureStream(30)
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate })
    const chunks: BlobPart[] = []
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data)
    }

    const done = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))
      recorder.onerror = () => reject(new Error('Error al codificar el video optimizado.'))
    })

    const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 10
    v.currentTime = 0
    recorder.start()
    await v.play()

    await new Promise<void>((resolve, reject) => {
      let raf = 0
      const stopAll = (): void => {
        if (raf) window.cancelAnimationFrame(raf)
      }
      const onAbort = (): void => {
        stopAll()
        try {
          recorder.stop()
        } catch {
          /* ignorar */
        }
        reject(new Error('Optimización cancelada.'))
      }
      signal.addEventListener('abort', onAbort, { once: true })

      const drawLoop = (): void => {
        if (signal.aborted) return
        if (v.ended) {
          onProgress(100)
          signal.removeEventListener('abort', onAbort)
          resolve()
          return
        }
        ctx.drawImage(v, 0, 0, outW, outH)
        onProgress(Math.min(99, Math.round((v.currentTime / duration) * 100)))
        raf = window.requestAnimationFrame(drawLoop)
      }
      raf = window.requestAnimationFrame(drawLoop)
    })

    if (recorder.state !== 'inactive') recorder.stop()
    stream.getTracks().forEach((tr) => tr.stop())
    const blob = await done
    const bytes = new Uint8Array(await blob.arrayBuffer())
    return { bytes, thumbDataUrl, width: outW, height: outH }
  } finally {
    cleanupVideo()
  }
}
