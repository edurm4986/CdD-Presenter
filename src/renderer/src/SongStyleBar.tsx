import { useMemo } from 'react'
import type { FontInfo, MediaInfo, Song, SongSlide, Theme } from '@shared/types'
import { SYSTEM_FONTS } from './theme'

interface Props {
  song: Song
  slides: SongSlide[]
  selectedKeys: string[]
  media: MediaInfo[]
  fonts: FontInfo[]
  globalTheme: Theme
  onUpdateSong: (updated: Song) => void
  onApplySelection: (patch: {
    bgId?: string | null | '__inherit__'
    theme?: Partial<Record<keyof Theme, Theme[keyof Theme] | undefined>> | null
  }) => void
  onClearSelectionOverrides: () => void
  onSelectAll: () => void
  onSelectSection: () => void
  onClearSelection: () => void
}

export function SongStyleBar({
  song,
  slides,
  selectedKeys,
  media,
  fonts,
  globalTheme,
  onUpdateSong,
  onApplySelection,
  onClearSelectionOverrides,
  onSelectAll,
  onSelectSection,
  onClearSelection
}: Props): JSX.Element {
  const visualMedia = useMemo(() => {
    const valid = media.filter((m) => m.kind !== 'audio' && !m.missing)
    const bgSongs = valid.filter((m) => m.category === 'bg-songs' || (!m.category && m.isBackground))
    const bgBible = valid.filter((m) => m.category === 'bg-bible')
    const others = valid.filter((m) => !bgSongs.includes(m) && !bgBible.includes(m))
    return { bgSongs, bgBible, others }
  }, [media])

  const hasSelection = selectedKeys.length > 0
  const firstSelectedOv = hasSelection ? song.slideOverrides?.[selectedKeys[0]] : undefined

  const selBgValue =
    firstSelectedOv && 'bgId' in firstSelectedOv && firstSelectedOv.bgId !== undefined
      ? firstSelectedOv.bgId === null
        ? '__none__'
        : firstSelectedOv.bgId
      : '__inherit__'

  const selFontValue = firstSelectedOv?.theme?.fontFamily ?? '__inherit__'
  const selColorValue = firstSelectedOv?.theme?.color ?? song.themeOverride?.color ?? globalTheme.color
  const selUpper = firstSelectedOv?.theme?.uppercase
  const selBold = firstSelectedOv?.theme?.bold
  const selAlign = firstSelectedOv?.theme?.align

  const songFontValue = song.themeOverride?.fontFamily ?? '__inherit__'
  const songBgValue = song.defaultBgId ?? '__none__'

  const renderMediaOptions = (): JSX.Element => (
    <>
      {visualMedia.bgSongs.length > 0 && (
        <optgroup label="Fondos">
          {visualMedia.bgSongs.map((m) => (
            <option key={m.id} value={m.id}>
              {m.kind === 'video' ? '🎬 ' : '🖼 '}
              {m.name}
            </option>
          ))}
        </optgroup>
      )}
      {visualMedia.bgBible.length > 0 && (
        <optgroup label="Fondos Biblias">
          {visualMedia.bgBible.map((m) => (
            <option key={m.id} value={m.id}>
              {m.kind === 'video' ? '🎬 ' : '🖼 '}
              {m.name}
            </option>
          ))}
        </optgroup>
      )}
      {visualMedia.others.length > 0 && (
        <optgroup label="Otros videos / imágenes">
          {visualMedia.others.map((m) => (
            <option key={m.id} value={m.id}>
              {m.kind === 'video' ? '🎬 ' : '🖼 '}
              {m.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )

  const renderFontOptions = (): JSX.Element => (
    <>
      {fonts.length > 0 && (
        <optgroup label="Mis tipografías">
          {fonts.map((f) => (
            <option key={f.id} value={f.family}>
              {f.family}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Del sistema">
        {SYSTEM_FONTS.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </optgroup>
    </>
  )

  return (
    <div className="song-style-bar">
      {/* Fila 1: Defaults de la canción completa */}
      <div className="style-row">
        <span className="style-section-tag">CANCIÓN</span>
        <label className="style-control">
          <span>Fondo por defecto</span>
          <select
            value={songBgValue}
            onChange={(e) => {
              const v = e.target.value
              onUpdateSong({ ...song, defaultBgId: v === '__none__' ? null : v })
            }}
          >
            <option value="__none__">Sin fondo asignado (usar actual)</option>
            {renderMediaOptions()}
          </select>
        </label>

        <label className="style-control">
          <span>Tipografía canción</span>
          <select
            value={songFontValue}
            onChange={(e) => {
              const v = e.target.value
              const nextTheme = { ...(song.themeOverride ?? {}) }
              if (v === '__inherit__') delete nextTheme.fontFamily
              else nextTheme.fontFamily = v
              onUpdateSong({
                ...song,
                themeOverride: Object.keys(nextTheme).length > 0 ? nextTheme : undefined
              })
            }}
          >
            <option value="__inherit__">Heredar tema global ({globalTheme.fontFamily})</option>
            {renderFontOptions()}
          </select>
        </label>

        <div className="row gap" style={{ marginLeft: 'auto' }}>
          <button className="btn tiny" onClick={onSelectAll} disabled={slides.length === 0}>
            Sel. todas
          </button>
          {hasSelection && (
            <>
              <button className="btn tiny" onClick={onSelectSection} title="Seleccionar todas las diapositivas de la misma sección">
                Sel. sección
              </button>
              <button className="btn tiny" onClick={onClearSelection}>
                Limpiar sel.
              </button>
            </>
          )}
        </div>
      </div>

      {/* Fila 2: Overrides para las diapositivas seleccionadas */}
      {hasSelection ? (
        <div className="style-row selection-row">
          <span className="style-section-tag sel">
            {selectedKeys.length} {selectedKeys.length === 1 ? 'DIAPOSITIVA' : 'DIAPOSITIVAS'}
          </span>

          <label className="style-control">
            <span>Fondo</span>
            <select
              value={selBgValue}
              onChange={(e) => {
                const v = e.target.value
                onApplySelection({
                  bgId: v === '__inherit__' ? '__inherit__' : v === '__none__' ? null : v
                })
              }}
            >
              <option value="__inherit__">Heredar de la canción</option>
              <option value="__none__">Sin fondo (solo color)</option>
              {renderMediaOptions()}
            </select>
          </label>

          <label className="style-control">
            <span>Tipografía</span>
            <select
              value={selFontValue}
              onChange={(e) => {
                const v = e.target.value
                onApplySelection({
                  theme: { fontFamily: v === '__inherit__' ? undefined : v }
                })
              }}
            >
              <option value="__inherit__">Heredar</option>
              {renderFontOptions()}
            </select>
          </label>

          <label className="style-control compact" title="Color de texto para las diapositivas seleccionadas">
            <span>Color</span>
            <input
              type="color"
              value={selColorValue}
              onChange={(e) => onApplySelection({ theme: { color: e.target.value } })}
            />
          </label>

          <div className="segmented">
            {(['left', 'center', 'right'] as const).map((a) => (
              <button
                key={a}
                className={selAlign === a ? 'active' : ''}
                title={`Alineación ${a === 'left' ? 'izquierda' : a === 'center' ? 'centro' : 'derecha'}`}
                onClick={() => onApplySelection({ theme: { align: selAlign === a ? undefined : a } })}
              >
                {a === 'left' ? 'Izq' : a === 'center' ? 'Cen' : 'Der'}
              </button>
            ))}
          </div>

          <button
            className={`btn tiny ${selBold === true ? 'primary' : ''}`}
            title="Alternar negrita solo en la selección"
            onClick={() =>
              onApplySelection({
                theme: { bold: selBold === undefined ? !globalTheme.bold : selBold ? false : undefined }
              })
            }
          >
            <b>N</b>
          </button>

          <button
            className={`btn tiny ${selUpper === true ? 'primary' : ''}`}
            title="Alternar mayúsculas solo en la selección"
            onClick={() =>
              onApplySelection({
                theme: { uppercase: selUpper === undefined ? !globalTheme.uppercase : selUpper ? false : undefined }
              })
            }
          >
            MAYÚS
          </button>

          <button
            className="btn tiny danger"
            style={{ marginLeft: 'auto' }}
            onClick={onClearSelectionOverrides}
            title="Quitar fondos y estilos personalizados de estas diapositivas"
          >
            Restablecer
          </button>
        </div>
      ) : (
        <div className="style-hint muted">
          Haz clic en diapositivas (o usa <b>Shift+Clic</b> para elegir un rango como 1–3) para asignarles fondos o tipografías distintas. También puedes arrastrar un fondo desde Medios directamente sobre una diapositiva.
        </div>
      )}
    </div>
  )
}
