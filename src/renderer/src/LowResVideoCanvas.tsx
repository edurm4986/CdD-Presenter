import { useEffect, useRef, useState } from 'react'
import type { MediaFit } from '@shared/types'
import {
  acquirePreviewVideo,
  releasePreviewVideo,
  syncPreviewVideoPause,
  syncPreviewVideoTime
} from './previewVideoPool'
import { thumbUrl } from './theme'

/** Resolución interna fija 360p (16:9) y 15 FPS para movimiento ligero en vistas previas sin cargar la GPU. */
const PREVIEW_W = 640
const PREVIEW_H = 360
const FRAME_INTERVAL_MS = 66 // ~15 fps

interface Props {
  mediaId: string
  loop: boolean
  fit: MediaFit
  /** Si se pasa desde EN VIVO, sincroniza pausa/reproducción con la salida real. */
  paused?: boolean
  /** Tiempo actual en segundos de la salida real (solo para sincronizar saltos grandes). */
  syncTime?: number
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  fit: MediaFit
): boolean {
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh || video.readyState < 2) return false

  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H)

  let dw = PREVIEW_W
  let dh = PREVIEW_H
  if (fit === 'fill') {
    dw = PREVIEW_W
    dh = PREVIEW_H
  } else if (fit === 'cover') {
    const scale = Math.max(PREVIEW_W / vw, PREVIEW_H / vh)
    dw = vw * scale
    dh = vh * scale
  } else if (fit === 'contain') {
    const scale = Math.min(PREVIEW_W / vw, PREVIEW_H / vh)
    dw = vw * scale
    dh = vh * scale
  } else {
    // scale-down: representa una pantalla 1080p reducida a 360p (factor 1/3)
    const refScale = PREVIEW_H / 1080
    const natW = vw * refScale
    const natH = vh * refScale
    const containScale = Math.min(PREVIEW_W / vw, PREVIEW_H / vh)
    if (natW <= PREVIEW_W && natH <= PREVIEW_H) {
      dw = natW
      dh = natH
    } else {
      dw = vw * containScale
      dh = vh * containScale
    }
  }

  const dx = (PREVIEW_W - dw) / 2
  const dy = (PREVIEW_H - dh) / 2
  ctx.drawImage(video, dx, dy, dw, dh)
  return true
}

/**
 * Renderiza una vista previa en movimiento a 360p @ 15fps sobre un <canvas> 2D.
 * No crea capas de video DirectComposition y comparte un único decodificador por mediaId.
 */
export function LowResVideoCanvas({ mediaId, loop, fit, paused, syncTime }: Props): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const fitRef = useRef<MediaFit>(fit)
  fitRef.current = fit
  const [hasFrame, setHasFrame] = useState(false)

  useEffect(() => {
    setHasFrame(false)
    const video = acquirePreviewVideo(mediaId, loop)
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { alpha: false }) ?? null

    let drawn = false
    const tick = (): void => {
      if (document.hidden || !ctx) return
      if (drawFrame(ctx, video, fitRef.current) && !drawn) {
        drawn = true
        setHasFrame(true)
      }
    }

    const onLoaded = (): void => tick()
    video.addEventListener('loadeddata', onLoaded)
    tick()
    const timer = window.setInterval(tick, FRAME_INTERVAL_MS)

    const onVisibility = (): void => {
      if (document.hidden) video.pause()
      else if (!paused) void video.play().catch(() => undefined)
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.clearInterval(timer)
      video.removeEventListener('loadeddata', onLoaded)
      document.removeEventListener('visibilitychange', onVisibility)
      releasePreviewVideo(mediaId)
    }
  }, [mediaId, loop])

  useEffect(() => {
    if (typeof paused === 'boolean') syncPreviewVideoPause(mediaId, paused)
  }, [mediaId, paused])

  useEffect(() => {
    if (typeof syncTime === 'number') syncPreviewVideoTime(mediaId, syncTime)
  }, [mediaId, syncTime])

  return (
    <>
      {!hasFrame && (
        <img
          className="slide-bg-media"
          style={{ objectFit: fit }}
          src={thumbUrl(mediaId)}
          alt=""
          draggable={false}
          onError={(e) => {
            e.currentTarget.style.display = 'none'
          }}
        />
      )}
      <canvas
        ref={canvasRef}
        width={PREVIEW_W}
        height={PREVIEW_H}
        className="slide-bg-media"
        style={{
          objectFit: 'fill',
          opacity: hasFrame ? 1 : 0
        }}
      />
    </>
  )
}
