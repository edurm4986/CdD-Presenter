import { useEffect, useRef, useState } from 'react'
import { formatDuration } from '@shared/timers'
import type { MediaCategory, MediaInfo } from '@shared/types'
import { formatResolutionLabel, transcodeBackgroundVideo, type VideoMeta } from './videoOptimizer'

export interface OptimizeCandidate {
  media: MediaInfo
  meta: VideoMeta
  category: MediaCategory
}

interface Props {
  candidate: OptimizeCandidate
  onDone: () => Promise<void>
  onClose: () => void
  notify: (msg: string, kind?: 'error' | 'ok' | 'info') => void
}

export function VideoOptimizeModal({ candidate, onDone, onClose, notify }: Props): JSX.Element {
  const { media, meta, category } = candidate
  const [quality, setQuality] = useState<'1080' | '720' | 'original'>(meta.height > 1080 ? '1080' : '720')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const run = async (): Promise<void> => {
    if (quality === 'original') {
      onClose()
      return
    }
    const targetHeight = quality === '1080' ? 1080 : 720
    const controller = new AbortController()
    abortRef.current = controller
    setBusy(true)
    setProgress(0)
    try {
      const { bytes, thumbDataUrl, width, height } = await transcodeBackgroundVideo(
        media.id,
        targetHeight,
        setProgress,
        controller.signal
      )
      const cleanBase = media.name.replace(/\s*\((?:4K|8K|2K|1080p|720p)\)\s*$/i, '').trim()
      const newName = `${cleanBase} (${targetHeight}p)`
      const targetCat: MediaCategory = category === 'bg-bible' || category === 'bg-songs' ? category : 'bg-songs'
      await window.api.media.saveGenerated(newName, 'webm', bytes, targetCat, thumbDataUrl)
      // Reemplaza la referencia pesada en la biblioteca (no borra el archivo original en el disco del usuario)
      await window.api.media.remove(media.id)
      await onDone()
      notify(`"${newName}" optimizado a ${width}×${height} para proyección fluida.`, 'ok')
      onClose()
    } catch (e) {
      if (!controller.signal.aborted) {
        notify(e instanceof Error ? e.message : String(e), 'error')
      }
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  const cancel = (): void => {
    if (busy) {
      abortRef.current?.abort()
      setBusy(false)
      notify('Optimización cancelada; se mantuvo el video original.', 'info')
    }
    onClose()
  }

  const mb = (media.size / (1024 * 1024)).toFixed(1)

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="modal-card prompt-modal" style={{ width: 'min(500px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>Optimizar calidad de video de fondo</strong>
          <button className="icon-btn" onClick={cancel} title="Cerrar">
            ×
          </button>
        </div>

        <div className="prompt-body">
          <div className="opt-summary">
            <strong className="truncate">{media.name}</strong>
            <div className="row gap wrap" style={{ marginTop: 4, fontSize: 12 }}>
              <span className="meta-pill">{formatResolutionLabel(meta.width, meta.height)}</span>
              {meta.duration > 0 && <span className="meta-pill">{formatDuration(Math.round(meta.duration) * 1000)}</span>}
              <span className="meta-pill">{mb} MB</span>
            </div>
          </div>

          <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.45 }}>
            {meta.height > 1080
              ? 'Este video supera 1080p (4K/8K). Para evitar sobrecarga de GPU y lentitud en bucles de adoración o Biblia, te recomendamos optimizarlo a 1080p (tu archivo original en disco no se modifica).'
              : 'Puedes reducir la resolución de este fondo para ahorrar memoria y CPU en equipos sencillos (tu archivo original en disco no se modifica).'}
          </p>

          <div className="opt-choices">
            {meta.height > 1080 && (
              <label className={`opt-choice ${quality === '1080' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="vid-quality"
                  disabled={busy}
                  checked={quality === '1080'}
                  onChange={() => setQuality('1080')}
                />
                <div>
                  <strong>1080p Full HD (Recomendado)</strong>
                  <small className="muted">Calidad nítida para proyectores y TV · Reduce ~75% la carga frente a 4K</small>
                </div>
              </label>
            )}
            <label className={`opt-choice ${quality === '720' ? 'active' : ''}`}>
              <input
                type="radio"
                name="vid-quality"
                disabled={busy}
                checked={quality === '720'}
                onChange={() => setQuality('720')}
              />
              <div>
                <strong>720p HD Ligero</strong>
                <small className="muted">Máxima fluidez en PCs sencillas o con gráficos integrados</small>
              </div>
            </label>
            <label className={`opt-choice ${quality === 'original' ? 'active' : ''}`}>
              <input
                type="radio"
                name="vid-quality"
                disabled={busy}
                checked={quality === 'original'}
                onChange={() => setQuality('original')}
              />
              <div>
                <strong>Mantener original ({formatResolutionLabel(meta.width, meta.height)})</strong>
                <small className="muted">Sin convertir · Usa el archivo tal cual está</small>
              </div>
            </label>
          </div>

          {busy && (
            <div className="opt-progress">
              <div className="row between" style={{ fontSize: 12, marginBottom: 4 }}>
                <span>Optimizando video en tiempo real…</span>
                <strong>{progress}%</strong>
              </div>
              <div className="opt-bar">
                <div className="opt-bar-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={cancel}>
            {busy ? 'Cancelar' : 'Usar original'}
          </button>
          <button className="btn primary" disabled={busy} onClick={() => void run()}>
            {busy ? `Optimizando… ${progress}%` : quality === 'original' ? 'Mantener original' : `Optimizar a ${quality}p`}
          </button>
        </div>
      </div>
    </div>
  )
}
