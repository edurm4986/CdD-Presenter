import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  applySlideOverrides,
  clearSlideOverrides,
  defaultMediaFit,
  resolveBibleBackground,
  resolveSongSlideBackground,
  resolveSongSlideTheme
} from '@shared/presentation'
import { stripRichTags } from '@shared/richText'
import { buildSlides, emptySong, shortLabel } from '@shared/songs'
import {
  EMPTY_OUTPUT,
  EMPTY_STAGE,
  type BibleBlock,
  type BibleInfo,
  type DisplayInfo,
  type MediaCategory,
  type MediaCommand,
  type MediaFit,
  type MediaInfo,
  type MediaProgress,
  type OutputRole,
  type OutputState,
  type OutputStatus,
  type Playlist,
  type PlaylistItem,
  type Presentation,
  type Song,
  type SongInfo,
  type Theme,
  type TimerState
} from '@shared/types'
import { AboutModal } from './AboutModal'
import { BibleTab } from './BibleTab'
import { FontsTab } from './FontsTab'
import { FreeBackgroundsModal } from './FreeBackgroundsModal'
import {
  IconAudio,
  IconBible,
  IconEdit,
  IconFont,
  IconLibrary,
  IconLogo,
  IconMedia,
  IconPlus,
  IconSearch,
  IconShow,
  IconTheme,
  IconTrash
} from './Icons'
import { LibraryTab } from './LibraryTab'
import { MediaBin } from './MediaBin'
import { ConfirmModal, PromptModal, type ConfirmConfig, type PromptConfig } from './PromptModal'
import { RichText } from './RichText'
import { RightPanel, type RightTool } from './RightPanel'
import { SettingsModal, UI_THEMES, type UiTheme } from './SettingsModal'
import { SongEditor } from './SongEditor'
import { SongStyleBar } from './SongStyleBar'
import { ThemesView } from './ThemesView'
import { VideoOptimizeModal, type OptimizeCandidate } from './VideoOptimizeModal'
import { WebSongSearch } from './WebSongSearch'
import { useFonts } from './fonts'
import { renderPdfToPngDataUrls } from './pdfRenderer'
import { cssFont, loadTheme, mediaUrl, presSlideUrl, saveTheme, THEME_PRESETS, thumbUrl } from './theme'
import { probeVideoMeta } from './videoOptimizer'

type View = 'show' | 'edit' | 'bible' | 'bibles' | 'fonts' | 'themes'
type MenuId = 'archivo' | 'editar' | 'ver' | 'proyeccion' | 'temas' | 'ajustes'

type LeftContextPayload =
  | { kind: 'song'; song: SongInfo }
  | { kind: 'presentation'; pres: Presentation }
  | { kind: 'playlist-item'; plId: string; item: PlaylistItem; idx: number; total: number }
  | { kind: 'playlist'; pl: Playlist }

type LeftContextMenu = LeftContextPayload & { x: number; y: number }
type Toast = { id: number; msg: string; kind: 'error' | 'ok' | 'info' }

type ActiveCue =
  | { kind: 'song'; song: Song }
  | { kind: 'bible'; itemId: string; title: string; blocks: BibleBlock[] }
  | { kind: 'media'; itemId: string; media: MediaInfo }
  | { kind: 'presentation'; pres: Presentation }

interface BibleSlideCard {
  key: string
  label: string
  previewText: string
  blocks: BibleBlock[]
}

const WINDOW_OUTPUT = -1
const LOGO_KEY = 'cdd.logoMediaId.v1'
const DEFAULT_BIBLE_BG_KEY = 'cdd.defaultBibleBgId.v1'
const LAYOUT_KEY = 'cdd.layout.v1'
const UI_THEME_KEY = 'cdd.uiTheme.v1'
const TIMERS_KEY = 'cdd.timers.v1'
const LAST_PLAYLIST_KEY = 'cdd.lastPlaylistId.v1'
const SLIDE_SCALE_KEY = 'cdd.slideScale.v1'
const TRANSITION_KEY = 'cdd.transition.v1'
const PREVIEW_MOTION_KEY = 'cdd.previewMotion.v1'

function loadPreviewMotion(): boolean {
  try {
    const v = localStorage.getItem(PREVIEW_MOTION_KEY)
    if (v === 'false') return false
  } catch {
    /* ignorar */
  }
  return true
}

function loadTransitionPrefs(): { transition: 'cut' | 'fade'; transitionDuration: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(TRANSITION_KEY) ?? '{}')
    const transition: 'cut' | 'fade' = raw.transition === 'cut' ? 'cut' : 'fade'
    const dur = Number(raw.transitionDuration)
    const transitionDuration = Number.isFinite(dur) && dur >= 200 && dur <= 2000 ? dur : 600
    return { transition, transitionDuration }
  } catch {
    return { transition: 'fade', transitionDuration: 600 }
  }
}

function loadSlideScale(): number {
  try {
    const v = Number(localStorage.getItem(SLIDE_SCALE_KEY))
    if (Number.isFinite(v) && v >= 150 && v <= 420) return v
  } catch {
    /* ignorar */
  }
  return 220
}

function loadUiTheme(): UiTheme {
  try {
    const v = localStorage.getItem(UI_THEME_KEY)
    if (v === 'light' || v === 'navy' || v === 'purple' || v === 'contrast') return v
  } catch {
    /* ignorar */
  }
  return 'dark'
}

function loadTimers(): TimerState[] {
  try {
    const raw = localStorage.getItem(TIMERS_KEY)
    if (!raw) return DEFAULT_TIMERS
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as TimerState[]) : DEFAULT_TIMERS
  } catch {
    return DEFAULT_TIMERS
  }
}

function loadLayout(): { left: number; right: number; media: number } {
  try {
    const v = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}')
    return {
      left: Math.min(460, Math.max(180, Number(v.left) || 240)),
      right: Math.min(580, Math.max(300, Number(v.right) || 355)),
      media: Math.min(480, Math.max(135, Number(v.media) || 215))
    }
  } catch {
    return { left: 240, right: 355, media: 215 }
  }
}
const DEFAULT_TIMERS: TimerState[] = [
  {
    id: 't-preshow',
    name: 'Pre-servicio',
    mode: 'countdown',
    seconds: 300,
    target: '10:00',
    running: false,
    startedAt: 0,
    accumulated: 0
  },
  {
    id: 't-sermon',
    name: 'Predicación',
    mode: 'countdown',
    seconds: 2400,
    target: '11:00',
    running: false,
    startedAt: 0,
    accumulated: 0
  }
]

const HOTKEYS = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L']

/** Convierte un bloque bíblico (posiblemente con rango de versículos y 2 versiones) en diapositivas individuales. */
function buildBibleSlides(blocks: BibleBlock[]): BibleSlideCard[] {
  const first = blocks[0]
  if (!first || first.verses.length === 0) return []
  // Extrae "Libro Capítulo" y "(VERSIÓN)" de la referencia, p.ej. "Juan 3:16-18 (RV1909)"
  const splitRef = (ref: string): { prefix: string; suffix: string } => {
    const m = /^(.*?):\d[^()]*(.*)$/.exec(ref)
    return m ? { prefix: m[1].trim(), suffix: m[2].trim() } : { prefix: ref, suffix: '' }
  }
  const metas = blocks.map((b) => splitRef(b.reference))
  return first.verses.map((v, idx) => {
    const perVersion: BibleBlock[] = []
    blocks.forEach((b, bi) => {
      const match = b.verses.find((x) => x.n === v.n) ?? b.verses[idx]
      if (!match) return
      const { prefix, suffix } = metas[bi]
      const ref = `${prefix}:${match.n}${suffix ? ` ${suffix}` : ''}`
      perVersion.push({ reference: ref, verses: [match] })
    })
    return {
      key: `bv-${v.n}-${idx}`,
      label: perVersion[0]?.reference ?? `Versículo ${v.n}`,
      previewText: perVersion.map((b) => b.verses.map((x) => x.text).join(' ')).join('\n'),
      blocks: perVersion
    }
  })
}

export function ControlApp(): JSX.Element {
  const fonts = useFonts()
  const [view, setView] = useState<View>('show')
  const [showMediaBin, setShowMediaBin] = useState(true)
  const [rightTool, setRightTool] = useState<RightTool>('theme')

  /* Datos */
  const [bibles, setBibles] = useState<BibleInfo[]>([])
  const [bibleRev, setBibleRev] = useState(0)
  const [songs, setSongs] = useState<SongInfo[]>([])
  const [presentations, setPresentations] = useState<Presentation[]>([])
  const [importingPres, setImportingPres] = useState(false)
  const [media, setMedia] = useState<MediaInfo[]>([])
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [logoMediaId, setLogoMediaId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LOGO_KEY) || null
    } catch {
      return null
    }
  })
  const [defaultBibleBgId, setDefaultBibleBgId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DEFAULT_BIBLE_BG_KEY) || null
    } catch {
      return null
    }
  })
  const bibleManualBgRef = useRef(false)

  /* Personalización por canción / diapositiva (estilo Holyrics) */
  const [customizeMode, setCustomizeMode] = useState(false)
  const [selectedSlideKeys, setSelectedSlideKeys] = useState<string[]>([])
  const [lastSelectedIdx, setLastSelectedIdx] = useState<number | null>(null)
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null)

  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media])

  /* Selección izquierda: por defecto abre el programa del servicio activo */
  const [source, setSource] = useState<'library' | 'presentations' | string>('pl-default')
  const [lastPlaylistId, setLastPlaylistId] = useState<string>('pl-default')
  const [itemFilter, setItemFilter] = useState('')
  const [activeCue, setActiveCue] = useState<ActiveCue | null>(null)
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(-1)
  const [linesPerSlide, setLinesPerSlide] = useState<number>(4)
  const [slideScale, setSlideScale] = useState<number>(loadSlideScale)

  useEffect(() => {
    try {
      localStorage.setItem(SLIDE_SCALE_KEY, String(slideScale))
    } catch {
      /* ignorar */
    }
  }, [slideScale])
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const filterRef = useRef<HTMLInputElement>(null)

  /* Paneles ajustables y flujo Previa -> En vivo (estilo EasyWorship) */
  const [layout, setLayout] = useState(loadLayout)
  const [preview, setPreview] = useState<{
    state: OutputState
    cueKey: string | null
    slideIdx: number
    kind: 'slide' | 'media' | 'audio'
  } | null>(null)
  const [liveCueKey, setLiveCueKey] = useState<string | null>(null)
  const [previewSlideIdx, setPreviewSlideIdx] = useState<number>(-1)

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout))
    } catch {
      /* ignorar */
    }
  }, [layout])

  const startResize = (which: 'left' | 'right' | 'media', startEvent: React.MouseEvent): void => {
    startEvent.preventDefault()
    const startX = startEvent.clientX
    const startY = startEvent.clientY
    const initial = { ...layout }
    const onMove = (e: MouseEvent): void => {
      if (which === 'left') {
        setLayout((cur) => ({ ...cur, left: Math.min(460, Math.max(180, initial.left + (e.clientX - startX))) }))
      } else if (which === 'right') {
        setLayout((cur) => ({ ...cur, right: Math.min(580, Math.max(300, initial.right - (e.clientX - startX))) }))
      } else {
        setLayout((cur) => ({ ...cur, media: Math.min(480, Math.max(135, initial.media - (e.clientY - startY))) }))
      }
    }
    const onUp = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''
    }
    document.body.style.cursor = which === 'media' ? 'row-resize' : 'col-resize'
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  /* Tema visual de la interfaz, Menú superior, Ajustes y Buscador Web */
  const [uiTheme, setUiTheme] = useState<UiTheme>(loadUiTheme)
  const [previewMotion, setPreviewMotion] = useState<boolean>(loadPreviewMotion)
  const [gpuSafeMode, setGpuSafeMode] = useState<boolean>(false)
  const [showWebSearch, setShowWebSearch] = useState(false)
  const [freeBgModalCat, setFreeBgModalCat] = useState<'bg-songs' | 'bg-bible' | null>(null)
  const [optimizeQueue, setOptimizeQueue] = useState<OptimizeCandidate[]>([])
  const [showSettings, setShowSettings] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const [promptCfg, setPromptCfg] = useState<PromptConfig | null>(null)
  const [confirmCfg, setConfirmCfg] = useState<ConfirmConfig | null>(null)
  const [leftMenu, setLeftMenu] = useState<LeftContextMenu | null>(null)
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null)

  useEffect(() => {
    if (!openMenu && !leftMenu) return
    const close = (): void => {
      setOpenMenu(null)
      setLeftMenu(null)
    }
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [openMenu, leftMenu])

  const openLeftMenu = (e: React.MouseEvent, payload: LeftContextPayload): void => {
    e.preventDefault()
    e.stopPropagation()
    const x = Math.max(8, Math.min(e.clientX, window.innerWidth - 220))
    const y = Math.max(8, Math.min(e.clientY, window.innerHeight - 200))
    setLeftMenu({ ...payload, x, y })
  }

  useEffect(() => {
    try {
      localStorage.setItem(PREVIEW_MOTION_KEY, String(previewMotion))
    } catch {
      /* ignorar */
    }
  }, [previewMotion])

  useEffect(() => {
    void window.api.shell
      .getGpuSafeMode()
      .then((v) => setGpuSafeMode(Boolean(v)))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.uiTheme = uiTheme
    try {
      localStorage.setItem(UI_THEME_KEY, uiTheme)
    } catch {
      /* ignorar */
    }
  }, [uiTheme])

  /* Salida y pantallas */
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [live, setLive] = useState<OutputState>(() => ({
    ...EMPTY_OUTPUT,
    ...loadTransitionPrefs(),
    timers: loadTimers()
  }))
  const liveRef = useRef<OutputState>(live)
  liveRef.current = live

  // Persiste tipo y duración de transición
  useEffect(() => {
    try {
      localStorage.setItem(
        TRANSITION_KEY,
        JSON.stringify({ transition: live.transition, transitionDuration: live.transitionDuration ?? 600 })
      )
    } catch {
      /* ignorar */
    }
  }, [live.transition, live.transitionDuration])

  // Auto-guarda temporizadores para recuperación inmediata ante reinicios
  useEffect(() => {
    try {
      localStorage.setItem(TIMERS_KEY, JSON.stringify(live.timers))
    } catch {
      /* ignorar */
    }
  }, [live.timers])

  const [displays, setDisplays] = useState<DisplayInfo[]>([])
  const [audienceDisplay, setAudienceDisplay] = useState<number>(WINDOW_OUTPUT)
  const [stageDisplay, setStageDisplay] = useState<number>(WINDOW_OUTPUT)
  const [status, setStatus] = useState<OutputStatus>({
    audience: { open: false, displayId: null },
    stage: { open: false, displayId: null }
  })
  const [progress, setProgress] = useState<MediaProgress | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)
  const displaysInit = useRef(false)

  const notify = useCallback((msg: string, kind: 'error' | 'ok' | 'info' = 'info') => {
    const id = ++toastId.current
    setToasts((t) => [...t.slice(-3), { id, msg, kind }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500)
  }, [])

  const pushState = useCallback(
    (updater: OutputState | ((prev: OutputState) => OutputState)) => {
      const next = typeof updater === 'function' ? updater(liveRef.current) : updater
      liveRef.current = next
      setLive(next)
      window.api.output.send(next).catch((e) => notify(String(e), 'error'))
    },
    [notify]
  )

  /* Carga inicial */
  const refreshBibles = useCallback(async () => {
    try {
      setBibles(await window.api.bibles.list())
      setBibleRev((r) => r + 1)
    } catch (e) {
      notify(`Error al cargar Biblias: ${e instanceof Error ? e.message : e}`, 'error')
    }
  }, [notify])

  const refreshSongs = useCallback(async () => {
    try {
      setSongs(await window.api.songs.list())
    } catch (e) {
      notify(`Error al cargar canciones: ${e instanceof Error ? e.message : e}`, 'error')
    }
  }, [notify])

  const refreshPresentations = useCallback(async () => {
    try {
      setPresentations(await window.api.presentations.list())
    } catch (e) {
      notify(`Error al cargar presentaciones: ${e instanceof Error ? e.message : e}`, 'error')
    }
  }, [notify])

  const refreshMedia = useCallback(async () => {
    try {
      setMedia(await window.api.media.list())
    } catch (e) {
      notify(`Error al cargar medios: ${e instanceof Error ? e.message : e}`, 'error')
    }
  }, [notify])

  const refreshDisplays = useCallback(async () => {
    try {
      const list = await window.api.displays.list()
      setDisplays(list)
      if (!displaysInit.current) {
        displaysInit.current = true
        const externals = list.filter((d) => !d.isPrimary)
        if (externals[0]) setAudienceDisplay(externals[0].id)
        if (externals[1]) setStageDisplay(externals[1].id)
      }
    } catch {
      /* ignorar */
    }
  }, [])

  useEffect(() => {
    void refreshBibles()
    void refreshSongs()
    void refreshPresentations()
    void refreshMedia()
    void refreshDisplays()
    window.api.playlists
      .load()
      .then((list) => {
        if (list.length > 0) {
          setPlaylists(list)
          let savedId = ''
          try {
            savedId = localStorage.getItem(LAST_PLAYLIST_KEY) ?? ''
          } catch {
            /* ignorar */
          }
          const initialId = list.some((p) => p.id === savedId) ? savedId : list[0].id
          setSource(initialId)
          setLastPlaylistId(initialId)
        } else {
          const initial: Playlist[] = [{ id: 'pl-default', name: 'Culto de hoy', items: [] }]
          setPlaylists(initial)
          setSource('pl-default')
          setLastPlaylistId('pl-default')
          void window.api.playlists.save(initial)
        }
      })
      .catch(() => undefined)
    window.api.output.getStatus().then(setStatus).catch(() => undefined)
    const offStatus = window.api.output.onStatus(setStatus)
    const offProg = window.api.output.onProgress(setProgress)
    const onFocus = (): void => void refreshDisplays()
    window.addEventListener('focus', onFocus)
    return () => {
      offStatus()
      offProg()
      window.removeEventListener('focus', onFocus)
    }
  }, [refreshBibles, refreshSongs, refreshMedia, refreshDisplays])

  const selectSource = (next: 'library' | 'presentations' | string): void => {
    setSource(next)
    if (next !== 'library' && next !== 'presentations') {
      setLastPlaylistId(next)
      try {
        localStorage.setItem(LAST_PLAYLIST_KEY, next)
      } catch {
        /* ignorar */
      }
    }
  }

  const activeSong = activeCue?.kind === 'song' ? activeCue.song : null
  const currentCueKey =
    activeCue?.kind === 'song'
      ? `song:${activeCue.song.id}`
      : activeCue?.kind === 'bible'
        ? `bible:${activeCue.itemId}`
        : activeCue?.kind === 'media'
          ? `media:${activeCue.itemId}`
          : activeCue?.kind === 'presentation'
            ? `pres:${activeCue.pres.id}`
            : null
  const isCueLive = currentCueKey !== null && liveCueKey === currentCueKey

  /* Diapositivas de canción o de pasaje bíblico precargado */
  const songSlides = useMemo(
    () => (activeSong ? buildSlides(activeSong, linesPerSlide) : []),
    [activeSong, linesPerSlide]
  )

  const bibleSlides = useMemo(
    () => (activeCue?.kind === 'bible' ? buildBibleSlides(activeCue.blocks) : []),
    [activeCue]
  )

  const sectionHotkeys = useMemo(() => {
    const map = new Map<string, string>()
    let idx = 0
    for (const s of songSlides) {
      if (!map.has(s.sectionId) && idx < HOTKEYS.length) map.set(s.sectionId, HOTKEYS[idx++])
    }
    return map
  }, [songSlides])

  const openSong = useCallback(
    async (id: string, openEditor = false) => {
      try {
        const s = await window.api.songs.get(id)
        setActiveCue({ kind: 'song', song: s })
        setActiveSlideIdx(-1)
        setSelectedSlideKeys([])
        setLastSelectedIdx(null)
        if (s.linesPerSlide && s.linesPerSlide >= 1) setLinesPerSlide(s.linesPerSlide)
        setView(openEditor ? 'edit' : 'show')
      } catch (e) {
        notify(`No se pudo abrir la canción: ${e instanceof Error ? e.message : e}`, 'error')
      }
    },
    [notify]
  )

  const newSong = (): void => {
    const draft = emptySong('')
    setActiveCue({ kind: 'song', song: { ...draft, id: '', createdAt: 0, updatedAt: 0 } })
    setActiveSlideIdx(-1)
    setView('edit')
  }

  const saveSong = async (s: Song): Promise<void> => {
    try {
      const saved = await window.api.songs.save(s)
      setActiveCue({ kind: 'song', song: saved })
      await refreshSongs()
      notify(`Canción "${saved.title}" guardada.`, 'ok')
      setView('show')
    } catch (e) {
      notify(`Error al guardar: ${e instanceof Error ? e.message : e}`, 'error')
    }
  }

  const deleteSong = async (id: string): Promise<void> => {
    const title = songs.find((s) => s.id === id)?.title ?? activeSong?.title ?? 'esta canción'
    setConfirmCfg({
      title: 'Eliminar canción',
      message: `¿Seguro que deseas eliminar "${title}" de tu biblioteca?`,
      confirmLabel: 'Eliminar',
      danger: true,
      onConfirm: async () => {
        try {
          await window.api.songs.remove(id)
          if (activeSong?.id === id) setActiveCue(null)
          await refreshSongs()
          setView('show')
          notify(`"${title}" eliminada.`, 'ok')
        } catch (e) {
          notify(String(e), 'error')
        }
      }
    })
  }

  const importSongs = async (): Promise<void> => {
    try {
      const { imported, errors } = await window.api.songs.importFiles()
      await refreshSongs()
      if (imported.length > 0) {
        notify(`Importadas ${imported.length} canciones.`, 'ok')
        void openSong(imported[0].id)
      }
      errors.forEach((e) => notify(e, 'error'))
    } catch (e) {
      notify(String(e), 'error')
    }
  }

  const exportSong = async (id: string): Promise<void> => {
    try {
      if (await window.api.songs.exportFile(id)) notify('Canción exportada en OpenLyrics XML.', 'ok')
    } catch (e) {
      notify(String(e), 'error')
    }
  }

  const projectSongSlide = useCallback(
    (idx: number) => {
      const s = songSlides[idx]
      if (!s || !activeSong) return
      const next = songSlides[idx + 1]
      const cueKey = `song:${activeSong.id}`
      const effectiveTheme = resolveSongSlideTheme(theme, activeSong, s.key)
      bibleManualBgRef.current = false
      setLiveCueKey(cueKey)
      setActiveSlideIdx(idx)
      pushState((cur) => {
        const resolvedBg = resolveSongSlideBackground(activeSong, s.key, mediaById, cur.background)
        return {
          ...cur,
          black: false,
          logo: null,
          background: resolvedBg.background,
          slide: { kind: 'lyrics', text: s.text, label: s.label, theme: effectiveTheme },
          stage: {
            current: stripRichTags(s.text),
            label: `${activeSong.title} · ${s.label}`,
            next: next ? stripRichTags(next.text) : '',
            nextLabel: next?.label ?? '',
            uppercase: effectiveTheme.uppercase
          }
        }
      })
    },
    [songSlides, theme, activeSong, mediaById, pushState]
  )

  const projectBibleSlide = useCallback(
    (idx: number) => {
      const card = bibleSlides[idx]
      if (!card) return
      const next = bibleSlides[idx + 1]
      const cueKey = activeCue?.kind === 'bible' ? `bible:${activeCue.itemId}` : null
      const sameBibleCue = cueKey !== null && liveCueKey === cueKey
      if (!sameBibleCue) bibleManualBgRef.current = false
      setLiveCueKey(cueKey)
      setActiveSlideIdx(idx)
      pushState((cur) => {
        const nextBg = resolveBibleBackground(
          defaultBibleBgId,
          mediaById,
          cur.background,
          sameBibleCue && bibleManualBgRef.current
        )
        return {
          ...cur,
          black: false,
          logo: null,
          background: nextBg,
          slide: { kind: 'bible', blocks: card.blocks, theme },
          stage: {
            current: card.previewText,
            label: card.label,
            next: next?.previewText ?? '',
            nextLabel: next?.label ?? '',
            uppercase: theme.uppercase
          }
        }
      })
    },
    [bibleSlides, activeCue, liveCueKey, defaultBibleBgId, mediaById, theme, pushState]
  )

  const hideSlideText = useCallback(() => {
    setActiveSlideIdx(-1)
    pushState((cur) => ({ ...cur, slide: null, stage: EMPTY_STAGE }))
  }, [pushState])

  const stageSongSlide = useCallback(
    (idx: number) => {
      const s = songSlides[idx]
      if (!s || !activeSong) return
      const next = songSlides[idx + 1]
      const cueKey = `song:${activeSong.id}`
      const effectiveTheme = resolveSongSlideTheme(theme, activeSong, s.key)
      const resolvedBg = resolveSongSlideBackground(activeSong, s.key, mediaById, liveRef.current.background)
      setPreviewSlideIdx(idx)
      setPreview({
        cueKey,
        slideIdx: idx,
        kind: 'slide',
        state: {
          ...liveRef.current,
          black: false,
          logo: null,
          background: resolvedBg.background,
          slide: { kind: 'lyrics', text: s.text, label: s.label, theme: effectiveTheme },
          stage: {
            current: stripRichTags(s.text),
            label: `${activeSong.title} · ${s.label}`,
            next: next ? stripRichTags(next.text) : '',
            nextLabel: next?.label ?? '',
            uppercase: effectiveTheme.uppercase
          }
        }
      })
    },
    [songSlides, theme, activeSong, mediaById]
  )

  const stageBibleSlide = useCallback(
    (idx: number) => {
      const card = bibleSlides[idx]
      if (!card) return
      const next = bibleSlides[idx + 1]
      const cueKey = activeCue?.kind === 'bible' ? `bible:${activeCue.itemId}` : null
      const sameBibleCue = cueKey !== null && liveCueKey === cueKey
      const nextBg = resolveBibleBackground(
        defaultBibleBgId,
        mediaById,
        liveRef.current.background,
        sameBibleCue && bibleManualBgRef.current
      )
      setPreviewSlideIdx(idx)
      setPreview({
        cueKey,
        slideIdx: idx,
        kind: 'slide',
        state: {
          ...liveRef.current,
          black: false,
          logo: null,
          background: nextBg,
          slide: { kind: 'bible', blocks: card.blocks, theme },
          stage: {
            current: card.previewText,
            label: card.label,
            next: next?.previewText ?? '',
            nextLabel: next?.label ?? '',
            uppercase: theme.uppercase
          }
        }
      })
    },
    [bibleSlides, activeCue, liveCueKey, defaultBibleBgId, mediaById, theme]
  )

  const stageBibleBlocks = useCallback(
    (blocks: BibleBlock[]) => {
      if (blocks.length === 0) return
      const text = blocks.map((b) => `${b.reference}\n${b.verses.map((v) => v.text).join(' ')}`).join('\n\n')
      const nextBg = resolveBibleBackground(defaultBibleBgId, mediaById, liveRef.current.background, false)
      setPreviewSlideIdx(-1)
      setPreview({
        cueKey: null,
        slideIdx: -1,
        kind: 'slide',
        state: {
          ...liveRef.current,
          black: false,
          logo: null,
          background: nextBg,
          slide: { kind: 'bible', blocks, theme },
          stage: {
            current: text,
            label: blocks[0]?.reference ?? 'Biblia',
            next: '',
            nextLabel: '',
            uppercase: theme.uppercase
          }
        }
      })
    },
    [theme, defaultBibleBgId, mediaById]
  )

  const stageMedia = useCallback((m: MediaInfo) => {
    setPreviewSlideIdx(-1)
    if (m.kind === 'audio') {
      setPreview({
        cueKey: null,
        slideIdx: -1,
        kind: 'audio',
        state: {
          ...liveRef.current,
          audio: { mediaId: m.id, name: m.name, loop: false, volume: 1 }
        }
      })
      return
    }
    const kind = m.kind
    setPreview({
      cueKey: null,
      slideIdx: -1,
      kind: 'media',
      state: {
        ...liveRef.current,
        black: false,
        logo: null,
        background: {
          mediaId: m.id,
          name: m.name,
          kind,
          loop: Boolean(m.isBackground),
          muted: Boolean(m.isBackground),
          volume: 1,
          fit: defaultMediaFit(m)
        }
      }
    })
  }, [])

  const projectPresentationSlide = useCallback(
    (pres: Presentation, idx: number) => {
      const s = pres.slides[idx]
      if (!s) return
      const next = pres.slides[idx + 1]
      setLiveCueKey(`pres:${pres.id}`)
      setActiveSlideIdx(idx)
      pushState((cur) => ({
        ...cur,
        black: false,
        logo: null,
        slide: { kind: 'image-slide', presId: pres.id, file: s.file, label: `${pres.title} · Diapositiva ${s.index}`, theme },
        stage: {
          current: `${pres.title} — Diapositiva ${s.index} de ${pres.slides.length}`,
          label: pres.title,
          next: next ? `Diapositiva ${next.index} de ${pres.slides.length}` : 'Fin de la presentación',
          nextLabel: next ? `Diapositiva ${next.index}` : '',
          uppercase: false
        }
      }))
    },
    [theme, pushState]
  )

  const stagePresentationSlide = useCallback(
    (pres: Presentation, idx: number) => {
      const s = pres.slides[idx]
      if (!s) return
      const next = pres.slides[idx + 1]
      setPreviewSlideIdx(idx)
      setPreview({
        cueKey: `pres:${pres.id}`,
        slideIdx: idx,
        kind: 'slide',
        state: {
          ...liveRef.current,
          black: false,
          logo: null,
          slide: { kind: 'image-slide', presId: pres.id, file: s.file, label: `${pres.title} · Diapositiva ${s.index}`, theme },
          stage: {
            current: `${pres.title} — Diapositiva ${s.index} de ${pres.slides.length}`,
            label: pres.title,
            next: next ? `Diapositiva ${next.index} de ${pres.slides.length}` : 'Fin de la presentación',
            nextLabel: next ? `Diapositiva ${next.index}` : '',
            uppercase: false
          }
        }
      })
    },
    [theme]
  )

  const importPresentation = useCallback(async () => {
    if (importingPres) return
    setImportingPres(true)
    try {
      const job = await window.api.presentations.pickAndConvert()
      if (!job) return
      let pres: Presentation
      if (job.kind === 'ready') {
        pres = job.presentation
      } else {
        notify(`Renderizando diapositivas de "${job.title}" en alta definición…`, 'info')
        const pngs = await renderPdfToPngDataUrls(job.pdfBytes)
        pres = await window.api.presentations.saveRendered(job.title, job.sourceType, pngs)
      }
      await refreshPresentations()
      setActiveCue({ kind: 'presentation', pres })
      setActiveSlideIdx(-1)
      setView('show')
      notify(`Presentación "${pres.title}" importada (${pres.slides.length} diapositivas).`, 'ok')
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setImportingPres(false)
    }
  }, [importingPres, refreshPresentations, notify])

  const deletePresentation = useCallback(
    async (id: string) => {
      const title = presentations.find((p) => p.id === id)?.title ?? 'esta presentación'
      setConfirmCfg({
        title: 'Eliminar presentación',
        message: `¿Seguro que deseas eliminar "${title}" de tu biblioteca?`,
        confirmLabel: 'Eliminar',
        danger: true,
        onConfirm: async () => {
          try {
            await window.api.presentations.remove(id)
            if (activeCue?.kind === 'presentation' && activeCue.pres.id === id) setActiveCue(null)
            await refreshPresentations()
            notify(`"${title}" eliminada.`, 'ok')
          } catch (e) {
            notify(String(e), 'error')
          }
        }
      })
    },
    [presentations, activeCue, refreshPresentations, notify]
  )

  const sendPreviewLive = useCallback(() => {
    if (!preview) return
    if (preview.kind === 'audio') {
      pushState((cur) => ({
        ...cur,
        audio: preview.state.audio ?? cur.audio
      }))
      return
    }
    if (preview.kind === 'media') {
      setProgress(null)
      if (liveRef.current.slide?.kind === 'bible') bibleManualBgRef.current = true
      pushState((cur) => ({
        ...cur,
        black: false,
        logo: null,
        background: preview.state.background ?? cur.background
      }))
      return
    }
    if (preview.cueKey) {
      if (!preview.cueKey.startsWith('bible:') || preview.cueKey !== liveCueKey) {
        bibleManualBgRef.current = false
      }
      setLiveCueKey(preview.cueKey)
    }
    if (preview.slideIdx >= 0) setActiveSlideIdx(preview.slideIdx)
    pushState((cur) => ({
      ...cur,
      black: false,
      logo: null,
      background: preview.state.background,
      slide: preview.state.slide ?? cur.slide,
      stage: preview.state.stage.current ? preview.state.stage : cur.stage
    }))
  }, [preview, liveCueKey, pushState])

  /* Biblias (proyección directa) */
  const projectBible = useCallback(
    (blocks: BibleBlock[]) => {
      const text = blocks.map((b) => `${b.reference}\n${b.verses.map((v) => v.text).join(' ')}`).join('\n\n')
      bibleManualBgRef.current = false
      setActiveSlideIdx(-1)
      pushState((cur) => {
        const nextBg = resolveBibleBackground(defaultBibleBgId, mediaById, cur.background, false)
        return {
          ...cur,
          black: false,
          logo: null,
          background: nextBg,
          slide: { kind: 'bible', blocks, theme },
          stage: {
            current: text,
            label: blocks[0]?.reference ?? 'Biblia',
            next: '',
            nextLabel: '',
            uppercase: theme.uppercase
          }
        }
      })
      if (!status.audience.open) notify('Proyectado. Pulsa "Público" arriba para abrir la pantalla.', 'info')
    },
    [theme, defaultBibleBgId, mediaById, pushState, status.audience.open, notify]
  )

  /* Medios */
  const importMedia = useCallback(
    async (category: MediaCategory = 'general') => {
      try {
        const { imported, errors } = await window.api.media.importFiles(category)
        await refreshMedia()
        if (imported.length > 0) {
          notify(
            category === 'bg-bible'
              ? `Se agregaron ${imported.length} fondos para Biblias.`
              : category === 'bg-songs'
                ? `Se agregaron ${imported.length} fondos.`
                : `Se agregaron ${imported.length} archivos de medios.`,
            'ok'
          )
          // Si se importan videos de fondo (>1080p, p. ej. 4K / 8K), ofrece optimizarlos a 1080p o 720p
          if (category === 'bg-songs' || category === 'bg-bible') {
            const videos = imported.filter((m) => m.kind === 'video')
            if (videos.length > 0) {
              const highRes: OptimizeCandidate[] = []
              for (const v of videos) {
                const meta = await probeVideoMeta(v.id)
                if (meta && (meta.height > 1080 || meta.width > 1920)) {
                  highRes.push({ media: v, meta, category })
                }
              }
              if (highRes.length > 0) {
                setOptimizeQueue((cur) => [...cur, ...highRes])
              }
            }
          }
        }
        errors.forEach((e) => notify(e, 'error'))
      } catch (e) {
        notify(String(e), 'error')
      }
    },
    [refreshMedia, notify]
  )

  const changeMediaCategory = useCallback(
    async (m: MediaInfo, category: MediaCategory) => {
      try {
        await window.api.media.setCategory(m.id, category)
        await refreshMedia()
        const label =
          category === 'bg-bible'
            ? 'Fondos Biblias'
            : category === 'bg-songs'
              ? 'Fondos'
              : m.kind === 'video'
                ? 'Videos'
                : 'Imágenes'
        notify(`"${m.name}" movido a ${label}.`, 'ok')
      } catch (e) {
        notify(String(e), 'error')
      }
    },
    [refreshMedia, notify]
  )

  const assignDefaultBibleBg = useCallback(
    (m: MediaInfo | null) => {
      if (m && m.kind === 'audio') return
      const nextId = m ? m.id : null
      setDefaultBibleBgId(nextId)
      try {
        if (nextId) localStorage.setItem(DEFAULT_BIBLE_BG_KEY, nextId)
        else localStorage.removeItem(DEFAULT_BIBLE_BG_KEY)
      } catch {
        /* ignorar */
      }
      notify(
        m
          ? `"${m.name}" configurado como fondo por defecto para Biblias.`
          : 'Fondo por defecto para Biblias desactivado.',
        'ok'
      )
    },
    [notify]
  )

  const requestOptimizeVideo = useCallback(
    async (m: MediaInfo) => {
      if (m.kind !== 'video') return
      const meta = await probeVideoMeta(m.id)
      if (!meta) {
        notify('No se pudo leer la resolución de este video.', 'error')
        return
      }
      if (meta.height <= 720) {
        notify(`"${m.name}" ya está en ${meta.width}×${meta.height} (resolución ligera).`, 'info')
        return
      }
      const cat: MediaCategory =
        m.category === 'bg-bible' || m.category === 'bg-songs' ? m.category : m.isBackground ? 'bg-songs' : 'bg-songs'
      setOptimizeQueue((cur) => [...cur, { media: m, meta, category: cat }])
    },
    [notify]
  )

  const assignLogo = useCallback(
    (m: MediaInfo) => {
      if (m.kind === 'audio') return
      setLogoMediaId(m.id)
      try {
        localStorage.setItem(LOGO_KEY, m.id)
      } catch {
        /* ignorar */
      }
      // Si el logo ya estaba activo en pantalla, lo actualiza en vivo
      if (liveRef.current.logo) {
        pushState((cur) => ({ ...cur, logo: { mediaId: m.id, name: m.name, kind: m.kind as 'video' | 'image' } }))
      }
      notify(`"${m.name}" configurado como Logo. Pulsa "Logo" o F3 para mostrarlo.`, 'ok')
    },
    [pushState, notify]
  )

  const toggleLogo = useCallback(() => {
    if (liveRef.current.logo) {
      pushState((cur) => ({ ...cur, logo: null }))
      return
    }
    const found = logoMediaId ? media.find((m) => m.id === logoMediaId && !m.missing && m.kind !== 'audio') : undefined
    if (!found) {
      setShowMediaBin(true)
      notify('Primero elige tu Logo: pasa el cursor sobre una imagen o video en Medios y pulsa "Logo".', 'info')
      return
    }
    pushState((cur) => ({
      ...cur,
      black: false,
      logo: { mediaId: found.id, name: found.name, kind: found.kind as 'video' | 'image' }
    }))
  }, [logoMediaId, media, pushState, notify])

  const removeMedia = useCallback(
    async (id: string) => {
      const name = media.find((m) => m.id === id)?.name ?? 'este archivo'
      setConfirmCfg({
        title: 'Quitar de Medios',
        message: `¿Quitar "${name}" de la biblioteca de Medios? (No borra el archivo original de tu PC)`,
        confirmLabel: 'Quitar',
        danger: true,
        onConfirm: async () => {
          await window.api.media.remove(id)
          await refreshMedia()
          notify(`"${name}" quitado de Medios.`, 'ok')
        }
      })
    },
    [media, refreshMedia, notify]
  )

  const changeMediaFit = useCallback(
    async (m: MediaInfo, fit: MediaFit) => {
      try {
        await window.api.media.setFit(m.id, fit)
        await refreshMedia()
        if (activeCue?.kind === 'media' && activeCue.media.id === m.id) {
          setActiveCue({ ...activeCue, media: { ...activeCue.media, fit } })
        }
        setPreview((cur) =>
          cur && cur.state.background?.mediaId === m.id
            ? { ...cur, state: { ...cur.state, background: { ...cur.state.background, fit } } }
            : cur
        )
        if (liveRef.current.background?.mediaId === m.id) {
          pushState((cur) => (cur.background ? { ...cur, background: { ...cur.background, fit } } : cur))
        }
        const label =
          fit === 'scale-down'
            ? 'Original 1:1 (sin agrandar)'
            : fit === 'contain'
              ? 'Ajustar a pantalla'
              : fit === 'cover'
                ? 'Llenar pantalla'
                : 'Estirar'
        notify(`"${m.name}" ajustado a: ${label}.`, 'ok')
      } catch (e) {
        notify(String(e), 'error')
      }
    },
    [activeCue, refreshMedia, pushState, notify]
  )

  const selectMedia = useCallback(
    (m: MediaInfo) => {
      if (m.kind === 'audio') {
        pushState((cur) => ({
          ...cur,
          audio: { mediaId: m.id, name: m.name, loop: false, volume: 1 }
        }))
        return
      }
      const kind = m.kind
      setProgress(null)
      if (liveRef.current.slide?.kind === 'bible') bibleManualBgRef.current = true
      pushState((cur) => ({
        ...cur,
        black: false,
        logo: null,
        background: {
          mediaId: m.id,
          name: m.name,
          kind,
          loop: Boolean(m.isBackground),
          muted: Boolean(m.isBackground),
          volume: 1,
          fit: defaultMediaFit(m)
        }
      }))
    },
    [pushState]
  )

  /* Personalización de canciones (fondos por defecto y overrides por diapositiva) */
  const persistSongStyle = useCallback(
    (updated: Song) => {
      const withLines: Song = { ...updated, linesPerSlide }
      setActiveCue({ kind: 'song', song: withLines })
      if (withLines.id) {
        void window.api.songs.save(withLines).catch((e) => notify(String(e), 'error'))
      }
      // Si la canción está actualmente en vivo, refleja los cambios al instante
      if (liveCueKey === `song:${withLines.id}` && activeSlideIdx >= 0) {
        const slidesNow = buildSlides(withLines, linesPerSlide)
        const s = slidesNow[activeSlideIdx]
        if (s) {
          const effTheme = resolveSongSlideTheme(theme, withLines, s.key)
          pushState((cur) => {
            const resolvedBg = resolveSongSlideBackground(withLines, s.key, mediaById, cur.background)
            return {
              ...cur,
              background: resolvedBg.background,
              slide: cur.slide?.kind === 'lyrics' ? { ...cur.slide, theme: effTheme } : cur.slide,
              stage: { ...cur.stage, uppercase: effTheme.uppercase }
            }
          })
        }
      }
    },
    [linesPerSlide, liveCueKey, activeSlideIdx, theme, mediaById, pushState, notify]
  )

  const handleToggleSlideSelection = useCallback(
    (idx: number, shiftKey: boolean) => {
      const s = songSlides[idx]
      if (!s) return
      if (shiftKey && lastSelectedIdx !== null) {
        const start = Math.min(lastSelectedIdx, idx)
        const end = Math.max(lastSelectedIdx, idx)
        const rangeKeys = songSlides.slice(start, end + 1).map((x) => x.key)
        setSelectedSlideKeys((cur) => Array.from(new Set([...cur, ...rangeKeys])))
      } else {
        setSelectedSlideKeys((cur) =>
          cur.includes(s.key) ? cur.filter((k) => k !== s.key) : [...cur, s.key]
        )
        setLastSelectedIdx(idx)
      }
    },
    [songSlides, lastSelectedIdx]
  )

  const applySelectionStyle = useCallback(
    (patch: {
      bgId?: string | null | '__inherit__'
      theme?: Partial<Record<keyof Theme, Theme[keyof Theme] | undefined>> | null
    }) => {
      if (!activeSong || selectedSlideKeys.length === 0) return
      persistSongStyle(applySlideOverrides(activeSong, selectedSlideKeys, patch))
    },
    [activeSong, selectedSlideKeys, persistSongStyle]
  )

  const clearSelectionStyle = useCallback(() => {
    if (!activeSong || selectedSlideKeys.length === 0) return
    persistSongStyle(clearSlideOverrides(activeSong, selectedSlideKeys))
  }, [activeSong, selectedSlideKeys, persistSongStyle])

  const selectSameSectionSlides = useCallback(() => {
    if (selectedSlideKeys.length === 0) return
    const selectedSet = new Set(selectedSlideKeys)
    const sectionIds = new Set(songSlides.filter((s) => selectedSet.has(s.key)).map((s) => s.sectionId))
    setSelectedSlideKeys(songSlides.filter((s) => sectionIds.has(s.sectionId)).map((s) => s.key))
  }, [selectedSlideKeys, songSlides])

  const handleDropMediaOnSlide = useCallback(
    (slideKey: string, mediaId: string) => {
      if (!activeSong) return
      const m = mediaById.get(mediaId)
      if (!m || m.kind === 'audio' || m.missing) return
      const targetKeys = selectedSlideKeys.includes(slideKey) ? selectedSlideKeys : [slideKey]
      persistSongStyle(applySlideOverrides(activeSong, targetKeys, { bgId: mediaId }))
      notify(
        targetKeys.length > 1
          ? `Fondo "${m.name}" aplicado a ${targetKeys.length} diapositivas.`
          : `Fondo "${m.name}" aplicado a la diapositiva.`,
        'ok'
      )
    },
    [activeSong, mediaById, selectedSlideKeys, persistSongStyle, notify]
  )

  const changeLinesPerSlide = useCallback(
    (n: number) => {
      setLinesPerSlide(n)
      if (activeSong && (activeSong.slideOverrides || activeSong.linesPerSlide)) {
        const updated: Song = { ...activeSong, linesPerSlide: n }
        setActiveCue({ kind: 'song', song: updated })
        if (updated.id) void window.api.songs.save(updated).catch(() => undefined)
      }
    },
    [activeSong]
  )

  /* Playlists (Programa del servicio) */
  const savePlaylistsState = useCallback(
    (next: Playlist[]) => {
      setPlaylists(next)
      void window.api.playlists.save(next).catch((e) => notify(String(e), 'error'))
    },
    [notify]
  )

  const targetPlaylist =
    playlists.find((p) => p.id === (source !== 'library' && source !== 'presentations' ? source : lastPlaylistId)) ??
    playlists[0]

  const addPlaylist = (): void => {
    setPromptCfg({
      title: 'Nuevo programa de servicio',
      label: 'Nombre del programa:',
      initialValue: `Culto ${playlists.length + 1}`,
      presets: ['Culto Domingo', 'Culto Miércoles', 'Reunión de Jóvenes', 'Vigilia'],
      confirmLabel: 'Crear',
      onConfirm: (name) => {
        const pl: Playlist = { id: `pl-${Date.now()}`, name, items: [] }
        savePlaylistsState([...playlists, pl])
        selectSource(pl.id)
      }
    })
  }

  const renamePlaylist = (pl: Playlist): void => {
    setPromptCfg({
      title: 'Renombrar programa',
      label: 'Nuevo nombre:',
      initialValue: pl.name,
      confirmLabel: 'Guardar',
      onConfirm: (name) => {
        savePlaylistsState(playlists.map((p) => (p.id === pl.id ? { ...p, name } : p)))
      }
    })
  }

  const removePlaylist = (id: string): void => {
    const name = playlists.find((p) => p.id === id)?.name ?? 'este programa'
    setConfirmCfg({
      title: 'Eliminar programa de servicio',
      message: `¿Seguro que deseas eliminar "${name}"?`,
      confirmLabel: 'Eliminar',
      danger: true,
      onConfirm: () => {
        const next = playlists.filter((p) => p.id !== id)
        savePlaylistsState(next)
        if (source === id) selectSource(next[0]?.id ?? 'library')
        notify(`"${name}" eliminado.`, 'ok')
      }
    })
  }

  const exportPlaylist = async (pl: Playlist): Promise<void> => {
    try {
      if (await window.api.playlists.exportFile(pl, { timers: liveRef.current.timers, theme })) {
        notify(`Servicio "${pl.name}" guardado completo en tu PC.`, 'ok')
      }
    } catch (e) {
      notify(String(e), 'error')
    }
  }

  const importPlaylist = async (): Promise<void> => {
    try {
      const loaded = await window.api.playlists.importFile()
      if (!loaded) return
      savePlaylistsState([...playlists, loaded.playlist])
      selectSource(loaded.playlist.id)
      if (loaded.restoredSongs > 0) await refreshSongs()
      if (loaded.timers && loaded.timers.length > 0) {
        pushState((cur) => ({ ...cur, timers: loaded.timers! }))
      }
      if (loaded.theme) {
        setTheme(loaded.theme)
        saveTheme(loaded.theme)
      }
      notify(
        loaded.restoredSongs > 0
          ? `Servicio "${loaded.playlist.name}" cargado (${loaded.restoredSongs} canciones restauradas).`
          : `Servicio "${loaded.playlist.name}" cargado.`,
        'ok'
      )
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    }
  }

  const importWebSong = async (song: Song, addToProgram: boolean): Promise<void> => {
    const saved = await window.api.songs.save(song)
    await refreshSongs()
    setActiveCue({ kind: 'song', song: saved })
    setActiveSlideIdx(-1)
    setView('show')
    if (addToProgram) {
      addItemToPlaylist({ id: `it-${Date.now()}`, type: 'song', songId: saved.id, title: saved.title })
    } else {
      notify(`"${saved.title}" importada a tu biblioteca.`, 'ok')
    }
  }

  const addItemToPlaylist = useCallback(
    (item: PlaylistItem) => {
      if (!targetPlaylist) return
      savePlaylistsState(
        playlists.map((p) => (p.id === targetPlaylist.id ? { ...p, items: [...p.items, item] } : p))
      )
      notify(`"${item.title}" agregado a ${targetPlaylist.name}.`, 'ok')
    },
    [targetPlaylist, playlists, savePlaylistsState, notify]
  )

  const removePlaylistItem = (plId: string, itemId: string): void => {
    savePlaylistsState(
      playlists.map((p) => (p.id === plId ? { ...p, items: p.items.filter((x) => x.id !== itemId) } : p))
    )
  }

  const movePlaylistItem = (plId: string, from: number, to: number): void => {
    const pl = playlists.find((p) => p.id === plId)
    if (!pl || from === to || to < 0 || to >= pl.items.length) return
    const items = [...pl.items]
    const [moved] = items.splice(from, 1)
    items.splice(to, 0, moved)
    savePlaylistsState(playlists.map((p) => (p.id === plId ? { ...p, items } : p)))
  }

  const addHeaderToPlaylist = (): void => {
    if (!targetPlaylist) return
    setPromptCfg({
      title: 'Agregar bloque separador al servicio',
      label: 'Sirve para organizar tu programa en secciones (puedes arrastrarlo entre canciones y versículos):',
      initialValue: 'Alabanza',
      presets: ['Bienvenida', 'Alabanza', 'Lectura Bíblica', 'Ofrenda', 'Anuncios', 'Predicación', 'Despedida'],
      colors: ['#2b7bb9', '#0e7c7b', '#7c3aed', '#d9455f', '#d97706', '#2fa36b'],
      initialColor: '#2b7bb9',
      confirmLabel: 'Agregar bloque',
      onConfirm: (title, color) => {
        addItemToPlaylist({ id: `it-${Date.now()}`, type: 'header', title, color: color || '#2b7bb9' })
      }
    })
  }

  const openPlaylistItem = useCallback(
    (it: PlaylistItem) => {
      if (it.type === 'song') {
        void openSong(it.songId)
      } else if (it.type === 'bible') {
        setActiveCue({ kind: 'bible', itemId: it.id, title: it.title, blocks: it.blocks })
        setActiveSlideIdx(-1)
        setView('show')
      } else if (it.type === 'presentation') {
        const pres = presentations.find((x) => x.id === it.presId)
        if (!pres) {
          notify('Esta presentación ya no está en la biblioteca.', 'error')
          return
        }
        setActiveCue({ kind: 'presentation', pres })
        setActiveSlideIdx(-1)
        setView('show')
      } else if (it.type === 'media') {
        const m = media.find((x) => x.id === it.mediaId)
        if (!m) {
          notify('Este archivo de medio ya no está en la biblioteca.', 'error')
          return
        }
        setActiveCue({ kind: 'media', itemId: it.id, media: m })
        setActiveSlideIdx(-1)
        stageMedia(m)
        setView('show')
      }
    },
    [openSong, media, presentations, stageMedia, notify]
  )

  /* Siguiente elemento del programa del servicio */
  const currentPlaylist =
    source !== 'library' && source !== 'presentations' ? playlists.find((p) => p.id === source) : undefined

  const activePlaylistItemIndex = useMemo(() => {
    if (!currentPlaylist || !activeCue) return -1
    return currentPlaylist.items.findIndex((it) => {
      if (activeCue.kind === 'song') return it.type === 'song' && it.songId === activeCue.song.id
      if (activeCue.kind === 'bible') return it.type === 'bible' && it.id === activeCue.itemId
      if (activeCue.kind === 'media') return it.type === 'media' && it.id === activeCue.itemId
      if (activeCue.kind === 'presentation') return it.type === 'presentation' && it.presId === activeCue.pres.id
      return false
    })
  }, [currentPlaylist, activeCue])

  const nextProgramItem = useMemo(() => {
    if (!currentPlaylist || activePlaylistItemIndex < 0) return null
    for (let i = activePlaylistItemIndex + 1; i < currentPlaylist.items.length; i++) {
      if (currentPlaylist.items[i].type !== 'header') return currentPlaylist.items[i]
    }
    return null
  }, [currentPlaylist, activePlaylistItemIndex])

  /* Tema y salida */
  const changeTheme = (t: Theme): void => {
    setTheme(t)
    saveTheme(t)
    pushState((cur) => {
      if (!cur.slide) return cur
      if (cur.slide.kind === 'lyrics' && activeSong && liveCueKey === `song:${activeSong.id}` && activeSlideIdx >= 0) {
        const s = songSlides[activeSlideIdx]
        if (s) {
          const effTheme = resolveSongSlideTheme(t, activeSong, s.key)
          return {
            ...cur,
            slide: { ...cur.slide, theme: effTheme },
            stage: { ...cur.stage, uppercase: effTheme.uppercase }
          }
        }
      }
      return {
        ...cur,
        slide: { ...cur.slide, theme: t },
        stage: { ...cur.stage, uppercase: t.uppercase }
      }
    })
  }

  const toggleOutput = async (role: OutputRole): Promise<void> => {
    try {
      if (status[role].open) {
        await window.api.output.close(role)
      } else {
        const displayId = role === 'audience' ? audienceDisplay : stageDisplay
        await window.api.output.open(role, displayId)
        await window.api.output.send(liveRef.current)
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    }
  }

  const sendCommand = (cmd: MediaCommand): void => {
    void window.api.output.command(cmd).catch((e) => notify(String(e), 'error'))
  }

  /* Atajos de teclado en vivo (funciona tanto para canciones como para versículos precargados) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (targetPlaylist) void exportPlaylist(targetPlaylist)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault()
        void importPlaylist()
        return
      }
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'F1' || e.key === 'Escape') {
        e.preventDefault()
        setActiveSlideIdx(-1)
        pushState((cur) => ({ ...cur, slide: null, stage: EMPTY_STAGE }))
      } else if (e.key === 'F2') {
        e.preventDefault()
        pushState((cur) => ({ ...cur, black: !cur.black }))
      } else if (e.key === 'F3') {
        e.preventDefault()
        toggleLogo()
      } else if (view === 'show' && isCueLive && (e.key === 'ArrowRight' || e.key === 'PageDown')) {
        if (activeCue?.kind === 'song' && songSlides.length > 0) {
          e.preventDefault()
          projectSongSlide(Math.min(songSlides.length - 1, activeSlideIdx + 1))
        } else if (activeCue?.kind === 'bible' && bibleSlides.length > 0) {
          e.preventDefault()
          projectBibleSlide(Math.min(bibleSlides.length - 1, activeSlideIdx + 1))
        } else if (activeCue?.kind === 'presentation' && activeCue.pres.slides.length > 0) {
          e.preventDefault()
          projectPresentationSlide(activeCue.pres, Math.min(activeCue.pres.slides.length - 1, activeSlideIdx + 1))
        }
      } else if (view === 'show' && isCueLive && (e.key === 'ArrowLeft' || e.key === 'PageUp')) {
        if (activeCue?.kind === 'song' && songSlides.length > 0) {
          e.preventDefault()
          projectSongSlide(Math.max(0, activeSlideIdx - 1))
        } else if (activeCue?.kind === 'bible' && bibleSlides.length > 0) {
          e.preventDefault()
          projectBibleSlide(Math.max(0, activeSlideIdx - 1))
        } else if (activeCue?.kind === 'presentation' && activeCue.pres.slides.length > 0) {
          e.preventDefault()
          projectPresentationSlide(activeCue.pres, Math.max(0, activeSlideIdx - 1))
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, isCueLive, activeCue, songSlides.length, bibleSlides.length, activeSlideIdx, projectSongSlide, projectBibleSlide, projectPresentationSlide, toggleLogo, pushState])

  /* Lista de elementos de la barra izquierda */
  const filteredSongs = useMemo(() => {
    const q = itemFilter.trim().toLowerCase()
    return q ? songs.filter((s) => s.title.toLowerCase().includes(q) || s.author.toLowerCase().includes(q)) : songs
  }, [songs, itemFilter])

  const filteredPlaylistItems = useMemo(() => {
    const items = currentPlaylist?.items ?? []
    const q = itemFilter.trim().toLowerCase()
    return q ? items.filter((it) => it.title.toLowerCase().includes(q)) : items
  }, [currentPlaylist, itemFilter])

  return (
    <div className="pp-shell">
      {/* MENÚ SUPERIOR DE APLICACIÓN (ARCHIVO, EDITAR, VER, PROYECCIÓN, TEMAS, AJUSTES) */}
      <nav className="app-menubar" onClick={(e) => e.stopPropagation()}>
        <div className="menu-root">
          <button
            className={`menu-trigger ${openMenu === 'archivo' ? 'open' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'archivo' ? null : 'archivo'))}
            onMouseEnter={() => openMenu && setOpenMenu('archivo')}
          >
            Archivo
          </button>
          {openMenu === 'archivo' && (
            <div className="menu-dropdown">
              <button onClick={() => { setOpenMenu(null); addPlaylist() }}>Nuevo programa de servicio…</button>
              <button
                disabled={!targetPlaylist}
                onClick={() => {
                  setOpenMenu(null)
                  if (targetPlaylist) void exportPlaylist(targetPlaylist)
                }}
              >
                <span>Guardar servicio completo…</span>
                <kbd>Ctrl+S</kbd>
              </button>
              <button onClick={() => { setOpenMenu(null); void importPlaylist() }}>
                <span>Cargar servicio desde PC…</span>
                <kbd>Ctrl+O</kbd>
              </button>
              <div className="context-sep" />
              <button onClick={() => { setOpenMenu(null); newSong() }}>Nueva canción</button>
              <button onClick={() => { setOpenMenu(null); setShowWebSearch(true) }}>Buscar letras en la web…</button>
              <button onClick={() => { setOpenMenu(null); void importSongs() }}>Importar canciones (TXT / XML / Pro6)…</button>
              <button onClick={() => { setOpenMenu(null); void importPresentation() }}>
                Importar PowerPoint / Keynote / PDF…
              </button>
              <div className="context-sep" />
              <button onClick={() => { setOpenMenu(null); setView('bibles') }}>Descargar / Importar Biblias…</button>
              <button onClick={() => { setOpenMenu(null); setView('fonts') }}>Importar tipografías…</button>
              <button onClick={() => { setOpenMenu(null); setShowMediaBin(true); void importMedia('bg-songs') }}>
                Importar fondos / videos / imágenes…
              </button>
              <div className="context-sep" />
              <button onClick={() => { setOpenMenu(null); void window.api.shell.openDataFolder() }}>
                Abrir carpeta de datos en la PC
              </button>
            </div>
          )}
        </div>

        <div className="menu-root">
          <button
            className={`menu-trigger ${openMenu === 'editar' ? 'open' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'editar' ? null : 'editar'))}
            onMouseEnter={() => openMenu && setOpenMenu('editar')}
          >
            Editar
          </button>
          {openMenu === 'editar' && (
            <div className="menu-dropdown">
              <button
                onClick={() => {
                  setOpenMenu(null)
                  if (!activeSong) newSong()
                  else setView('edit')
                }}
              >
                Editar letra de canción actual
              </button>
              <button
                disabled={!activeSong}
                onClick={() => {
                  setOpenMenu(null)
                  setView('show')
                  setCustomizeMode((v) => !v)
                }}
              >
                Personalizar fondos / tipografías de canción
              </button>
              <button
                disabled={!targetPlaylist}
                onClick={() => {
                  setOpenMenu(null)
                  if (targetPlaylist) renamePlaylist(targetPlaylist)
                }}
              >
                Renombrar programa actual…
              </button>
            </div>
          )}
        </div>

        <div className="menu-root">
          <button
            className={`menu-trigger ${openMenu === 'ver' ? 'open' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'ver' ? null : 'ver'))}
            onMouseEnter={() => openMenu && setOpenMenu('ver')}
          >
            Ver
          </button>
          {openMenu === 'ver' && (
            <div className="menu-dropdown">
              <button onClick={() => { setOpenMenu(null); setShowMediaBin((v) => !v) }}>
                {showMediaBin ? '✓ Bandeja de Medios' : 'Bandeja de Medios'}
              </button>
              <div className="context-sep" />
              <div className="menu-section-label">Apariencia de la app</div>
              {UI_THEMES.map((t) => (
                <button key={t.id} onClick={() => { setUiTheme(t.id); setOpenMenu(null) }}>
                  {uiTheme === t.id ? `✓ ${t.name}` : t.name}
                </button>
              ))}
              <div className="context-sep" />
              <button
                onClick={() => {
                  setLayout({ left: 240, right: 355, media: 215 })
                  setOpenMenu(null)
                }}
              >
                Restablecer tamaño de paneles
              </button>
            </div>
          )}
        </div>

        <div className="menu-root">
          <button
            className={`menu-trigger ${openMenu === 'proyeccion' ? 'open' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'proyeccion' ? null : 'proyeccion'))}
            onMouseEnter={() => openMenu && setOpenMenu('proyeccion')}
          >
            Proyección
          </button>
          {openMenu === 'proyeccion' && (
            <div className="menu-dropdown">
              <button onClick={() => { setOpenMenu(null); void toggleOutput('audience') }}>
                {status.audience.open ? 'Cerrar pantalla Público' : 'Abrir pantalla Público'}
              </button>
              <button onClick={() => { setOpenMenu(null); void toggleOutput('stage') }}>
                {status.stage.open ? 'Cerrar pantalla Pastor / Músicos' : 'Abrir pantalla Pastor / Músicos'}
              </button>
              <div className="context-sep" />
              <button onClick={() => { setOpenMenu(null); toggleLogo() }}>
                <span>{live.logo ? 'Ocultar Logo' : 'Mostrar Logo'}</span>
                <kbd>F3</kbd>
              </button>
              <button onClick={() => { setOpenMenu(null); pushState((c) => ({ ...c, black: !c.black })) }}>
                <span>{live.black ? 'Quitar pantalla en negro' : 'Pantalla en negro'}</span>
                <kbd>F2</kbd>
              </button>
              <button onClick={() => { setOpenMenu(null); hideSlideText() }}>
                <span>Limpiar texto</span>
                <kbd>Esc</kbd>
              </button>
            </div>
          )}
        </div>

        <div className="menu-root">
          <button
            className={`menu-trigger ${openMenu === 'temas' ? 'open' : ''}`}
            onClick={() => setOpenMenu((m) => (m === 'temas' ? null : 'temas'))}
            onMouseEnter={() => openMenu && setOpenMenu('temas')}
          >
            Temas
          </button>
          {openMenu === 'temas' && (
            <div className="menu-dropdown">
              <button onClick={() => { setOpenMenu(null); setView('themes') }}>Abrir Gestor de Temas…</button>
              <div className="context-sep" />
              <div className="menu-section-label">Aplicar estilo rápido</div>
              {THEME_PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => {
                    changeTheme({ ...theme, ...p.theme })
                    setOpenMenu(null)
                    notify(`Tema "${p.name}" aplicado.`, 'ok')
                  }}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="menu-root">
          <button
            className="menu-trigger"
            onClick={() => {
              setOpenMenu(null)
              setShowSettings(true)
            }}
          >
            Ajustes
          </button>
        </div>

        <div className="menu-root">
          <button
            className="menu-trigger"
            onClick={() => {
              setOpenMenu(null)
              setShowAbout(true)
            }}
          >
            Acerca de
          </button>
        </div>
      </nav>

      {/* BARRA SUPERIOR ESTILO PROPRESENTER 7 */}
      <header className="pp-toolbar">
        <div className="tb-group">
          <button
            className="tb-btn"
            onClick={() => setShowWebSearch(true)}
            title="Buscar letras de canciones en internet e importarlas con secciones"
          >
            <IconSearch />
            <span>Letras Web</span>
          </button>
          <button
            className={`tb-btn ${view === 'fonts' ? 'active' : ''}`}
            onClick={() => setView('fonts')}
            title="Importar tipografías TTF / OTF / WOFF"
          >
            <IconFont />
            <span>Tipografías</span>
          </button>
          <button
            className={`tb-btn ${view === 'themes' ? 'active' : ''}`}
            onClick={() => setView((v) => (v === 'themes' ? 'show' : 'themes'))}
            title="Abrir galería y editor de temas de proyección"
          >
            <IconTheme />
            <span>Temas</span>
          </button>
        </div>

        <div className="tb-group tb-modes">
          <button className={`tb-btn ${view === 'show' ? 'active' : ''}`} onClick={() => setView('show')}>
            <IconShow />
            <span>Mostrar</span>
          </button>
          <button
            className={`tb-btn ${view === 'edit' ? 'active' : ''}`}
            onClick={() => {
              if (!activeSong) newSong()
              else setView('edit')
            }}
          >
            <IconEdit />
            <span>Editar</span>
          </button>
          <button className={`tb-btn ${view === 'bible' ? 'active' : ''}`} onClick={() => setView('bible')}>
            <IconBible />
            <span>Biblia</span>
          </button>
          <button className={`tb-btn ${view === 'bibles' ? 'active' : ''}`} onClick={() => setView('bibles')}>
            <IconLibrary />
            <span>Biblias</span>
          </button>
        </div>

        <div className="tb-spacer" />

        <div className="tb-group">
          <select
            className="ui-theme-select"
            value={uiTheme}
            onChange={(e) => setUiTheme(e.target.value as UiTheme)}
            title="Tema visual de la aplicación"
          >
            <option value="dark">Oscuro (Pro)</option>
            <option value="light">Claro (Día)</option>
            <option value="navy">Azul Noche</option>
            <option value="purple">Púrpura Culto</option>
            <option value="contrast">Cabina (Contraste)</option>
          </select>
          <button
            className={`tb-btn ${live.logo ? 'logo-active' : ''}`}
            onClick={toggleLogo}
            title="Mostrar u ocultar Logo de la iglesia sobre la proyección (F3)"
          >
            <IconLogo />
            <span>Logo</span>
          </button>
          <button
            className={`tb-btn ${showMediaBin ? 'active' : ''}`}
            onClick={() => setShowMediaBin((v) => !v)}
            title="Mostrar u ocultar bandeja de videos e imágenes"
          >
            <IconMedia />
            <span>Medios</span>
          </button>
          <button
            className="tb-btn tb-screen"
            onClick={() => void toggleOutput('audience')}
            title="Abrir o cerrar pantalla de proyección al público"
          >
            <span className={`status-dot ${status.audience.open ? 'on' : 'off'}`} />
            <span>Público</span>
          </button>
          <button
            className="tb-btn tb-screen"
            onClick={() => void toggleOutput('stage')}
            title="Abrir o cerrar pantalla de escenario"
          >
            <span className={`status-dot ${status.stage.open ? 'on' : 'off'}`} />
            <span>Escenario</span>
          </button>
        </div>
      </header>

      {/* CUERPO DE 3 COLUMNAS REDIMENSIONABLES */}
      <div
        className="pp-body"
        style={{ gridTemplateColumns: `${layout.left}px 5px 1fr 5px ${layout.right}px` }}
      >
        {/* COLUMNA IZQUIERDA: PROGRAMA DEL SERVICIO + BIBLIOTECA */}
        <aside className="left-panel">
          <div className="left-top">
            <div className="side-title">
              <span>BIBLIOTECA</span>
              <button className="icon-btn" onClick={newSong} title="Nueva canción">
                <IconPlus />
              </button>
            </div>
            <button
              className={`side-item ${source === 'library' ? 'active' : ''}`}
              onClick={() => selectSource('library')}
            >
              <span>Canciones</span>
              <span className="count">{songs.length}</span>
            </button>
            <button
              className={`side-item ${source === 'presentations' ? 'active' : ''}`}
              onClick={() => selectSource('presentations')}
            >
              <span>Presentaciones (PPT / Mac)</span>
              <span className="count">{presentations.length}</span>
            </button>

            <div className="side-title" style={{ marginTop: 10 }}>
              <span>PROGRAMA DEL SERVICIO</span>
              <div className="row">
                <button className="icon-btn tiny" onClick={() => void importPlaylist()} title="Cargar programa desde archivo">
                  Abrir
                </button>
                <button className="icon-btn" onClick={addPlaylist} title="Nuevo programa de servicio">
                  <IconPlus />
                </button>
              </div>
            </div>
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className={`side-item ${source === pl.id ? 'active' : ''}`}
                onClick={() => selectSource(pl.id)}
                onDoubleClick={() => renamePlaylist(pl)}
                onContextMenu={(e) => openLeftMenu(e, { kind: 'playlist', pl })}
                title="Clic para abrir · Doble clic para renombrar · Clic derecho: opciones"
              >
                <span className="truncate">{pl.name}</span>
                <div className="row">
                  <span className="count">{pl.items.filter((i) => i.type !== 'header').length}</span>
                  {playlists.length > 1 && (
                    <button
                      className="icon-btn tiny"
                      onClick={(e) => {
                        e.stopPropagation()
                        removePlaylist(pl.id)
                      }}
                      title="Eliminar programa"
                    >
                      <IconTrash size={11} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="left-items">
            <div className="side-title">
              <span className="truncate">
                {source === 'library'
                  ? `${filteredSongs.length} CANCIONES`
                  : source === 'presentations'
                    ? `${presentations.length} PRESENTACIONES`
                    : `${currentPlaylist?.name.toUpperCase() ?? 'PROGRAMA'} (${currentPlaylist?.items.filter((i) => i.type !== 'header').length ?? 0})`}
              </span>
              <div className="row">
                {source === 'library' ? (
                  <>
                    <button className="btn tiny" onClick={() => void importSongs()} title="Importar TXT, OpenLyrics, Pro6, ChordPro">
                      Importar
                    </button>
                    <button className="icon-btn" onClick={newSong} title="Crear canción nueva">
                      <IconPlus />
                    </button>
                  </>
                ) : source === 'presentations' ? (
                  <button
                    className="btn tiny primary"
                    disabled={importingPres}
                    onClick={() => void importPresentation()}
                    title="Importar PowerPoint (.pptx/.ppt), Keynote (.key), PDF o imágenes"
                  >
                    {importingPres ? 'Cargando…' : '+ Importar'}
                  </button>
                ) : (
                  currentPlaylist && (
                    <button
                      className="btn tiny"
                      onClick={() => void exportPlaylist(currentPlaylist)}
                      title="Guardar este programa en un archivo para llevarlo a otra PC"
                    >
                      Guardar
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Barra de precarga rápida dentro del programa del servicio */}
            {source !== 'library' && source !== 'presentations' && (
              <div className="quick-add-bar">
                <button className="btn tiny" onClick={() => setView('bible')} title="Buscar y precargar versículos">
                  + Versículo
                </button>
                <button className="btn tiny" onClick={() => selectSource('library')} title="Elegir canciones de tu biblioteca">
                  + Canción
                </button>
                <button
                  className="btn tiny"
                  disabled={importingPres}
                  onClick={() => void importPresentation()}
                  title="Importar diapositivas de PowerPoint (.pptx), Keynote (.key) o PDF"
                >
                  + PPT / Mac
                </button>
                <button className="btn tiny" onClick={addHeaderToPlaylist} title="Agregar separador (ej. Alabanza)">
                  + Bloque
                </button>
              </div>
            )}

            <div className="items-scroll">
              {source === 'library' ? (
                filteredSongs.length === 0 ? (
                  <div className="empty-mini">
                    <p className="muted">Sin canciones aún.</p>
                    <button className="btn primary small" onClick={newSong}>
                      + Nueva canción
                    </button>
                  </div>
                ) : (
                  filteredSongs.map((s) => (
                    <div
                      key={s.id}
                      className={`item-row ${activeSong?.id === s.id ? 'active' : ''}`}
                      onClick={() => void openSong(s.id, view === 'edit')}
                      onContextMenu={(e) => openLeftMenu(e, { kind: 'song', song: s })}
                      title="Clic para abrir · Clic derecho: editar o eliminar"
                    >
                      <div className="truncate">
                        <div className="item-title truncate">{s.title}</div>
                        {s.author && <div className="item-sub truncate">{s.author}</div>}
                      </div>
                      <div className="row">
                        <button
                          className="icon-btn tiny"
                          title={`Agregar a "${targetPlaylist?.name ?? 'programa'}"`}
                          onClick={(e) => {
                            e.stopPropagation()
                            addItemToPlaylist({ id: `it-${Date.now()}`, type: 'song', songId: s.id, title: s.title })
                          }}
                        >
                          <IconPlus size={12} />
                        </button>
                        <button
                          className="icon-btn tiny danger"
                          title="Eliminar canción"
                          onClick={(e) => {
                            e.stopPropagation()
                            void deleteSong(s.id)
                          }}
                        >
                          <IconTrash size={11} />
                        </button>
                      </div>
                    </div>
                  ))
                )
              ) : source === 'presentations' ? (
                presentations.length === 0 ? (
                  <div className="empty-mini">
                    <p className="muted" style={{ fontSize: 12 }}>
                      Importa presentaciones de PowerPoint (.pptx), Keynote de Mac (.key) o PDF respetando 100% sus
                      estilos y tipografías.
                    </p>
                    <button
                      className="btn primary small"
                      disabled={importingPres}
                      onClick={() => void importPresentation()}
                    >
                      {importingPres ? 'Importando…' : '+ Importar PPT / Keynote / PDF'}
                    </button>
                  </div>
                ) : (
                  presentations
                    .filter((p) => !itemFilter.trim() || p.title.toLowerCase().includes(itemFilter.trim().toLowerCase()))
                    .map((p) => (
                      <div
                        key={p.id}
                        className={`item-row ${activeCue?.kind === 'presentation' && activeCue.pres.id === p.id ? 'active' : ''}`}
                        onClick={() => {
                          setActiveCue({ kind: 'presentation', pres: p })
                          setActiveSlideIdx(-1)
                          setView('show')
                        }}
                        onContextMenu={(e) => openLeftMenu(e, { kind: 'presentation', pres: p })}
                        title="Clic para abrir · Clic derecho: opciones o eliminar"
                      >
                        <div className="truncate">
                          <div className="item-title truncate">{p.title}</div>
                          <div className="item-sub truncate">
                            {p.sourceType.toUpperCase()} · {p.slides.length} diapositivas
                          </div>
                        </div>
                        <div className="row">
                          <button
                            className="icon-btn tiny"
                            title={`Agregar a "${targetPlaylist?.name ?? 'programa'}"`}
                            onClick={(e) => {
                              e.stopPropagation()
                              addItemToPlaylist({ id: `it-${Date.now()}`, type: 'presentation', presId: p.id, title: p.title })
                            }}
                          >
                            <IconPlus size={12} />
                          </button>
                          <button
                            className="icon-btn tiny danger"
                            title="Eliminar presentación"
                            onClick={(e) => {
                              e.stopPropagation()
                              void deletePresentation(p.id)
                            }}
                          >
                            <IconTrash size={11} />
                          </button>
                        </div>
                      </div>
                    ))
                )
              ) : filteredPlaylistItems.length === 0 ? (
                <div className="empty-mini">
                  <p className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
                    Precarga aquí todo el orden del culto: canciones, versículos bíblicos, videos e imágenes.
                  </p>
                </div>
              ) : (
                filteredPlaylistItems.map((it, visIdx) => {
                  const realIdx = currentPlaylist ? currentPlaylist.items.findIndex((x) => x.id === it.id) : visIdx
                  const isActive =
                    (it.type === 'song' && activeCue?.kind === 'song' && activeCue.song.id === it.songId) ||
                    (it.type === 'bible' && activeCue?.kind === 'bible' && activeCue.itemId === it.id) ||
                    (it.type === 'media' && activeCue?.kind === 'media' && activeCue.itemId === it.id)
                  const canDrag = !itemFilter.trim() && !!currentPlaylist

                  if (it.type === 'header') {
                    return (
                      <div
                        key={it.id}
                        className="pl-header"
                        style={{ background: it.color }}
                        draggable={canDrag}
                        onDragStart={() => setDragIdx(realIdx)}
                        onDragOver={(e) => canDrag && e.preventDefault()}
                        onDrop={() => {
                          if (currentPlaylist && dragIdx !== null) movePlaylistItem(currentPlaylist.id, dragIdx, realIdx)
                          setDragIdx(null)
                        }}
                      >
                        <span className="truncate">{it.title}</span>
                        <button
                          className="icon-btn tiny"
                          onClick={() => currentPlaylist && removePlaylistItem(currentPlaylist.id, it.id)}
                          title="Quitar bloque"
                        >
                          ×
                        </button>
                      </div>
                    )
                  }
                  return (
                    <div
                      key={it.id}
                      className={`item-row pl-item ${isActive ? 'active' : ''}`}
                      draggable={canDrag}
                      onDragStart={() => setDragIdx(realIdx)}
                      onDragOver={(e) => canDrag && e.preventDefault()}
                      onDrop={() => {
                        if (currentPlaylist && dragIdx !== null) movePlaylistItem(currentPlaylist.id, dragIdx, realIdx)
                        setDragIdx(null)
                      }}
                      onClick={() => openPlaylistItem(it)}
                      onContextMenu={(e) =>
                        currentPlaylist &&
                        openLeftMenu(e, {
                          kind: 'playlist-item',
                          plId: currentPlaylist.id,
                          item: it,
                          idx: realIdx,
                          total: currentPlaylist.items.length
                        })
                      }
                      title="Clic para abrir · Arrastra para reordenar · Clic derecho: quitar o mover"
                    >
                      <span className={`item-tag ${it.type}`}>
                        {it.type === 'song' ? '♪' : it.type === 'bible' ? '✝' : it.type === 'presentation' ? '▣' : '▶'}
                      </span>
                      <span className="truncate grow">{it.title}</span>
                      <div className="pl-item-actions" onClick={(e) => e.stopPropagation()}>
                        {canDrag && realIdx > 0 && (
                          <button
                            className="icon-btn tiny"
                            title="Subir"
                            onClick={() => currentPlaylist && movePlaylistItem(currentPlaylist.id, realIdx, realIdx - 1)}
                          >
                            ↑
                          </button>
                        )}
                        {canDrag && currentPlaylist && realIdx < currentPlaylist.items.length - 1 && (
                          <button
                            className="icon-btn tiny"
                            title="Bajar"
                            onClick={() => movePlaylistItem(currentPlaylist.id, realIdx, realIdx + 1)}
                          >
                            ↓
                          </button>
                        )}
                        <button
                          className="icon-btn tiny"
                          title="Quitar del programa"
                          onClick={() => currentPlaylist && removePlaylistItem(currentPlaylist.id, it.id)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="left-filter">
              <input
                ref={filterRef}
                className="mini-search"
                value={itemFilter}
                placeholder="Filtrar…"
                onChange={(e) => setItemFilter(e.target.value)}
              />
            </div>
          </div>
        </aside>

        <div className="resizer-v" onMouseDown={(e) => startResize('left', e)} title="Arrastra para ajustar el ancho" />

        {/* COLUMNA CENTRAL: CUADRÍCULA DE DIAPOSITIVAS / EDITOR / BIBLIA + BANDEJA DE MEDIOS */}
        <section className="center-panel">
          <div className="center-main">
            {view === 'show' && (
              <div className="show-view">
                {activeCue?.kind === 'song' ? (
                  <>
                    <div className="pres-header">
                      <div className="row gap truncate">
                        <strong className="truncate">{activeCue.song.title}</strong>
                        {activeCue.song.author && <span className="muted truncate">— {activeCue.song.author}</span>}
                        {activeCue.song.key && <span className="meta-pill">Tono {activeCue.song.key}</span>}
                        {activeCue.song.tempo && <span className="meta-pill">{activeCue.song.tempo} BPM</span>}
                      </div>
                      <div className="row gap">
                        <button
                          className={`btn small ${customizeMode || selectedSlideKeys.length > 0 ? 'primary' : ''}`}
                          onClick={() => {
                            setCustomizeMode((v) => {
                              if (v) setSelectedSlideKeys([])
                              return !v
                            })
                          }}
                          title="Asignar fondo por defecto a la canción y fondos o tipografías por diapositiva"
                        >
                          Personalizar
                        </button>
                        <button
                          className="btn small"
                          onClick={() =>
                            addItemToPlaylist({
                              id: `it-${Date.now()}`,
                              type: 'song',
                              songId: activeCue.song.id,
                              title: activeCue.song.title
                            })
                          }
                        >
                          + Al programa
                        </button>
                        <button className="btn small" onClick={() => setView('edit')}>
                          Editar letra
                        </button>
                        {nextProgramItem && (
                          <button className="btn primary small" onClick={() => openPlaylistItem(nextProgramItem)}>
                            Siguiente: {nextProgramItem.title} ▶
                          </button>
                        )}
                      </div>
                    </div>

                    {(customizeMode || selectedSlideKeys.length > 0) && (
                      <SongStyleBar
                        song={activeCue.song}
                        slides={songSlides}
                        selectedKeys={selectedSlideKeys}
                        media={media}
                        fonts={fonts}
                        globalTheme={theme}
                        onUpdateSong={persistSongStyle}
                        onApplySelection={applySelectionStyle}
                        onClearSelectionOverrides={clearSelectionStyle}
                        onSelectAll={() => setSelectedSlideKeys(songSlides.map((x) => x.key))}
                        onSelectSection={selectSameSectionSlides}
                        onClearSelection={() => {
                          setSelectedSlideKeys([])
                          setLastSelectedIdx(null)
                        }}
                      />
                    )}

                    {activeCue.song.arrangement.length > 0 && (
                      <div className="arr-bar">
                        <span className="muted">Orden:</span>
                        {activeCue.song.arrangement.map((id, i) => {
                          const sec = activeCue.song.sections.find((s) => s.id === id)
                          if (!sec) return null
                          return (
                            <span key={`${id}-${i}`} className="arr-chip">
                              {shortLabel(sec.name)}
                            </span>
                          )
                        })}
                      </div>
                    )}

                    <div
                      className="slides-grid"
                      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${slideScale}px, 1fr))` }}
                    >
                      {songSlides.map((s, i) => {
                        const isFirstOfSection = i === 0 || songSlides[i - 1].sectionId !== s.sectionId
                        const hotkey = isFirstOfSection ? sectionHotkeys.get(s.sectionId) : undefined
                        const isLive =
                          isCueLive &&
                          activeSlideIdx === i &&
                          live.slide?.kind === 'lyrics' &&
                          live.slide.text === s.text
                        const isPreview = !isLive && preview?.cueKey === currentCueKey && previewSlideIdx === i
                        const isSelected = selectedSlideKeys.includes(s.key)
                        const effTheme = resolveSongSlideTheme(theme, activeCue.song, s.key)
                        const effBg = resolveSongSlideBackground(activeCue.song, s.key, mediaById, null)
                        const slideOv = activeCue.song.slideOverrides?.[s.key]
                        const hasSlideBgOv = slideOv && 'bgId' in slideOv && slideOv.bgId !== undefined
                        const hasSlideThemeOv = Boolean(slideOv?.theme && Object.keys(slideOv.theme).length > 0)
                        const bgThumbSrc =
                          effBg.media && !effBg.media.missing
                            ? effBg.media.kind === 'image'
                              ? mediaUrl(effBg.media.id)
                              : effBg.media.hasThumb
                                ? thumbUrl(effBg.media.id)
                                : null
                            : null
                        return (
                          <div
                            key={s.key}
                            className={`slide-card ${isLive ? 'live' : ''} ${isPreview ? 'previewed' : ''} ${isSelected ? 'selected' : ''} ${dropTargetKey === s.key ? 'drop-target' : ''}`}
                            onDragOver={(e) => {
                              if (e.dataTransfer.types.includes('application/x-cdd-media-id')) {
                                e.preventDefault()
                                e.dataTransfer.dropEffect = 'copy'
                                if (dropTargetKey !== s.key) setDropTargetKey(s.key)
                              }
                            }}
                            onDragLeave={() => {
                              if (dropTargetKey === s.key) setDropTargetKey(null)
                            }}
                            onDrop={(e) => {
                              const mediaId = e.dataTransfer.getData('application/x-cdd-media-id')
                              setDropTargetKey(null)
                              if (mediaId) {
                                e.preventDefault()
                                handleDropMediaOnSlide(s.key, mediaId)
                              }
                            }}
                            onClick={(e) => {
                              if (customizeMode || e.ctrlKey || e.metaKey || e.shiftKey) {
                                handleToggleSlideSelection(i, e.shiftKey)
                                return
                              }
                              if (isLive) hideSlideText()
                              else if (isCueLive) projectSongSlide(i)
                              else stageSongSlide(i)
                            }}
                            onDoubleClick={(e) => {
                              if (customizeMode || e.ctrlKey || e.metaKey || e.shiftKey) return
                              if (!isCueLive) projectSongSlide(i)
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault()
                              if (customizeMode) handleToggleSlideSelection(i, false)
                              else stageSongSlide(i)
                            }}
                            title={
                              customizeMode
                                ? 'Clic: seleccionar · Shift+Clic: seleccionar rango · Arrastra un fondo desde Medios'
                                : isLive
                                  ? 'En pantalla — clic nuevamente para ocultar el texto'
                                  : isCueLive
                                    ? 'Clic para proyectar · Ctrl/Shift+Clic para seleccionar estilo'
                                    : '1 clic: Previa · Doble clic: Enviar al Público · Ctrl/Shift+Clic: seleccionar'
                            }
                          >
                            <div className="slide-card-body">
                              {bgThumbSrc && <img className="slide-card-bg" src={bgThumbSrc} alt="" draggable={false} />}
                              {bgThumbSrc && <div className="slide-card-scrim" />}
                              {hotkey && <span className="hotkey-badge">{hotkey}</span>}
                              <div className="slide-card-badges">
                                {hasSlideBgOv && (
                                  <span className="slide-ov-badge bg" title="Fondo personalizado en esta diapositiva">
                                    {slideOv?.bgId === null ? 'SIN BG' : 'BG'}
                                  </span>
                                )}
                                {hasSlideThemeOv && (
                                  <span className="slide-ov-badge font" title="Tipografía / estilo personalizado">
                                    Aa
                                  </span>
                                )}
                                {effBg.missingId && (
                                  <span className="slide-ov-badge warn" title="El archivo de fondo asignado no se encuentra">
                                    !
                                  </span>
                                )}
                              </div>
                              <div
                                className="slide-card-text"
                                style={{
                                  fontFamily: cssFont(effTheme.fontFamily),
                                  color: effTheme.color,
                                  textTransform: effTheme.uppercase ? 'uppercase' : 'none',
                                  fontWeight: effTheme.bold ? 700 : 400,
                                  textAlign: effTheme.align
                                }}
                              >
                                <RichText text={s.text} />
                              </div>
                            </div>
                            <div className="slide-card-bar" style={{ background: s.color }}>
                              <span className="slide-num">{i + 1}</span>
                              <span className="truncate">{s.label}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div className="show-footer">
                      <div className="row gap">
                        <span className="muted">Líneas por diapositiva:</span>
                        {[2, 3, 4, 6].map((n) => (
                          <button
                            key={n}
                            className={`btn tiny ${linesPerSlide === n ? 'primary' : ''}`}
                            onClick={() => changeLinesPerSlide(n)}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <div className="row gap">
                        <span className="muted">
                          {isCueLive
                            ? 'En vivo: clic cambia / clic en activa oculta · ← / → avanza'
                            : '1 clic: Previa · Doble clic o "Enviar ▶": Público'}
                        </span>
                        <div className="row" style={{ gap: 4 }} title="Tamaño de las diapositivas en cuadrícula">
                          <span className="muted" style={{ fontSize: 11 }}>
                            Tamaño:
                          </span>
                          <button
                            className="btn tiny"
                            onClick={() => setSlideScale((v) => Math.max(150, v - 30))}
                            title="Reducir tamaño de tarjetas"
                          >
                            −
                          </button>
                          <input
                            type="range"
                            min={150}
                            max={420}
                            step={10}
                            value={slideScale}
                            onChange={(e) => setSlideScale(+e.target.value)}
                            style={{ width: 95 }}
                          />
                          <button
                            className="btn tiny"
                            onClick={() => setSlideScale((v) => Math.min(420, v + 30))}
                            title="Agrandar tarjetas para leer mejor"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                ) : activeCue?.kind === 'bible' ? (
                  <>
                    <div className="pres-header">
                      <div className="row gap truncate">
                        <span className="meta-pill bible-pill">BIBLIA</span>
                        <strong className="truncate">{activeCue.title}</strong>
                      </div>
                      <div className="row gap">
                        {bibleSlides.length > 1 && (
                          <button
                            className="btn small"
                            onClick={() => projectBible(activeCue.blocks)}
                            title="Mostrar todos los versículos juntos en una sola pantalla"
                          >
                            Proyectar todos juntos
                          </button>
                        )}
                        {nextProgramItem && (
                          <button className="btn primary small" onClick={() => openPlaylistItem(nextProgramItem)}>
                            Siguiente: {nextProgramItem.title} ▶
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      className="slides-grid"
                      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${slideScale}px, 1fr))` }}
                    >
                      {bibleSlides.map((s, i) => {
                        const isLive =
                          isCueLive &&
                          activeSlideIdx === i &&
                          live.slide?.kind === 'bible' &&
                          live.slide.blocks[0]?.reference === s.blocks[0]?.reference
                        const isPreview = !isLive && preview?.cueKey === currentCueKey && previewSlideIdx === i
                        return (
                          <div
                            key={s.key}
                            className={`slide-card ${isLive ? 'live' : ''} ${isPreview ? 'previewed' : ''}`}
                            onClick={() => {
                              if (isLive) hideSlideText()
                              else if (isCueLive) projectBibleSlide(i)
                              else stageBibleSlide(i)
                            }}
                            onDoubleClick={() => {
                              if (!isCueLive) projectBibleSlide(i)
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault()
                              stageBibleSlide(i)
                            }}
                            title={
                              isLive
                                ? 'En pantalla — clic nuevamente para ocultar el texto'
                                : isCueLive
                                  ? 'Clic para proyectar'
                                  : '1 clic: Previa · Doble clic: Enviar al Público'
                            }
                          >
                            <div className="slide-card-body">
                              <div
                                className="slide-card-text"
                                style={{
                                  fontFamily: cssFont(theme.fontFamily),
                                  textTransform: theme.uppercase ? 'uppercase' : 'none',
                                  fontWeight: theme.bold ? 700 : 400
                                }}
                              >
                                {s.previewText}
                              </div>
                            </div>
                            <div className="slide-card-bar" style={{ background: '#0e7c7b' }}>
                              <span className="slide-num">{i + 1}</span>
                              <span className="truncate">{s.label}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div className="show-footer">
                      <span className="muted">
                        {isCueLive
                          ? 'En vivo: clic cambia / clic en activo oculta · ← / → avanza versículo'
                          : '1 clic: Previa · Doble clic o "Enviar ▶": Público'}
                      </span>
                      <div className="row" style={{ gap: 4 }} title="Tamaño de las diapositivas en cuadrícula">
                        <span className="muted" style={{ fontSize: 11 }}>
                          Tamaño:
                        </span>
                        <button
                          className="btn tiny"
                          onClick={() => setSlideScale((v) => Math.max(150, v - 30))}
                          title="Reducir tamaño"
                        >
                          −
                        </button>
                        <input
                          type="range"
                          min={150}
                          max={420}
                          step={10}
                          value={slideScale}
                          onChange={(e) => setSlideScale(+e.target.value)}
                          style={{ width: 95 }}
                        />
                        <button
                          className="btn tiny"
                          onClick={() => setSlideScale((v) => Math.min(420, v + 30))}
                          title="Agrandar tarjetas"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </>
                ) : activeCue?.kind === 'media' ? (
                  <>
                    <div className="pres-header">
                      <div className="row gap truncate">
                        <span className="meta-pill media-pill">
                          {activeCue.media.kind === 'video'
                            ? 'VIDEO'
                            : activeCue.media.kind === 'image'
                              ? 'IMAGEN'
                              : 'AUDIO'}
                        </span>
                        <strong className="truncate">{activeCue.media.name}</strong>
                      </div>
                      <div className="row gap">
                        {activeCue.media.kind !== 'audio' && (
                          <div className="segmented" title="Tamaño de proyección para este medio">
                            {(
                              [
                                ['scale-down', 'Original'],
                                ['contain', 'Ajustar'],
                                ['cover', 'Llenar'],
                                ['fill', 'Estirar']
                              ] as const
                            ).map(([fitVal, label]) => (
                              <button
                                key={fitVal}
                                className={defaultMediaFit(activeCue.media) === fitVal ? 'active' : ''}
                                onClick={() => void changeMediaFit(activeCue.media, fitVal)}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        )}
                        <button className="btn primary small" onClick={() => selectMedia(activeCue.media)}>
                          ▶ Enviar al Público
                        </button>
                        {nextProgramItem && (
                          <button className="btn small" onClick={() => openPlaylistItem(nextProgramItem)}>
                            Siguiente: {nextProgramItem.title} ▶
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="media-cue-stage">
                      <div
                        className={`media-cue-card ${live.background?.mediaId === activeCue.media.id || live.audio?.mediaId === activeCue.media.id ? 'live' : ''}`}
                        onClick={() => stageMedia(activeCue.media)}
                        onDoubleClick={() => selectMedia(activeCue.media)}
                        title="1 clic: ver en Previa · Doble clic: enviar al Público"
                      >
                        <div className="media-thumb">
                          {activeCue.media.kind === 'image' && (
                            <img
                              style={{ objectFit: defaultMediaFit(activeCue.media) }}
                              src={mediaUrl(activeCue.media.id)}
                              alt={activeCue.media.name}
                            />
                          )}
                          {activeCue.media.kind === 'video' && activeCue.media.hasThumb && (
                            <img
                              style={{ objectFit: defaultMediaFit(activeCue.media) }}
                              src={thumbUrl(activeCue.media.id)}
                              alt={activeCue.media.name}
                            />
                          )}
                          {activeCue.media.kind === 'video' && !activeCue.media.hasThumb && (
                            <div className="media-placeholder">VIDEO LISTO EN PREVIA</div>
                          )}
                          {activeCue.media.kind === 'audio' && (
                            <div className="media-placeholder">
                              <IconAudio size={40} />
                            </div>
                          )}
                        </div>
                        <div className="slide-card-bar" style={{ background: '#7c3aed' }}>
                          <span>▶</span>
                          <span className="truncate">
                            {activeCue.media.name} — 1 clic: Previa · doble clic: Público
                          </span>
                        </div>
                      </div>
                    </div>
                  </>
                ) : activeCue?.kind === 'presentation' ? (
                  <>
                    <div className="pres-header">
                      <div className="row gap truncate">
                        <span className="meta-pill pres-pill">{activeCue.pres.sourceType.toUpperCase()}</span>
                        <strong className="truncate">{activeCue.pres.title}</strong>
                        <span className="muted">{activeCue.pres.slides.length} diapositivas</span>
                      </div>
                      <div className="row gap">
                        <button
                          className="btn small"
                          onClick={() =>
                            addItemToPlaylist({
                              id: `it-${Date.now()}`,
                              type: 'presentation',
                              presId: activeCue.pres.id,
                              title: activeCue.pres.title
                            })
                          }
                        >
                          + Al programa
                        </button>
                        <button className="btn small danger" onClick={() => void deletePresentation(activeCue.pres.id)}>
                          Eliminar
                        </button>
                        {nextProgramItem && (
                          <button className="btn primary small" onClick={() => openPlaylistItem(nextProgramItem)}>
                            Siguiente: {nextProgramItem.title} ▶
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      className="slides-grid"
                      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${slideScale}px, 1fr))` }}
                    >
                      {activeCue.pres.slides.map((s, i) => {
                        const isLive =
                          isCueLive &&
                          activeSlideIdx === i &&
                          live.slide?.kind === 'image-slide' &&
                          live.slide.presId === activeCue.pres.id &&
                          live.slide.file === s.file
                        const isPreview = !isLive && preview?.cueKey === currentCueKey && previewSlideIdx === i
                        return (
                          <div
                            key={s.file}
                            className={`slide-card ${isLive ? 'live' : ''} ${isPreview ? 'previewed' : ''}`}
                            onClick={() => {
                              if (isLive) hideSlideText()
                              else if (isCueLive) projectPresentationSlide(activeCue.pres, i)
                              else stagePresentationSlide(activeCue.pres, i)
                            }}
                            onDoubleClick={() => {
                              if (!isCueLive) projectPresentationSlide(activeCue.pres, i)
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault()
                              stagePresentationSlide(activeCue.pres, i)
                            }}
                            title={
                              isLive
                                ? 'En pantalla — clic nuevamente para ocultar'
                                : isCueLive
                                  ? 'Clic para proyectar'
                                  : '1 clic: Previa · Doble clic: Enviar al Público'
                            }
                          >
                            <div className="slide-card-body" style={{ padding: 0, background: '#000' }}>
                              <img
                                className="pres-card-img"
                                src={presSlideUrl(activeCue.pres.id, s.file)}
                                alt={`Diapositiva ${s.index}`}
                                loading="lazy"
                                draggable={false}
                              />
                            </div>
                            <div className="slide-card-bar" style={{ background: '#c2410c' }}>
                              <span className="slide-num">{s.index}</span>
                              <span className="truncate">Diapositiva {s.index}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div className="show-footer">
                      <span className="muted">
                        {isCueLive
                          ? 'En vivo: clic cambia / clic en activa oculta · ← / → avanza diapositiva'
                          : '1 clic: Previa · Doble clic o "Enviar ▶": Público'}
                      </span>
                      <div className="row" style={{ gap: 4 }} title="Tamaño de las diapositivas en cuadrícula">
                        <span className="muted" style={{ fontSize: 11 }}>
                          Tamaño:
                        </span>
                        <button
                          className="btn tiny"
                          onClick={() => setSlideScale((v) => Math.max(150, v - 30))}
                          title="Reducir tamaño"
                        >
                          −
                        </button>
                        <input
                          type="range"
                          min={150}
                          max={420}
                          step={10}
                          value={slideScale}
                          onChange={(e) => setSlideScale(+e.target.value)}
                          style={{ width: 95 }}
                        />
                        <button
                          className="btn tiny"
                          onClick={() => setSlideScale((v) => Math.min(420, v + 30))}
                          title="Agrandar tarjetas"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="empty-state">
                    <h2>Prepara tu servicio en un solo lugar</h2>
                    <p className="muted">
                      Agrega <b>canciones</b>, <b>versículos bíblicos</b>, <b>videos</b> e <b>imágenes</b> al{' '}
                      <b>Programa del servicio</b> a la izquierda para tener todo listo y proyectarlo con un clic.
                    </p>
                    <div className="row gap" style={{ justifyContent: 'center', marginTop: 14, flexWrap: 'wrap' }}>
                      <button className="btn primary" onClick={newSong}>
                        + Nueva canción
                      </button>
                      <button className="btn" onClick={() => setView('bible')}>
                        + Precargar versículos
                      </button>
                      <button className="btn" onClick={() => void importMedia()}>
                        + Importar videos / imágenes
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {view === 'edit' && activeSong && (
              <SongEditor
                song={activeSong}
                fonts={fonts}
                theme={theme}
                onSave={saveSong}
                onDelete={deleteSong}
                onExport={exportSong}
                onClose={() => setView('show')}
              />
            )}

            <div className={view === 'bible' ? 'pane-wrap' : 'pane-wrap hidden'}>
              <BibleTab
                bibles={bibles}
                rev={bibleRev}
                onStage={stageBibleBlocks}
                onProject={projectBible}
                onAddToPlaylist={(title, blocks) =>
                  addItemToPlaylist({ id: `it-${Date.now()}`, type: 'bible', title, blocks })
                }
                notify={notify}
                goLibrary={() => setView('bibles')}
              />
            </div>

            {view === 'bibles' && (
              <div className="pane-wrap scroll">
                <LibraryTab bibles={bibles} refresh={refreshBibles} notify={notify} />
              </div>
            )}

            {view === 'fonts' && (
              <div className="pane-wrap scroll">
                <FontsTab fonts={fonts} notify={notify} />
              </div>
            )}

            {view === 'themes' && (
              <div className="pane-wrap scroll">
                <ThemesView
                  theme={theme}
                  fonts={fonts}
                  transition={live.transition}
                  onTransition={(transition) => pushState((cur) => ({ ...cur, transition }))}
                  transitionDuration={live.transitionDuration ?? 600}
                  onTransitionDuration={(transitionDuration) => pushState((cur) => ({ ...cur, transitionDuration }))}
                  onChange={changeTheme}
                  notify={notify}
                />
              </div>
            )}
          </div>

          {showMediaBin && (
            <>
              <div
                className="resizer-h"
                onMouseDown={(e) => startResize('media', e)}
                title="Arrastra para ajustar la altura de Medios"
              />
              <MediaBin
                media={media}
                activeBgId={live.background?.mediaId ?? null}
                activeAudioId={live.audio?.mediaId ?? null}
                logoMediaId={logoMediaId}
                defaultBibleBgId={defaultBibleBgId}
                height={layout.media}
                onImport={importMedia}
                onOpenFreeBackgrounds={(cat) => setFreeBgModalCat(cat)}
                onRefresh={refreshMedia}
                onSelect={stageMedia}
                onLive={selectMedia}
                onPreview={stageMedia}
                onSetCategory={changeMediaCategory}
                onSetFit={changeMediaFit}
                onSetDefaultBibleBg={assignDefaultBibleBg}
                onSetLogo={assignLogo}
                onOptimizeVideo={(m) => void requestOptimizeVideo(m)}
                onAddToPlaylist={(m) =>
                  addItemToPlaylist({ id: `it-${Date.now()}`, type: 'media', mediaId: m.id, title: m.name })
                }
                onRemove={removeMedia}
              />
            </>
          )}
        </section>

        <div className="resizer-v" onMouseDown={(e) => startResize('right', e)} title="Arrastra para ajustar el ancho" />

        {/* COLUMNA DERECHA: MONITOR EN VIVO, PREVIA, PASTOR/MÚSICOS Y HERRAMIENTAS */}
        <RightPanel
          live={live}
          preview={preview?.state ?? null}
          onSendPreviewLive={sendPreviewLive}
          status={status}
          displays={displays}
          audienceDisplay={audienceDisplay}
          stageDisplay={stageDisplay}
          onAudienceDisplay={setAudienceDisplay}
          onStageDisplay={setStageDisplay}
          onToggleOutput={toggleOutput}
          progress={progress}
          onCommand={sendCommand}
          onUpdateBg={(patch) =>
            pushState((cur) => (cur.background ? { ...cur, background: { ...cur.background, ...patch } } : cur))
          }
          onClearAll={() => {
            setLiveCueKey(null)
            setActiveSlideIdx(-1)
            setProgress(null)
            pushState((cur) => ({
              ...cur,
              background: null,
              audio: null,
              slide: null,
              message: null,
              stageMessage: null,
              timerOverlay: null,
              logo: null,
              black: false,
              stage: EMPTY_STAGE
            }))
          }}
          onClearSlide={() => {
            setActiveSlideIdx(-1)
            pushState((cur) => ({ ...cur, slide: null, stage: EMPTY_STAGE }))
          }}
          onClearBg={() => {
            setProgress(null)
            pushState((cur) => ({ ...cur, background: null }))
          }}
          onClearAudio={() => pushState((cur) => ({ ...cur, audio: null }))}
          onClearMessage={() => pushState((cur) => ({ ...cur, message: null, stageMessage: null }))}
          onClearTimerOverlay={() => pushState((cur) => ({ ...cur, timerOverlay: null }))}
          onToggleLogo={toggleLogo}
          onToggleBlack={() => pushState((cur) => ({ ...cur, black: !cur.black }))}
          tool={rightTool}
          onTool={setRightTool}
          media={media}
          onImportMedia={importMedia}
          onPreviewAudio={stageMedia}
          onPlayAudio={selectMedia}
          onRemoveMedia={removeMedia}
          timers={live.timers}
          onTimers={(timers) => pushState((cur) => ({ ...cur, timers }))}
          timerOverlay={live.timerOverlay}
          onTimerOverlay={(timerOverlay) => pushState((cur) => ({ ...cur, timerOverlay }))}
          message={live.message}
          stageMessage={live.stageMessage}
          onMessage={(message) => pushState((cur) => ({ ...cur, message }))}
          onStageMessage={(stageMessage) => pushState((cur) => ({ ...cur, stageMessage }))}
          theme={theme}
          fonts={fonts}
          transition={live.transition}
          onTransition={(transition) => pushState((cur) => ({ ...cur, transition }))}
          transitionDuration={live.transitionDuration ?? 600}
          onTransitionDuration={(transitionDuration) => pushState((cur) => ({ ...cur, transitionDuration }))}
          previewMotion={previewMotion}
          onTheme={changeTheme}
          notify={notify}
        />
      </div>

      {showWebSearch && (
        <WebSongSearch
          onImport={importWebSong}
          onClose={() => setShowWebSearch(false)}
          notify={notify}
        />
      )}

      {showSettings && (
        <SettingsModal
          uiTheme={uiTheme}
          onUiTheme={setUiTheme}
          transition={live.transition}
          onTransition={(transition) => pushState((cur) => ({ ...cur, transition }))}
          transitionDuration={live.transitionDuration ?? 600}
          onTransitionDuration={(transitionDuration) => pushState((cur) => ({ ...cur, transitionDuration }))}
          linesPerSlide={linesPerSlide}
          onLinesPerSlide={changeLinesPerSlide}
          previewMotion={previewMotion}
          onPreviewMotion={setPreviewMotion}
          gpuSafeMode={gpuSafeMode}
          onGpuSafeMode={(enabled) => {
            setGpuSafeMode(enabled)
            void window.api.shell
              .setGpuSafeMode(enabled)
              .then(() =>
                notify(
                  enabled
                    ? 'Modo estable de video activado. Cierra y vuelve a abrir CdD Presenter para aplicarlo.'
                    : 'Aceleración GPU reactivada. Reinicia CdD Presenter para aplicarla.',
                  'ok'
                )
              )
              .catch((e) => notify(String(e), 'error'))
          }}
          onResetLayout={() => {
            setLayout({ left: 240, right: 355, media: 215 })
            notify('Tamaño de paneles restablecido.', 'ok')
          }}
          onOpenDataFolder={() => void window.api.shell.openDataFolder()}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}

      {freeBgModalCat && (
        <FreeBackgroundsModal
          initialCategory={freeBgModalCat}
          onInstalled={refreshMedia}
          onClose={() => setFreeBgModalCat(null)}
          notify={notify}
        />
      )}

      {optimizeQueue.length > 0 && (
        <VideoOptimizeModal
          candidate={optimizeQueue[0]}
          onDone={refreshMedia}
          onClose={() => setOptimizeQueue((cur) => cur.slice(1))}
          notify={notify}
        />
      )}

      {promptCfg && <PromptModal config={promptCfg} onClose={() => setPromptCfg(null)} />}

      {confirmCfg && <ConfirmModal config={confirmCfg} onClose={() => setConfirmCfg(null)} />}

      {leftMenu && (
        <div className="context-menu" style={{ left: leftMenu.x, top: leftMenu.y }} onClick={(e) => e.stopPropagation()}>
          {leftMenu.kind === 'song' && (
            <>
              <div className="context-title truncate">{leftMenu.song.title}</div>
              <button onClick={() => { void openSong(leftMenu.song.id, false); setLeftMenu(null) }}>Abrir en Mostrar</button>
              <button onClick={() => { void openSong(leftMenu.song.id, true); setLeftMenu(null) }}>Editar letra</button>
              <button
                onClick={() => {
                  addItemToPlaylist({ id: `it-${Date.now()}`, type: 'song', songId: leftMenu.song.id, title: leftMenu.song.title })
                  setLeftMenu(null)
                }}
              >
                + Agregar al programa
              </button>
              <div className="context-sep" />
              <button
                className="danger-item"
                onClick={() => {
                  const id = leftMenu.song.id
                  setLeftMenu(null)
                  void deleteSong(id)
                }}
              >
                Eliminar canción…
              </button>
            </>
          )}
          {leftMenu.kind === 'presentation' && (
            <>
              <div className="context-title truncate">{leftMenu.pres.title}</div>
              <button
                onClick={() => {
                  setActiveCue({ kind: 'presentation', pres: leftMenu.pres })
                  setActiveSlideIdx(-1)
                  setView('show')
                  setLeftMenu(null)
                }}
              >
                Abrir diapositivas
              </button>
              <button
                onClick={() => {
                  addItemToPlaylist({
                    id: `it-${Date.now()}`,
                    type: 'presentation',
                    presId: leftMenu.pres.id,
                    title: leftMenu.pres.title
                  })
                  setLeftMenu(null)
                }}
              >
                + Agregar al programa
              </button>
              <div className="context-sep" />
              <button
                className="danger-item"
                onClick={() => {
                  const id = leftMenu.pres.id
                  setLeftMenu(null)
                  void deletePresentation(id)
                }}
              >
                Eliminar presentación…
              </button>
            </>
          )}
          {leftMenu.kind === 'playlist-item' && (
            <>
              <div className="context-title truncate">{leftMenu.item.title}</div>
              <button onClick={() => { openPlaylistItem(leftMenu.item); setLeftMenu(null) }}>Abrir</button>
              {leftMenu.idx > 0 && (
                <button
                  onClick={() => {
                    movePlaylistItem(leftMenu.plId, leftMenu.idx, leftMenu.idx - 1)
                    setLeftMenu(null)
                  }}
                >
                  Subir ↑
                </button>
              )}
              {leftMenu.idx < leftMenu.total - 1 && (
                <button
                  onClick={() => {
                    movePlaylistItem(leftMenu.plId, leftMenu.idx, leftMenu.idx + 1)
                    setLeftMenu(null)
                  }}
                >
                  Bajar ↓
                </button>
              )}
              <div className="context-sep" />
              <button
                className="danger-item"
                onClick={() => {
                  removePlaylistItem(leftMenu.plId, leftMenu.item.id)
                  setLeftMenu(null)
                }}
              >
                Quitar del programa
              </button>
            </>
          )}
          {leftMenu.kind === 'playlist' && (
            <>
              <div className="context-title truncate">{leftMenu.pl.name}</div>
              <button onClick={() => { renamePlaylist(leftMenu.pl); setLeftMenu(null) }}>Renombrar…</button>
              <button onClick={() => { void exportPlaylist(leftMenu.pl); setLeftMenu(null) }}>Guardar servicio en PC…</button>
              {playlists.length > 1 && (
                <>
                  <div className="context-sep" />
                  <button
                    className="danger-item"
                    onClick={() => {
                      const id = leftMenu.pl.id
                      setLeftMenu(null)
                      removePlaylist(id)
                    }}
                  >
                    Eliminar programa…
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  )
}
