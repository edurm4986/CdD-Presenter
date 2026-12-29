import { describe, expect, it } from 'vitest'
import {
  applySlideOverrides,
  clearSlideOverrides,
  defaultMediaFit,
  resolveBibleBackground,
  resolveSongSlideBackground,
  resolveSongSlideTheme
} from '@shared/presentation'
import type { BackgroundLayer, MediaInfo, Song, Theme } from '@shared/types'

const BASE_THEME: Theme = {
  fontFamily: 'Helvetica Neue',
  fontSize: 7,
  refFontSize: 3.8,
  color: '#ffffff',
  refColor: '#f5c542',
  bgColor: '#0e1726',
  bgImage: null,
  align: 'center',
  vAlign: 'center',
  bold: true,
  italic: false,
  uppercase: true,
  shadow: true,
  padding: 7,
  lineHeight: 1.24,
  boxColor: null,
  boxOpacity: 0.75,
  refPosition: 'bottom',
  showNumbers: false
}

const MEDIA: MediaInfo[] = [
  { id: 'bg-a', name: 'Fondo A', kind: 'video', size: 100, addedAt: 1, missing: false, hasThumb: true, category: 'bg-songs', isBackground: true },
  { id: 'bg-b', name: 'Fondo B', kind: 'image', size: 100, addedAt: 2, missing: false, hasThumb: false, category: 'bg-songs', isBackground: true },
  { id: 'bg-bible', name: 'Fondo Biblia', kind: 'video', size: 100, addedAt: 3, missing: false, hasThumb: true, category: 'bg-bible', isBackground: true },
  { id: 'bg-missing', name: 'Borrado', kind: 'video', size: 100, addedAt: 4, missing: true, hasThumb: false, category: 'bg-songs', isBackground: true }
]

const MEDIA_MAP = new Map(MEDIA.map((m) => [m.id, m]))

const FALLBACK_BG: BackgroundLayer = {
  mediaId: 'live-current',
  name: 'Actual',
  kind: 'video',
  loop: true,
  muted: true,
  volume: 1
}

function makeSong(): Song {
  return {
    id: 'song-1',
    title: 'Cuán Grande Es Él',
    author: '',
    copyright: '',
    ccli: '',
    key: '',
    tempo: '',
    notes: '',
    sections: [{ id: 's1', name: 'Verso 1', text: 'Uno\n\nDos\n\nTres\n\nCuatro' }],
    arrangement: [],
    createdAt: 1,
    updatedAt: 1
  }
}

describe('presentación: herencia en cascada para canciones', () => {
  it('resuelve tema en cascada: global -> canción -> diapositiva', () => {
    const song: Song = {
      ...makeSong(),
      themeOverride: { fontFamily: 'Montserrat', color: '#ffeeaa' },
      slideOverrides: {
        '0-3': { theme: { fontFamily: 'Georgia', uppercase: false } }
      }
    }

    const t0 = resolveSongSlideTheme(BASE_THEME, song, '0-0')
    expect(t0.fontFamily).toBe('Montserrat')
    expect(t0.color).toBe('#ffeeaa')
    expect(t0.uppercase).toBe(true)

    const t3 = resolveSongSlideTheme(BASE_THEME, song, '0-3')
    expect(t3.fontFamily).toBe('Georgia')
    expect(t3.color).toBe('#ffeeaa')
    expect(t3.uppercase).toBe(false)
  })

  it('permite fondo por defecto de canción y distintos fondos por rangos de diapositivas', () => {
    let song: Song = { ...makeSong(), defaultBgId: 'bg-a' }
    song = applySlideOverrides(song, ['0-0', '0-1', '0-2'], { bgId: 'bg-a' })
    song = applySlideOverrides(song, ['0-3'], { bgId: 'bg-b' })

    expect(resolveSongSlideBackground(song, '0-0', MEDIA_MAP, FALLBACK_BG).background?.mediaId).toBe('bg-a')
    expect(resolveSongSlideBackground(song, '0-2', MEDIA_MAP, FALLBACK_BG).background?.mediaId).toBe('bg-a')
    expect(resolveSongSlideBackground(song, '0-3', MEDIA_MAP, FALLBACK_BG).background?.mediaId).toBe('bg-b')

    // Forzar sin fondo (null) en una diapositiva específica
    song = applySlideOverrides(song, ['0-2'], { bgId: null })
    const r2 = resolveSongSlideBackground(song, '0-2', MEDIA_MAP, FALLBACK_BG)
    expect(r2.background).toBeNull()
    expect(r2.source).toBe('slide')

    // Volver a heredar de la canción
    song = applySlideOverrides(song, ['0-2'], { bgId: '__inherit__' })
    const r2Back = resolveSongSlideBackground(song, '0-2', MEDIA_MAP, FALLBACK_BG)
    expect(r2Back.background?.mediaId).toBe('bg-a')
    expect(r2Back.source).toBe('song')
  })

  it('hace fallback seguro si un fondo asignado está missing', () => {
    const song: Song = {
      ...makeSong(),
      defaultBgId: 'bg-a',
      slideOverrides: { '0-0': { bgId: 'bg-missing' } }
    }
    const res = resolveSongSlideBackground(song, '0-0', MEDIA_MAP, FALLBACK_BG)
    expect(res.background?.mediaId).toBe('bg-a')
    expect(res.missingId).toBe('bg-missing')
  })

  it('limpia overrides de diapositivas seleccionadas', () => {
    let song = applySlideOverrides(makeSong(), ['0-0', '0-1'], { bgId: 'bg-b', theme: { fontFamily: 'Arial' } })
    song = clearSlideOverrides(song, ['0-0'])
    expect(song.slideOverrides?.['0-0']).toBeUndefined()
    expect(song.slideOverrides?.['0-1']?.bgId).toBe('bg-b')
    song = clearSlideOverrides(song, ['0-1'])
    expect(song.slideOverrides).toBeUndefined()
  })
})

describe('presentación: fondo por defecto para Biblias', () => {
  it('aplica el fondo por defecto de Biblia cuando no hay override manual activo', () => {
    const bg = resolveBibleBackground('bg-bible', MEDIA_MAP, FALLBACK_BG, false)
    expect(bg?.mediaId).toBe('bg-bible')
    expect(bg?.loop).toBe(true)
    expect(bg?.muted).toBe(true)
  })

  it('respeta el fondo elegido manualmente mientras se navega el mismo pasaje', () => {
    const bg = resolveBibleBackground('bg-bible', MEDIA_MAP, FALLBACK_BG, true)
    expect(bg?.mediaId).toBe('live-current')
  })

  it('mantiene el fondo actual si el fondo de Biblia no existe o está missing', () => {
    expect(resolveBibleBackground('bg-missing', MEDIA_MAP, FALLBACK_BG, false)?.mediaId).toBe('live-current')
    expect(resolveBibleBackground(null, MEDIA_MAP, FALLBACK_BG, false)?.mediaId).toBe('live-current')
  })
})

describe('presentación: escala por defecto de medios (defaultMediaFit)', () => {
  it('usa scale-down (Original 1:1 sin agrandar) para imágenes y videos generales', () => {
    const img: MediaInfo = {
      id: 'img-1',
      name: 'Nino_Nina.jpg',
      kind: 'image',
      size: 5000,
      addedAt: 1,
      missing: false,
      hasThumb: false,
      category: 'general',
      isBackground: false
    }
    const vid: MediaInfo = { ...img, id: 'vid-1', kind: 'video' }
    expect(defaultMediaFit(img)).toBe('scale-down')
    expect(defaultMediaFit(vid)).toBe('scale-down')
  })

  it('usa cover para fondos de canciones y Biblias, y respeta fit personalizado', () => {
    expect(defaultMediaFit(MEDIA[0])).toBe('cover')
    expect(defaultMediaFit(MEDIA[2])).toBe('cover')
    expect(defaultMediaFit({ ...MEDIA[0], fit: 'contain' })).toBe('contain')
    expect(defaultMediaFit({ ...MEDIA[0], fit: 'fill' })).toBe('fill')
  })
})
