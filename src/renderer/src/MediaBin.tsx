import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { defaultMediaFit } from '@shared/presentation'
import type { MediaCategory, MediaFit, MediaInfo, MediaKind } from '@shared/types'
import { IconAudio, IconPlus, IconTrash } from './Icons'
import { mediaUrl, thumbUrl } from './theme'

type MediaFilter = 'all' | 'bg-songs' | 'bg-bible' | MediaKind

interface Props {
  media: MediaInfo[]
  activeBgId: string | null
  activeAudioId: string | null
  logoMediaId: string | null
  defaultBibleBgId: string | null
  height: number
  onImport: (category?: MediaCategory) => Promise<void>
  onOpenFreeBackgrounds: (category: 'bg-songs' | 'bg-bible') => void
  onRefresh: () => Promise<void>
  onSelect: (m: MediaInfo) => void
  onLive: (m: MediaInfo) => void
  onPreview: (m: MediaInfo) => void
  onSetCategory: (m: MediaInfo, category: MediaCategory) => Promise<void>
  onSetFit: (m: MediaInfo, fit: MediaFit) => Promise<void>
  onSetDefaultBibleBg: (m: MediaInfo | null) => void
  onSetLogo: (m: MediaInfo) => void
  onOptimizeVideo: (m: MediaInfo) => void
  onAddToPlaylist: (m: MediaInfo) => void
  onRemove: (id: string) => Promise<void>
}

function categoryOf(m: MediaInfo): MediaCategory {
  if (m.kind === 'audio') return 'general'
  if (m.category === 'bg-songs' || m.category === 'bg-bible' || m.category === 'general') return m.category
  return m.isBackground ? 'bg-songs' : 'general'
}

async function captureVideoThumb(id: string): Promise<string | null> {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    v.src = mediaUrl(id)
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
    const timeout = window.setTimeout(() => {
      clean()
      resolve(null)
    }, 8000)
    v.onloadeddata = () => {
      v.currentTime = Math.min(1, Number.isFinite(v.duration) ? v.duration * 0.1 : 0)
    }
    v.onseeked = () => {
      window.clearTimeout(timeout)
      try {
        const w = 320
        const h = Math.max(1, Math.round((v.videoHeight / (v.videoWidth || 16)) * w)) || 180
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const ctx = c.getContext('2d')
        if (!ctx) return resolve(null)
        ctx.drawImage(v, 0, 0, w, h)
        const data = c.toDataURL('image/jpeg', 0.78)
        clean()
        resolve(data)
      } catch {
        clean()
        resolve(null)
      }
    }
    v.onerror = () => {
      window.clearTimeout(timeout)
      clean()
      resolve(null)
    }
  })
}

export function MediaBin({
  media,
  activeBgId,
  activeAudioId,
  logoMediaId,
  defaultBibleBgId,
  height,
  onImport,
  onOpenFreeBackgrounds,
  onRefresh,
  onSelect,
  onLive,
  onPreview,
  onSetCategory,
  onSetFit,
  onSetDefaultBibleBg,
  onSetLogo,
  onOptimizeVideo,
  onAddToPlaylist,
  onRemove
}: Props): JSX.Element {
  const [filter, setFilter] = useState<MediaFilter>('bg-songs')
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState<{ item: MediaInfo; x: number; y: number } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const attempted = useRef(new Set<string>())

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return
    const rect = menuRef.current.getBoundingClientRect()
    const nx = Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8))
    const ny = Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8))
    if (nx !== menu.x || ny !== menu.y) {
      setMenu((cur) => (cur ? { ...cur, x: nx, y: ny } : null))
    }
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const close = (): void => setMenu(null)
    window.addEventListener('click', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', close)
    }
  }, [menu])

  // Genera miniaturas automáticamente para videos recién importados
  useEffect(() => {
    let alive = true
    const pending = media.filter((m) => m.kind === 'video' && !m.hasThumb && !m.missing && !attempted.current.has(m.id))
    if (pending.length === 0) return
    void (async () => {
      let generated = false
      for (const m of pending.slice(0, 6)) {
        if (!alive) return
        attempted.current.add(m.id)
        const data = await captureVideoThumb(m.id)
        if (data && alive) {
          await window.api.media.setThumb(m.id, data).catch(() => undefined)
          generated = true
        }
      }
      if (generated && alive) await onRefresh()
    })()
    return () => {
      alive = false
    }
  }, [media, onRefresh])

  // Separación estricta: Fondos y Fondos Biblias NO se mezclan con Videos ni con Imágenes
  const bgSongsCount = media.filter((m) => categoryOf(m) === 'bg-songs').length
  const bgBibleCount = media.filter((m) => categoryOf(m) === 'bg-bible').length
  const videoCount = media.filter((m) => m.kind === 'video' && categoryOf(m) === 'general').length
  const imageCount = media.filter((m) => m.kind === 'image' && categoryOf(m) === 'general').length
  const audioCount = media.filter((m) => m.kind === 'audio').length

  const visible = media.filter((m) => {
    const cat = categoryOf(m)
    if (filter === 'bg-songs' && cat !== 'bg-songs') return false
    if (filter === 'bg-bible' && cat !== 'bg-bible') return false
    if (filter === 'video' && (m.kind !== 'video' || cat !== 'general')) return false
    if (filter === 'image' && (m.kind !== 'image' || cat !== 'general')) return false
    if (filter === 'audio' && m.kind !== 'audio') return false
    if (query.trim() && !m.name.toLowerCase().includes(query.trim().toLowerCase())) return false
    return true
  })

  const importCategory: MediaCategory =
    filter === 'bg-bible' ? 'bg-bible' : filter === 'bg-songs' ? 'bg-songs' : 'general'

  const categoryTitle: Record<MediaFilter, string> = {
    all: 'Todos los medios',
    'bg-songs': 'Fondos (bucle silencioso para canciones)',
    'bg-bible': 'Fondos Biblias (bucle silencioso para versículos)',
    video: 'Videos (anuncios y contenido con sonido)',
    image: 'Imágenes (anuncios y gráficos)',
    audio: 'Audio (música de fondo)'
  }

  const addButtonLabel: Record<MediaFilter, string> = {
    'bg-songs': '+ Agregar fondos',
    'bg-bible': '+ Agregar fondos Biblia',
    video: '+ Agregar videos',
    image: '+ Agregar imágenes',
    audio: '+ Agregar audio',
    all: '+ Agregar medios'
  }

  const openMenu = (item: MediaInfo, x: number, y: number): void => {
    setMenu({ item, x: Math.max(8, x), y: Math.max(8, y) })
  }

  return (
    <div className="media-bin" style={{ height }}>
      <div className="media-bin-side">
        <div className="side-title">
          <span>MEDIOS</span>
          <button
            className="icon-btn"
            onClick={() => void onImport(importCategory)}
            title={addButtonLabel[filter]}
          >
            <IconPlus />
          </button>
        </div>
        <div className="media-side-list">
          {(
            [
              ['bg-songs', 'Fondos', bgSongsCount],
              ['bg-bible', 'Fondos Biblias', bgBibleCount],
              ['video', 'Videos', videoCount],
              ['image', 'Imágenes', imageCount],
              ['audio', 'Audio', audioCount],
              ['all', 'Todos', media.length]
            ] as const
          ).map(([k, label, count]) => (
            <button key={k} className={`side-item ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>
              <span className="truncate">{label}</span>
              <span className="count">{count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="media-bin-main">
        {/* Barra superior fija siempre visible para agregar más medios */}
        <div className="media-bin-toolbar">
          <span className="muted truncate">{categoryTitle[filter]}</span>
          <div className="row gap">
            <input
              className="mini-search"
              style={{ width: 150 }}
              value={query}
              placeholder="Filtrar…"
              onChange={(e) => setQuery(e.target.value)}
            />
            {(filter === 'bg-songs' || filter === 'bg-bible' || filter === 'all') && (
              <button
                className="btn small accent-outline"
                onClick={() => onOpenFreeBackgrounds(filter === 'bg-bible' ? 'bg-bible' : 'bg-songs')}
                title="Instalar fondos animados/HD gratis en 1 clic o descargar de páginas gratuitas"
              >
                ✨ Fondos gratis
              </button>
            )}
            <button className="btn primary small" onClick={() => void onImport(importCategory)}>
              {addButtonLabel[filter]}
            </button>
          </div>
        </div>

        <div className="media-bin-grid">
          {visible.length === 0 ? (
            <div className="media-empty">
              <p className="muted">
                {filter === 'bg-songs'
                  ? 'Sin fondos todavía. Usa "+ Agregar fondos" para importar videos o imágenes de fondo.'
                  : filter === 'bg-bible'
                    ? 'Sin fondos para Biblias todavía. Usa "+ Agregar fondos Biblia" y luego clic derecho para marcar uno como fondo por defecto.'
                    : filter === 'video'
                      ? 'Sin videos de anuncios. Usa "+ Agregar videos" para agregar videos con sonido para la congregación.'
                      : 'No hay archivos en esta categoría.'}
              </p>
            </div>
          ) : (
            visible.map((m) => {
              const cat = categoryOf(m)
              const active = m.id === activeBgId || m.id === activeAudioId
              const isLogo = m.id === logoMediaId
              const isDefaultBible = m.id === defaultBibleBgId
              const draggable = m.kind !== 'audio' && !m.missing
              return (
                <div
                  key={m.id}
                  className={`media-card ${active ? 'active' : ''} ${m.missing ? 'missing' : ''}`}
                  draggable={draggable}
                  onDragStart={(e) => {
                    if (!draggable) return
                    e.dataTransfer.setData('application/x-cdd-media-id', m.id)
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                  onClick={() => !m.missing && onSelect(m)}
                  onDoubleClick={() => !m.missing && onLive(m)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    openMenu(m, e.clientX, e.clientY)
                  }}
                  title={
                    m.missing
                      ? 'Archivo no encontrado en el disco'
                      : m.kind === 'audio'
                        ? `${m.name} — 1 clic: Previa · Doble clic: Reproducir en vivo`
                        : `${m.name} — 1 clic: Previa · Doble clic: Público · Arrastra sobre una diapositiva para asignarlo · Clic derecho: menú`
                  }
                >
                  <div className="media-thumb">
                    {m.kind === 'image' && !m.missing && <img src={mediaUrl(m.id)} alt={m.name} loading="lazy" />}
                    {m.kind === 'video' && m.hasThumb && !m.missing && (
                      <img src={thumbUrl(m.id)} alt={m.name} loading="lazy" />
                    )}
                    {m.kind === 'video' && !m.hasThumb && <div className="media-placeholder">VIDEO</div>}
                    {m.kind === 'audio' && (
                      <div className="media-placeholder">
                        <IconAudio size={28} />
                      </div>
                    )}
                    <div className="media-badges">
                      <span className={`media-badge ${m.kind}`}>
                        {m.kind === 'video' ? 'VID' : m.kind === 'image' ? 'IMG' : 'AUD'}
                      </span>
                      {cat === 'bg-songs' && <span className="media-badge bg-tag">FONDO</span>}
                      {cat === 'bg-bible' && <span className="media-badge bible-bg-tag">BIBLIA</span>}
                      {isDefaultBible && <span className="media-badge bible-def-tag">DEF. BIBLIA</span>}
                      {isLogo && <span className="media-badge logo-tag">LOGO</span>}
                    </div>
                    <div className="media-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        className="icon-btn"
                        title="Opciones (Categoría, Fondo Biblia, Logo, Programa, Tamaño, Eliminar)"
                        onClick={(e) => {
                          const r = e.currentTarget.getBoundingClientRect()
                          openMenu(m, r.left, r.bottom + 4)
                        }}
                      >
                        ⋯
                      </button>
                      <button
                        className="icon-btn danger"
                        title="Eliminar de Medios…"
                        onClick={() => void onRemove(m.id)}
                      >
                        <IconTrash size={11} />
                      </button>
                    </div>
                  </div>
                  <div className="media-name">{m.name}</div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Menú contextual seguro de Medios (sin borrados accidentales al dar clic) */}
      {menu && (
        <div
          ref={menuRef}
          className="context-menu"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="context-title truncate">{menu.item.name}</div>
          <button
            onClick={() => {
              onPreview(menu.item)
              setMenu(null)
            }}
          >
            Ver en Previa
          </button>
          <button
            onClick={() => {
              onLive(menu.item)
              setMenu(null)
            }}
          >
            Enviar al Público
          </button>
          <button
            onClick={() => {
              onAddToPlaylist(menu.item)
              setMenu(null)
            }}
          >
            + Agregar al programa
          </button>
          {menu.item.kind !== 'audio' && (
            <>
              <div className="context-sep" />
              {categoryOf(menu.item) !== 'bg-songs' && (
                <button
                  onClick={() => {
                    void onSetCategory(menu.item, 'bg-songs')
                    setMenu(null)
                  }}
                >
                  Mover a Fondos
                </button>
              )}
              {categoryOf(menu.item) !== 'bg-bible' && (
                <button
                  onClick={() => {
                    void onSetCategory(menu.item, 'bg-bible')
                    setMenu(null)
                  }}
                >
                  Mover a Fondos Biblias
                </button>
              )}
              {categoryOf(menu.item) !== 'general' && (
                <button
                  onClick={() => {
                    void onSetCategory(menu.item, 'general')
                    setMenu(null)
                  }}
                >
                  Mover a {menu.item.kind === 'video' ? 'Videos' : 'Imágenes'}
                </button>
              )}
              <div className="context-sep" />
              <button
                onClick={() => {
                  onSetDefaultBibleBg(menu.item.id === defaultBibleBgId ? null : menu.item)
                  setMenu(null)
                }}
              >
                {menu.item.id === defaultBibleBgId
                  ? 'Quitar como fondo por defecto de Biblias'
                  : 'Usar como fondo por defecto de Biblias'}
              </button>
              <button
                onClick={() => {
                  onSetLogo(menu.item)
                  setMenu(null)
                }}
              >
                Usar como Logo de la iglesia
              </button>
              {menu.item.kind === 'video' && (
                <button
                  onClick={() => {
                    onOptimizeVideo(menu.item)
                    setMenu(null)
                  }}
                >
                  Optimizar resolución (1080p / 720p)…
                </button>
              )}
              <div className="context-sep" />
              <div className="menu-section-label">Tamaño en pantalla</div>
              {(
                [
                  ['scale-down', 'Original 1:1 (sin agrandar)'],
                  ['contain', 'Ajustar a pantalla'],
                  ['cover', 'Llenar pantalla'],
                  ['fill', 'Estirar a pantalla']
                ] as const
              ).map(([fitVal, fitLabel]) => {
                const curFit = defaultMediaFit(menu.item)
                return (
                  <button
                    key={fitVal}
                    onClick={() => {
                      void onSetFit(menu.item, fitVal)
                      setMenu(null)
                    }}
                  >
                    {curFit === fitVal ? `✓ ${fitLabel}` : fitLabel}
                  </button>
                )
              })}
            </>
          )}
          <div className="context-sep" />
          <button
            className="danger-item"
            onClick={() => {
              const id = menu.item.id
              setMenu(null)
              void onRemove(id)
            }}
          >
            Eliminar de Medios…
          </button>
        </div>
      )}
    </div>
  )
}
