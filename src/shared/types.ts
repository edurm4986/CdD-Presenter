/** Tipos compartidos entre el proceso principal, el preload y la interfaz. */

/* ------------------------------------------------------------------ Biblias */

export interface BibleBook {
  /** Número canónico 1-66. */
  n: number
  /** chapters[c-1][v-1] = texto del versículo ('' si no existe). */
  chapters: string[][]
}

export interface ParsedBible {
  name: string
  abbreviation: string
  language: string
  books: BibleBook[]
}

export interface Bible extends ParsedBible {
  id: string
}

export interface BibleInfo {
  id: string
  name: string
  abbreviation: string
  language: string
  verseCount: number
}

export interface CatalogEntry {
  id: string
  name: string
  abbreviation: string
  language: string
  license: string
  url: string
}

export interface VerseLine {
  n: number
  text: string
}

export interface BibleBlock {
  reference: string
  verses: VerseLine[]
}

/* -------------------------------------------------------------- Tipografías */

export interface FontInfo {
  /** Nombre del archivo almacenado (identificador único). */
  id: string
  /** Nombre de familia CSS con el que se registra. */
  family: string
}

/* -------------------------------------------------------------------- Temas */

export interface Theme {
  fontFamily: string
  /** Tamaño base en % de la altura de la pantalla. */
  fontSize: number
  refFontSize: number
  color: string
  refColor: string
  bgColor: string
  bgImage: string | null
  align: 'left' | 'center' | 'right'
  vAlign: 'top' | 'center' | 'bottom'
  bold: boolean
  italic: boolean
  uppercase: boolean
  shadow: boolean
  padding: number
  lineHeight: number
  /** Caja detrás del texto (null = sin caja). */
  boxColor: string | null
  boxOpacity: number
  refPosition: 'top' | 'bottom'
  showNumbers: boolean
}

/* ---------------------------------------------------------------- Canciones */

export interface SongSection {
  id: string
  name: string
  /** Texto de la sección; una línea en blanco separa diapositivas. */
  text: string
}

export interface SlideOverride {
  /** undefined = hereda de la canción; null = sin fondo multimedia; string = mediaId. */
  bgId?: string | null
  /** Propiedades de tema sobrescritas para esta diapositiva. */
  theme?: Partial<Theme>
}

export interface Song {
  /** '' = canción nueva (el proceso principal asigna el id al guardar). */
  id: string
  title: string
  author: string
  copyright: string
  ccli: string
  key: string
  tempo: string
  notes: string
  sections: SongSection[]
  /** Orden de presentación (ids de sección). Vacío = orden de las secciones. */
  arrangement: string[]
  /** Fondo multimedia por defecto de la canción (mediaId). */
  defaultBgId?: string | null
  /** Personalización parcial de tema para toda la canción. */
  themeOverride?: Partial<Theme>
  /** Líneas por diapositiva guardadas para esta canción. */
  linesPerSlide?: number
  /** Personalizaciones por diapositiva (clave = SongSlide.key). */
  slideOverrides?: Record<string, SlideOverride>
  createdAt: number
  updatedAt: number
}

export type SongDraft = Omit<Song, 'id' | 'createdAt' | 'updatedAt'>

export interface SongInfo {
  id: string
  title: string
  author: string
  updatedAt: number
}

export interface SongSlide {
  key: string
  sectionId: string
  label: string
  color: string
  text: string
}

/* -------------------------------------------------------------------- Medios */

export type MediaKind = 'video' | 'image' | 'audio'

export type MediaCategory = 'general' | 'bg-songs' | 'bg-bible'

/** Modo de escala visual: scale-down = tamaño original 1:1 (sin agrandar), contain = ajustar sin recortar, cover = llenar pantalla, fill = estirar. */
export type MediaFit = 'scale-down' | 'contain' | 'cover' | 'fill'

export interface MediaInfo {
  id: string
  name: string
  kind: MediaKind
  size: number
  addedAt: number
  /** El archivo original ya no existe en el disco. */
  missing: boolean
  hasThumb: boolean
  /** Categoría del medio: general (anuncios), bg-songs (Fondos), bg-bible (Fondos Biblias). */
  category?: MediaCategory
  /** Marcado dentro de la categoría "Fondos" (retrocompatibilidad). */
  isBackground?: boolean
  /** Ajuste de escala guardado para este video o imagen. */
  fit?: MediaFit
}

/* ------------------------------------------------------------- Presentaciones */

export type PresentationSourceType = 'pptx' | 'key' | 'pdf' | 'images'

export interface PresentationSlide {
  index: number
  file: string
}

export interface Presentation {
  id: string
  title: string
  sourceType: PresentationSourceType
  slides: PresentationSlide[]
  createdAt: number
}

export type PresentationImportJob =
  | { kind: 'ready'; presentation: Presentation }
  | { kind: 'pdf'; title: string; sourceType: 'pdf' | 'pptx' | 'key'; pdfBytes: Uint8Array }

/* ------------------------------------------------------------------ Playlists */

export type PlaylistItem =
  | { id: string; type: 'song'; songId: string; title: string }
  | { id: string; type: 'media'; mediaId: string; title: string }
  | { id: string; type: 'bible'; title: string; blocks: BibleBlock[] }
  | { id: string; type: 'presentation'; presId: string; title: string }
  | { id: string; type: 'header'; title: string; color: string }

export interface Playlist {
  id: string
  name: string
  items: PlaylistItem[]
}

/** Paquete autocontenido del servicio del día (canciones completas, versículos, medios, temporizadores y tema). */
export interface ServiceBundle {
  format: 'cdd-service-v2'
  exportedAt: number
  playlist: Playlist
  songs: Song[]
  timers?: TimerState[]
  theme?: Theme
}

export interface WebSongResult {
  id: number
  title: string
  artist: string
  album: string
  lyrics: string
}

/* --------------------------------------------------------------- Temporizadores */

export type TimerMode = 'countdown' | 'to' | 'elapsed'

export interface TimerState {
  id: string
  name: string
  mode: TimerMode
  /** Duración para cuenta regresiva (segundos). */
  seconds: number
  /** Hora objetivo "HH:MM" para el modo 'to'. */
  target: string
  running: boolean
  /** Date.now() del último arranque. */
  startedAt: number
  /** Milisegundos acumulados antes del arranque actual. */
  accumulated: number
}

/* ------------------------------------------------------------------- Salida */

export interface BackgroundLayer {
  mediaId: string
  name: string
  kind: 'video' | 'image'
  loop: boolean
  muted: boolean
  volume: number
  /** Proporción original (contain), llenar pantalla (cover) o estirar (fill). */
  fit?: MediaFit
}

export interface AudioLayer {
  mediaId: string
  name: string
  loop: boolean
  volume: number
}

export type SlideContent =
  | { kind: 'lyrics'; text: string; label: string; theme: Theme }
  | { kind: 'bible'; blocks: BibleBlock[]; theme: Theme }
  | { kind: 'image-slide'; presId: string; file: string; label: string; theme: Theme }

export interface StageInfo {
  current: string
  next: string
  label: string
  nextLabel: string
  uppercase?: boolean
}

export interface LogoLayer {
  mediaId: string
  name: string
  kind: 'video' | 'image'
}

export interface OutputState {
  background: BackgroundLayer | null
  audio: AudioLayer | null
  slide: SlideContent | null
  /** Aviso visible al público (tercio inferior). */
  message: string | null
  /** Mensaje privado visible SOLO en la pantalla de Escenario (Pastor / Músicos). */
  stageMessage: string | null
  timers: TimerState[]
  /** Temporizador visible en la pantalla del público. */
  timerOverlay: string | null
  stage: StageInfo
  /** Logo de la iglesia (imagen o video en bucle) visible sobre la proyección. */
  logo: LogoLayer | null
  /** Pantalla en negro (cubre todo). */
  black: boolean
  transition: 'cut' | 'fade'
  /** Duración del fundido suave en milisegundos (ej. 200 a 2000). */
  transitionDuration?: number
}

export const EMPTY_STAGE: StageInfo = { current: '', next: '', label: '', nextLabel: '' }

export const EMPTY_OUTPUT: OutputState = {
  background: null,
  audio: null,
  slide: null,
  message: null,
  stageMessage: null,
  timers: [],
  timerOverlay: null,
  stage: EMPTY_STAGE,
  logo: null,
  black: false,
  transition: 'fade',
  transitionDuration: 600
}

export type OutputRole = 'audience' | 'stage'

export interface WindowStatus {
  open: boolean
  displayId: number | null
}

export type OutputStatus = Record<OutputRole, WindowStatus>

export interface DisplayInfo {
  id: number
  label: string
  width: number
  height: number
  isPrimary: boolean
}

export type MediaLayerName = 'background' | 'audio'

export interface MediaProgress {
  layer: MediaLayerName
  time: number
  duration: number
  paused: boolean
  ended: boolean
}

export interface MediaCommand {
  layer: MediaLayerName
  action: 'play' | 'pause' | 'restart' | 'seek'
  time?: number
}

export interface ImportResult<T> {
  imported: T[]
  errors: string[]
}

/* ---------------------------------------------------------------------- API */

export interface Api {
  bibles: {
    list(): Promise<BibleInfo[]>
    get(id: string): Promise<Bible>
    importFiles(): Promise<ImportResult<BibleInfo>>
    remove(id: string): Promise<void>
    catalog(): Promise<CatalogEntry[]>
    download(catalogId: string): Promise<BibleInfo>
  }
  fonts: {
    list(): Promise<FontInfo[]>
    read(id: string): Promise<Uint8Array>
    importFiles(): Promise<ImportResult<FontInfo>>
    remove(id: string): Promise<void>
    onChanged(cb: () => void): () => void
  }
  songs: {
    list(): Promise<SongInfo[]>
    get(id: string): Promise<Song>
    /** Crea (id '') o actualiza una canción. Devuelve la canción guardada. */
    save(song: Song): Promise<Song>
    remove(id: string): Promise<void>
    importFiles(): Promise<ImportResult<SongInfo>>
    exportFile(id: string): Promise<boolean>
    searchWeb(query: string): Promise<WebSongResult[]>
  }
  media: {
    list(): Promise<MediaInfo[]>
    importFiles(category?: MediaCategory | boolean): Promise<ImportResult<MediaInfo>>
    remove(id: string): Promise<void>
    setThumb(id: string, dataUrl: string): Promise<void>
    setCategory(id: string, category: MediaCategory): Promise<void>
    setBackground(id: string, isBackground: boolean): Promise<void>
    setFit(id: string, fit: MediaFit): Promise<void>
    saveGenerated(
      name: string,
      ext: 'png' | 'webm',
      bytes: Uint8Array,
      category: MediaCategory,
      thumbDataUrl?: string
    ): Promise<MediaInfo>
  }
  presentations: {
    list(): Promise<Presentation[]>
    /** Abre diálogo para elegir .pptx, .ppt, .key, .pdf o imágenes. Si requiere renderizar PDF en el renderer, devuelve kind:'pdf'. */
    pickAndConvert(): Promise<PresentationImportJob | null>
    /** Guarda diapositivas PNG renderizadas (desde PDF/Keynote) como una presentación lista. */
    saveRendered(title: string, sourceType: PresentationSourceType, pngDataUrls: string[]): Promise<Presentation>
    remove(id: string): Promise<void>
  }
  playlists: {
    load(): Promise<Playlist[]>
    save(list: Playlist[]): Promise<void>
    exportFile(playlist: Playlist, extra?: { timers?: TimerState[]; theme?: Theme }): Promise<boolean>
    importFile(): Promise<{ playlist: Playlist; timers?: TimerState[]; theme?: Theme; restoredSongs: number } | null>
  }
  shell: {
    openExternal(url: string): Promise<void>
    openDataFolder(): Promise<void>
    getGpuSafeMode(): Promise<boolean>
    setGpuSafeMode(enabled: boolean): Promise<void>
  }
  displays: {
    list(): Promise<DisplayInfo[]>
  }
  output: {
    /** displayId = -1 abre una ventana normal (para pruebas con un solo monitor). */
    open(role: OutputRole, displayId: number): Promise<void>
    close(role: OutputRole): Promise<void>
    send(state: OutputState): Promise<void>
    getState(): Promise<OutputState>
    getStatus(): Promise<OutputStatus>
    command(cmd: MediaCommand): Promise<void>
    reportProgress(p: MediaProgress): Promise<void>
    onState(cb: (s: OutputState) => void): () => void
    onStatus(cb: (s: OutputStatus) => void): () => void
    onCommand(cb: (c: MediaCommand) => void): () => void
    onProgress(cb: (p: MediaProgress) => void): () => void
  }
}
