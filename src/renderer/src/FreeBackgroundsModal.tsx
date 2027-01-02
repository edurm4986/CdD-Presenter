import { useEffect, useRef, useState } from 'react'
import type { MediaCategory } from '@shared/types'
import {
  FREE_BG_PRESETS,
  FREE_BG_WEBSITES,
  generatePresetImage,
  generatePresetVideo,
  type FreeBgPreset
} from './freeBackgrounds'

interface Props {
  initialCategory: Extract<MediaCategory, 'bg-songs' | 'bg-bible'>
  onInstalled: () => Promise<void>
  onClose: () => void
  notify: (msg: string, kind?: 'error' | 'ok' | 'info') => void
}

function PresetThumb({ preset }: { preset: FreeBgPreset }): JSX.Element {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!ctx) return
    preset.render(ctx, 280, 158, 0.25)
  }, [preset])
  return <canvas ref={ref} width={280} height={158} style={{ width: '100%', height: '100%', display: 'block' }} />
}

export function FreeBackgroundsModal({ initialCategory, onInstalled, onClose, notify }: Props): JSX.Element {
  const [tab, setTab] = useState<'included' | 'web'>('included')
  const [targetCat, setTargetCat] = useState<Extract<MediaCategory, 'bg-songs' | 'bg-bible'>>(initialCategory)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [progress, setProgress] = useState<number>(0)
  const [installedIds, setInstalledIds] = useState<Set<string>>(() => new Set())
  const [webQuery, setWebQuery] = useState('')

  const installPreset = async (preset: FreeBgPreset): Promise<void> => {
    if (busyId) return
    setBusyId(preset.id)
    setProgress(0)
    try {
      if (preset.kind === 'video') {
        const { bytes, thumbDataUrl } = await generatePresetVideo(preset, setProgress)
        await window.api.media.saveGenerated(preset.name, 'webm', bytes, targetCat, thumbDataUrl)
      } else {
        const { bytes, thumbDataUrl } = await generatePresetImage(preset)
        await window.api.media.saveGenerated(preset.name, 'png', bytes, targetCat, thumbDataUrl)
      }
      setInstalledIds((prev) => new Set(prev).add(preset.id))
      await onInstalled()
      notify(
        `"${preset.name}" agregado a ${targetCat === 'bg-bible' ? 'Fondos Biblias' : 'Fondos'}.`,
        'ok'
      )
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusyId(null)
      setProgress(0)
    }
  }

  const openWebSearch = (site: 'pixabay' | 'pexels'): void => {
    const q = webQuery.trim() || 'worship background'
    const url =
      site === 'pixabay'
        ? `https://pixabay.com/es/videos/search/${encodeURIComponent(q)}/`
        : `https://www.pexels.com/es-es/buscar/videos/${encodeURIComponent(q)}/`
    void window.api.shell.openExternal(url)
  }

  return (
    <div className="modal-backdrop" onClick={() => !busyId && onClose()}>
      <div className="modal-card free-bg-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>Fondos Gratis para Adoración y Biblias</strong>
          <button className="icon-btn" disabled={Boolean(busyId)} onClick={onClose} title="Cerrar">
            ×
          </button>
        </div>

        <div className="free-bg-tabs">
          <div className="segmented">
            <button className={tab === 'included' ? 'active' : ''} onClick={() => setTab('included')}>
              ✨ Fondos incluidos gratis (1 clic)
            </button>
            <button className={tab === 'web' ? 'active' : ''} onClick={() => setTab('web')}>
              🌐 Páginas gratis para descargar más
            </button>
          </div>
          {tab === 'included' && (
            <label className="row" style={{ gap: 6, fontSize: 12 }}>
              <span className="muted">Guardar en:</span>
              <select
                value={targetCat}
                disabled={Boolean(busyId)}
                onChange={(e) => setTargetCat(e.target.value as 'bg-songs' | 'bg-bible')}
              >
                <option value="bg-songs">Fondos (canciones)</option>
                <option value="bg-bible">Fondos Biblias</option>
              </select>
            </label>
          )}
        </div>

        <div className="free-bg-body">
          {tab === 'included' ? (
            <>
              <p className="muted" style={{ margin: '0 0 10px', fontSize: 12 }}>
                Todos estos fondos son <strong>100% gratuitos y libres de derechos</strong>. Los videos animados se
                generan en bucle perfecto HD (720p) en ~5 segundos; las imágenes HD (1080p) se instalan al instante.
              </p>
              <div className="free-bg-grid">
                {FREE_BG_PRESETS.map((p) => {
                  const isBusy = busyId === p.id
                  const isDone = installedIds.has(p.id)
                  return (
                    <div key={p.id} className="free-bg-card">
                      <div className="free-bg-thumb">
                        <PresetThumb preset={p} />
                        <span className={`media-badge ${p.kind}`} style={{ position: 'absolute', top: 6, left: 6 }}>
                          {p.kind === 'video' ? 'VIDEO LOOP' : 'IMAGEN HD'}
                        </span>
                        {p.recommendedCategory === 'bg-bible' && (
                          <span
                            className="media-badge bible-bg-tag"
                            style={{ position: 'absolute', top: 6, right: 6 }}
                          >
                            IDEAL BIBLIA
                          </span>
                        )}
                      </div>
                      <div className="free-bg-info">
                        <strong className="truncate">{p.name}</strong>
                        <small className="muted">{p.desc}</small>
                        <button
                          className={`btn small ${isDone ? '' : 'primary'}`}
                          disabled={Boolean(busyId)}
                          onClick={() => void installPreset(p)}
                          style={{ marginTop: 6, width: '100%' }}
                        >
                          {isBusy
                            ? p.kind === 'video'
                              ? `Generando video… ${progress}%`
                              : 'Guardando…'
                            : isDone
                              ? '✓ Agregado (agregar otra vez)'
                              : `+ Agregar a ${targetCat === 'bg-bible' ? 'Fondos Biblias' : 'Fondos'}`}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          ) : (
            <>
              <div className="free-bg-search-box">
                <strong style={{ fontSize: 12.5 }}>Buscador rápido de videos gratis (MP4 HD/4K)</strong>
                <div className="row gap" style={{ marginTop: 6 }}>
                  <input
                    className="grow"
                    value={webQuery}
                    placeholder="Ej: partículas doradas, cielo, adoración, fuego, océano, cruz…"
                    onChange={(e) => setWebQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && openWebSearch('pixabay')}
                  />
                  <button className="btn primary small" onClick={() => openWebSearch('pixabay')}>
                    Buscar en Pixabay
                  </button>
                  <button className="btn small" onClick={() => openWebSearch('pexels')}>
                    Buscar en Pexels
                  </button>
                </div>
                <small className="muted" style={{ display: 'block', marginTop: 5 }}>
                  Descarga el archivo MP4 o imagen en tu PC y luego pulsa <b>+ Agregar fondos</b> en Medios.
                </small>
              </div>

              <div className="free-web-list">
                {FREE_BG_WEBSITES.map((site) => (
                  <div key={site.name} className="free-web-card">
                    <div className="row between" style={{ gap: 8 }}>
                      <div className="row gap">
                        <strong>{site.name}</strong>
                        <span className="meta-pill">{site.badge}</span>
                      </div>
                      <button
                        className="btn primary small"
                        onClick={() => void window.api.shell.openExternal(site.url)}
                      >
                        Abrir sitio ↗
                      </button>
                    </div>
                    <p className="muted" style={{ margin: '4px 0 8px', fontSize: 12 }}>
                      {site.desc}
                    </p>
                    <div className="row gap wrap">
                      {site.quickLinks.map((lnk) => (
                        <button
                          key={lnk.label}
                          className="chip-btn"
                          onClick={() => void window.api.shell.openExternal(lnk.url)}
                        >
                          {lnk.label} ↗
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="modal-foot">
          <span className="muted" style={{ marginRight: 'auto', fontSize: 11.5 }}>
            100% legales y libres de derechos para uso en iglesias
          </span>
          <button className="btn" disabled={Boolean(busyId)} onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
