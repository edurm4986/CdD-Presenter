import type { BackgroundLayer, MediaFit, MediaInfo, SlideOverride, Song, Theme } from './types'

/** Escala por defecto: los fondos llenan pantalla (cover); videos e imágenes respetan su tamaño original 1:1 (scale-down). */
export function defaultMediaFit(m: Pick<MediaInfo, 'category' | 'isBackground' | 'fit'>): MediaFit {
  if (m.fit === 'scale-down' || m.fit === 'contain' || m.fit === 'cover' || m.fit === 'fill') return m.fit
  const isBg = m.category === 'bg-songs' || m.category === 'bg-bible' || (!m.category && m.isBackground)
  return isBg ? 'cover' : 'scale-down'
}

export function mediaToBackgroundLayer(m: MediaInfo): BackgroundLayer | null {
  if (m.kind === 'audio' || m.missing) return null
  return {
    mediaId: m.id,
    name: m.name,
    kind: m.kind,
    loop: true,
    muted: true,
    volume: 1,
    fit: defaultMediaFit(m)
  }
}

/** Resuelve el tema efectivo en cascada: Tema global -> Tema de canción -> Tema de diapositiva. */
export function resolveSongSlideTheme(globalTheme: Theme, song: Pick<Song, 'themeOverride' | 'slideOverrides'>, slideKey: string): Theme {
  const songTheme = song.themeOverride
  const slideTheme = song.slideOverrides?.[slideKey]?.theme
  if (!songTheme && !slideTheme) return globalTheme
  return {
    ...globalTheme,
    ...(songTheme ?? {}),
    ...(slideTheme ?? {})
  }
}

export interface ResolvedBackground {
  background: BackgroundLayer | null
  source: 'slide' | 'song' | 'fallback'
  /** MediaInfo resuelto si proviene de slide o song. */
  media?: MediaInfo
  /** Si el slide o canción referenciaba un mediaId inexistente o missing. */
  missingId?: string
}

/**
 * Resuelve el fondo efectivo de una diapositiva de canción:
 * 1. Override de diapositiva:
 *    - null => explícitamente sin fondo multimedia (solo color del tema)
 *    - string => usa ese medio si existe y no está missing
 * 2. Fondo por defecto de la canción (defaultBgId)
 * 3. Fallback: mantiene el fondo actual en vivo (fallbackBg)
 */
export function resolveSongSlideBackground(
  song: Pick<Song, 'defaultBgId' | 'slideOverrides'>,
  slideKey: string,
  mediaById: ReadonlyMap<string, MediaInfo>,
  fallbackBg: BackgroundLayer | null
): ResolvedBackground {
  const ov = song.slideOverrides?.[slideKey]
  if (ov && 'bgId' in ov && ov.bgId !== undefined) {
    if (ov.bgId === null) {
      return { background: null, source: 'slide' }
    }
    const found = mediaById.get(ov.bgId)
    const layer = found ? mediaToBackgroundLayer(found) : null
    if (layer && found) {
      return { background: layer, source: 'slide', media: found }
    }
    // Fallback al fondo de canción o al actual si el archivo falta
    if (song.defaultBgId) {
      const songMedia = mediaById.get(song.defaultBgId)
      const songLayer = songMedia ? mediaToBackgroundLayer(songMedia) : null
      if (songLayer && songMedia) {
        return { background: songLayer, source: 'song', media: songMedia, missingId: ov.bgId }
      }
    }
    return { background: fallbackBg, source: 'fallback', missingId: ov.bgId }
  }

  if (song.defaultBgId) {
    const found = mediaById.get(song.defaultBgId)
    const layer = found ? mediaToBackgroundLayer(found) : null
    if (layer && found) {
      return { background: layer, source: 'song', media: found }
    }
    return { background: fallbackBg, source: 'fallback', missingId: song.defaultBgId }
  }

  return { background: fallbackBg, source: 'fallback' }
}

/**
 * Resuelve el fondo efectivo para proyección de Biblia.
 * Si el operador eligió manualmente un fondo durante este mismo pasaje (manualOverrideActive),
 * se respeta el fondo actual; de lo contrario, se aplica defaultBibleBgId si existe y es válido.
 */
export function resolveBibleBackground(
  defaultBibleBgId: string | null,
  mediaById: ReadonlyMap<string, MediaInfo>,
  currentBg: BackgroundLayer | null,
  manualOverrideActive: boolean
): BackgroundLayer | null {
  if (manualOverrideActive) return currentBg
  if (!defaultBibleBgId) return currentBg
  const found = mediaById.get(defaultBibleBgId)
  const layer = found ? mediaToBackgroundLayer(found) : null
  return layer ?? currentBg
}

function cleanOverride(ov: SlideOverride): SlideOverride | null {
  const next: SlideOverride = {}
  if ('bgId' in ov && ov.bgId !== undefined) next.bgId = ov.bgId
  if (ov.theme) {
    const cleanedTheme: Partial<Theme> = {}
    for (const [k, v] of Object.entries(ov.theme)) {
      if (v !== undefined) (cleanedTheme as Record<string, unknown>)[k] = v
    }
    if (Object.keys(cleanedTheme).length > 0) next.theme = cleanedTheme
  }
  return Object.keys(next).length > 0 ? next : null
}

/** Aplica cambios de fondo y/o tema parcial a múltiples diapositivas de una canción. */
export function applySlideOverrides(
  song: Song,
  keys: string[],
  patch: {
    /** '__inherit__' quita el override de fondo; null fuerza sin fondo; string asigna mediaId. */
    bgId?: string | null | '__inherit__'
    /** null limpia el tema parcial de la diapositiva; Partial<Theme> mezcla propiedades (undefined borra una propiedad). */
    theme?: Partial<Record<keyof Theme, Theme[keyof Theme] | undefined>> | null
  }
): Song {
  if (keys.length === 0) return song
  const nextMap: Record<string, SlideOverride> = { ...(song.slideOverrides ?? {}) }
  for (const key of keys) {
    const cur: SlideOverride = { ...(nextMap[key] ?? {}) }
    if (patch.bgId === '__inherit__') {
      delete cur.bgId
    } else if (patch.bgId !== undefined) {
      cur.bgId = patch.bgId
    }
    if (patch.theme === null) {
      delete cur.theme
    } else if (patch.theme) {
      const merged: Record<string, unknown> = { ...(cur.theme ?? {}) }
      for (const [k, v] of Object.entries(patch.theme)) {
        if (v === undefined) delete merged[k]
        else merged[k] = v
      }
      cur.theme = merged as Partial<Theme>
    }
    const cleaned = cleanOverride(cur)
    if (cleaned) nextMap[key] = cleaned
    else delete nextMap[key]
  }
  return {
    ...song,
    slideOverrides: Object.keys(nextMap).length > 0 ? nextMap : undefined
  }
}

/** Elimina por completo las personalizaciones de las diapositivas indicadas. */
export function clearSlideOverrides(song: Song, keys: string[]): Song {
  if (!song.slideOverrides || keys.length === 0) return song
  const nextMap = { ...song.slideOverrides }
  for (const key of keys) delete nextMap[key]
  return {
    ...song,
    slideOverrides: Object.keys(nextMap).length > 0 ? nextMap : undefined
  }
}
