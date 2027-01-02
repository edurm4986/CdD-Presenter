import { useEffect, useState } from 'react'
import { formatClock, formatDuration, formatTimer, parseDuration } from '@shared/timers'
import type {
  DisplayInfo,
  FontInfo,
  MediaCommand,
  MediaInfo,
  MediaProgress,
  OutputRole,
  OutputState,
  OutputStatus,
  Theme,
  TimerMode,
  TimerState
} from '@shared/types'
import {
  IconAudio,
  IconBlack,
  IconClear,
  IconLayers,
  IconLogo,
  IconLoop,
  IconMedia,
  IconMessage,
  IconMute,
  IconPause,
  IconPlay,
  IconPlus,
  IconSlide,
  IconTheme,
  IconTimer,
  IconTrash,
  IconVolume
} from './Icons'
import { Slide } from './Slide'
import { ThemePanel } from './ThemePanel'

export type RightTool = 'audio' | 'timers' | 'messages' | 'theme'

interface Props {
  live: OutputState
  preview: OutputState | null
  onSendPreviewLive: () => void
  status: OutputStatus
  displays: DisplayInfo[]
  audienceDisplay: number
  stageDisplay: number
  onAudienceDisplay: (id: number) => void
  onStageDisplay: (id: number) => void
  onToggleOutput: (role: OutputRole) => Promise<void>
  progress: MediaProgress | null
  onCommand: (cmd: MediaCommand) => void
  onUpdateBg: (patch: Partial<NonNullable<OutputState['background']>>) => void
  onClearAll: () => void
  onClearSlide: () => void
  onClearBg: () => void
  onClearAudio: () => void
  onClearMessage: () => void
  onClearTimerOverlay: () => void
  onToggleLogo: () => void
  onToggleBlack: () => void
  tool: RightTool
  onTool: (t: RightTool) => void
  media: MediaInfo[]
  onImportMedia: () => Promise<void>
  onPreviewAudio: (m: MediaInfo) => void
  onPlayAudio: (m: MediaInfo) => void
  onRemoveMedia: (id: string) => Promise<void>
  timers: TimerState[]
  onTimers: (next: TimerState[]) => void
  timerOverlay: string | null
  onTimerOverlay: (id: string | null) => void
  message: string | null
  stageMessage: string | null
  onMessage: (msg: string | null) => void
  onStageMessage: (msg: string | null) => void
  theme: Theme
  fonts: FontInfo[]
  transition: 'cut' | 'fade'
  onTransition: (t: 'cut' | 'fade') => void
  transitionDuration: number
  onTransitionDuration: (ms: number) => void
  previewMotion: boolean
  onTheme: (t: Theme) => void
  notify: (msg: string, kind?: 'error' | 'ok') => void
}

const WINDOW_OUTPUT = -1

function fmtSec(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  return formatDuration(Math.floor(s) * 1000)
}

export function RightPanel(p: Props): JSX.Element {
  const [now, setNow] = useState(Date.now())
  const [msgTarget, setMsgTarget] = useState<'stage' | 'audience'>('stage')
  const [msgInput, setMsgInput] = useState('')
  const [newTimerName, setNewTimerName] = useState('')
  const [newTimerMode, setNewTimerMode] = useState<TimerMode>('countdown')
  const [newTimerVal, setNewTimerVal] = useState('5:00')
  const [audioSearch, setAudioSearch] = useState('')
  const [audioMenu, setAudioMenu] = useState<{ item: MediaInfo; x: number; y: number } | null>(null)

  useEffect(() => {
    if (!audioMenu) return
    const close = (): void => setAudioMenu(null)
    window.addEventListener('click', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', close)
    }
  }, [audioMenu])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])

  const bg = p.live.background
  const hasVideo = bg?.kind === 'video'
  const activeProg =
    p.progress &&
    ((hasVideo && p.progress.layer === 'background') || (!hasVideo && p.live.audio && p.progress.layer === 'audio'))
      ? p.progress
      : null
  const layer = hasVideo ? 'background' : 'audio'

  const toggleTimer = (id: string): void => {
    const tNow = Date.now()
    p.onTimers(
      p.timers.map((t) => {
        if (t.id !== id) return t
        if (t.running) return { ...t, running: false, accumulated: t.accumulated + Math.max(0, tNow - t.startedAt) }
        return { ...t, running: true, startedAt: tNow }
      })
    )
  }

  const resetTimer = (id: string): void => {
    p.onTimers(p.timers.map((t) => (t.id === id ? { ...t, running: false, accumulated: 0, startedAt: 0 } : t)))
  }

  const addTimer = (): void => {
    const name = newTimerName.trim() || 'Temporizador'
    let seconds = 300
    let target = '10:00'
    if (newTimerMode === 'countdown') {
      const parsed = parseDuration(newTimerVal)
      if (parsed === null || parsed <= 0) {
        p.notify('Duración no válida. Usa formato minutos:segundos (ej. 5:00).', 'error')
        return
      }
      seconds = parsed
    } else if (newTimerMode === 'to') {
      if (!/^\d{1,2}:\d{2}$/.test(newTimerVal.trim())) {
        p.notify('Hora no válida. Usa formato 24h HH:MM (ej. 10:30).', 'error')
        return
      }
      target = newTimerVal.trim()
    }
    const created: TimerState = {
      id: `t-${Date.now()}`,
      name,
      mode: newTimerMode,
      seconds,
      target,
      running: false,
      startedAt: 0,
      accumulated: 0
    }
    p.onTimers([...p.timers, created])
    setNewTimerName('')
  }

  const removeTimer = (id: string): void => {
    if (p.timerOverlay === id) p.onTimerOverlay(null)
    p.onTimers(p.timers.filter((t) => t.id !== id))
  }

  const audioList = p.media.filter(
    (m) => m.kind === 'audio' && (!audioSearch.trim() || m.name.toLowerCase().includes(audioSearch.trim().toLowerCase()))
  )

  const activeStageTimer = p.timers.find((t) => t.running) ?? p.timers[0]

  return (
    <aside className="right-panel">
      {/* 1) MONITOR EN VIVO (PÚBLICO) + BARRA VERTICAL DE LIMPIAR CAPAS */}
      <div className="monitor-label-bar">
        <span>EN VIVO · PÚBLICO</span>
        <span className={p.status.audience.open ? 'live-pill on' : 'live-pill'}>
          {p.status.audience.open ? 'AL AIRE' : 'CERRADA'}
        </span>
      </div>
      <div className="monitor-wrap">
        <div className={`monitor-screen ${p.status.audience.open ? 'live' : ''}`}>
          <Slide
            state={p.live}
            previewMotion={p.previewMotion}
            previewPaused={hasVideo && activeProg ? activeProg.paused : undefined}
            previewSyncTime={hasVideo && activeProg ? activeProg.time : undefined}
          />
          {p.live.black && <span className="monitor-tag black">NEGRO</span>}
          {!p.live.black && p.live.logo && <span className="monitor-tag logo">LOGO</span>}
        </div>
        <div className="clear-strip">
          <button
            className="clear-btn all"
            title="Limpiar todo (diapositiva, fondo, audio, mensajes)"
            onClick={p.onClearAll}
          >
            <IconClear size={15} />
          </button>
          <button
            className={`clear-btn ${p.live.slide ? 'lit' : ''}`}
            title="Limpiar diapositiva (Esc / F1)"
            onClick={p.onClearSlide}
          >
            <IconSlide size={15} />
          </button>
          <button
            className={`clear-btn ${p.live.background ? 'lit' : ''}`}
            title="Limpiar fondo multimedia"
            onClick={p.onClearBg}
          >
            <IconMedia size={15} />
          </button>
          <button
            className={`clear-btn ${p.live.audio ? 'lit' : ''}`}
            title="Detener audio"
            onClick={p.onClearAudio}
          >
            <IconAudio size={15} />
          </button>
          <button
            className={`clear-btn ${p.live.message || p.live.stageMessage ? 'lit' : ''}`}
            title="Quitar mensajes"
            onClick={p.onClearMessage}
          >
            <IconMessage size={15} />
          </button>
          <button
            className={`clear-btn ${p.live.timerOverlay ? 'lit' : ''}`}
            title="Ocultar temporizador en público"
            onClick={p.onClearTimerOverlay}
          >
            <IconTimer size={15} />
          </button>
          <button
            className={`clear-btn ${p.live.logo ? 'lit' : ''}`}
            title="Mostrar / ocultar Logo de la iglesia (F3)"
            onClick={p.onToggleLogo}
          >
            <IconLogo size={15} />
          </button>
          <button
            className={`clear-btn ${p.live.black ? 'danger-lit' : ''}`}
            title="Pantalla en negro (F2)"
            onClick={p.onToggleBlack}
          >
            <IconBlack size={15} />
          </button>
        </div>
      </div>

      {/* 2) PREVIA (ANTES DE ENVIAR EN VIVO) Y 3) PASTOR / MÚSICOS (ESCENARIO) */}
      <div className="dual-monitors">
        <div className="mini-monitor-col">
          <div className="mini-mon-head">
            <span>PREVIA</span>
            <button
              className="btn primary tiny"
              disabled={!p.preview}
              onClick={p.onSendPreviewLive}
              title="Enviar lo que está en Previa a la pantalla del Público"
            >
              Enviar ▶
            </button>
          </div>
          <div className="mini-mon-screen preview-mon" onClick={() => p.preview && p.onSendPreviewLive()}>
            {p.preview ? (
              p.preview.audio && p.preview.audio.mediaId !== p.live.audio?.mediaId ? (
                <div className="mini-mon-empty" style={{ flexDirection: 'column', gap: 4, color: '#93c5fd' }}>
                  <strong>♪ Audio en previa</strong>
                  <span className="truncate" style={{ maxWidth: '90%' }}>
                    {p.preview.audio.name}
                  </span>
                </div>
              ) : (
                <Slide state={p.preview} previewMotion={p.previewMotion} />
              )
            ) : (
              <div className="mini-mon-empty">1 clic en una diapositiva o medio para previsualizar</div>
            )}
          </div>
        </div>

        <div className="mini-monitor-col">
          <div className="mini-mon-head">
            <span>PASTOR / MÚSICOS</span>
            <span className={p.status.stage.open ? 'live-pill on' : 'live-pill'}>
              {p.status.stage.open ? 'ON' : 'OFF'}
            </span>
          </div>
          <div className="mini-mon-screen stage-mon">
            <div className="stage-mon-top">
              <span>{formatClock(now)}</span>
              {activeStageTimer && <span className="amber">{formatTimer(activeStageTimer, now)}</span>}
            </div>
            <div
              className="stage-mon-cur truncate"
              style={
                (p.live.stage.uppercase ?? Boolean(p.live.slide?.theme.uppercase))
                  ? { textTransform: 'uppercase' }
                  : undefined
              }
            >
              {p.live.stage.current || '—'}
            </div>
            <div
              className="stage-mon-next truncate"
              style={
                (p.live.stage.uppercase ?? Boolean(p.live.slide?.theme.uppercase))
                  ? { textTransform: 'uppercase' }
                  : undefined
              }
            >
              {p.live.stage.next ? `Sig: ${p.live.stage.next}` : 'Sig: —'}
            </div>
            {p.live.stageMessage && <div className="stage-mon-msg truncate">✉ {p.live.stageMessage}</div>}
          </div>
        </div>
      </div>

      {/* Selectores de pantalla */}
      <div className="screen-bar">
        <label className="screen-pick">
          <span>Público</span>
          <select
            value={p.audienceDisplay}
            disabled={p.status.audience.open}
            onChange={(e) => p.onAudienceDisplay(Number(e.target.value))}
          >
            {p.displays.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label} ({d.width}×{d.height}){d.isPrimary ? ' · principal' : ''}
              </option>
            ))}
            <option value={WINDOW_OUTPUT}>Ventana de prueba</option>
          </select>
        </label>
        <label className="screen-pick">
          <span>Pastor / Músicos</span>
          <select
            value={p.stageDisplay}
            disabled={p.status.stage.open}
            onChange={(e) => p.onStageDisplay(Number(e.target.value))}
          >
            {p.displays.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label} ({d.width}×{d.height}){d.isPrimary ? ' · principal' : ''}
              </option>
            ))}
            <option value={WINDOW_OUTPUT}>Ventana de prueba</option>
          </select>
        </label>
      </div>

      {/* Controles de transporte de video / audio + ajuste de escala en vivo */}
      <div className="transport">
        <div className="transport-head">
          <span className="truncate">
            {bg
              ? `${bg.kind === 'video' ? 'Video' : 'Imagen'}: ${bg.name}`
              : p.live.audio
                ? `Audio: ${p.live.audio.name}`
                : 'Sin reproducción activa'}
          </span>
          {activeProg && (
            <span className="muted mono">
              {fmtSec(activeProg.time)} / {fmtSec(activeProg.duration)}
            </span>
          )}
        </div>
        {bg && (
          <div className="row between" style={{ marginBottom: 2 }}>
            <span className="muted" style={{ fontSize: 10.5 }}>
              Escala en vivo:
            </span>
            <div className="segmented">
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
                  style={{ padding: '2px 6px', fontSize: 10.5 }}
                  className={(bg.fit ?? 'scale-down') === fitVal ? 'active' : ''}
                  onClick={() => p.onUpdateBg({ fit: fitVal })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        <input
          type="range"
          min={0}
          max={activeProg?.duration || 100}
          step={0.5}
          disabled={!activeProg || activeProg.duration <= 0}
          value={activeProg?.time || 0}
          onChange={(e) => p.onCommand({ layer, action: 'seek', time: +e.target.value })}
        />
        <div className="transport-btns">
          <button
            className="icon-btn"
            disabled={!hasVideo && !p.live.audio}
            title="Retroceder 15s"
            onClick={() => p.onCommand({ layer, action: 'seek', time: Math.max(0, (activeProg?.time ?? 0) - 15) })}
          >
            -15
          </button>
          <button
            className="icon-btn"
            disabled={!hasVideo && !p.live.audio}
            title={activeProg?.paused ? 'Reproducir' : 'Pausar'}
            onClick={() => p.onCommand({ layer, action: activeProg?.paused ? 'play' : 'pause' })}
          >
            {activeProg?.paused ? <IconPlay /> : <IconPause />}
          </button>
          <button
            className="icon-btn"
            disabled={!hasVideo && !p.live.audio}
            title="Adelantar 15s"
            onClick={() => p.onCommand({ layer, action: 'seek', time: (activeProg?.time ?? 0) + 15 })}
          >
            +15
          </button>
          {hasVideo && (
            <>
              <button
                className={`icon-btn ${bg.loop ? 'active' : ''}`}
                title="Repetir en bucle"
                onClick={() => p.onUpdateBg({ loop: !bg.loop })}
              >
                <IconLoop />
              </button>
              <button
                className={`icon-btn ${bg.muted ? 'active' : ''}`}
                title={bg.muted ? 'Activar sonido' : 'Silenciar video'}
                onClick={() => p.onUpdateBg({ muted: !bg.muted })}
              >
                {bg.muted ? <IconMute /> : <IconVolume />}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Pestañas de herramientas inferiores */}
      <div className="tool-tabs">
        {(
          [
            ['audio', 'Audio', <IconAudio key="a" />],
            ['timers', 'Reloj', <IconTimer key="t" />],
            ['messages', 'Mensajes (Pastor / Público)', <IconMessage key="m" />],
            ['theme', 'Tema', <IconTheme key="th" />]
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            className={`tool-tab ${p.tool === id ? 'active' : ''}`}
            title={label}
            onClick={() => p.onTool(id)}
          >
            {icon}
          </button>
        ))}
      </div>

      <div className="tool-body">
        {p.tool === 'audio' && (
          <div className="tool-pane">
            <div className="row between">
              <span className="section-label">AUDIO DE FONDO</span>
              <button className="icon-btn" onClick={() => void p.onImportMedia()} title="Importar audio">
                <IconPlus />
              </button>
            </div>
            <input
              className="mini-search"
              value={audioSearch}
              placeholder="Filtrar audio…"
              onChange={(e) => setAudioSearch(e.target.value)}
            />
            {audioList.length === 0 ? (
              <div className="empty-mini">
                <p className="muted">Sin pistas de audio.</p>
                <button className="btn small" onClick={() => void p.onImportMedia()}>
                  Importar audio…
                </button>
              </div>
            ) : (
              <div className="mini-list">
                {audioList.map((m) => (
                  <div
                    key={m.id}
                    className={`mini-row ${p.live.audio?.mediaId === m.id ? 'active' : ''}`}
                    onClick={() => p.onPreviewAudio(m)}
                    onDoubleClick={() => p.onPlayAudio(m)}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setAudioMenu({
                        item: m,
                        x: Math.max(8, Math.min(e.clientX, window.innerWidth - 220)),
                        y: Math.max(8, Math.min(e.clientY, window.innerHeight - 170))
                      })
                    }}
                    title="1 clic: Previa · Doble clic: Reproducir en vivo · Clic derecho o ⋯: menú"
                  >
                    <IconAudio size={14} />
                    <span className="truncate grow">{m.name}</span>
                    <button
                      className="icon-btn tiny"
                      title="Opciones (Previa, Reproducir, Eliminar)"
                      onClick={(e) => {
                        e.stopPropagation()
                        const r = e.currentTarget.getBoundingClientRect()
                        setAudioMenu({
                          item: m,
                          x: Math.max(8, Math.min(r.left - 160, window.innerWidth - 220)),
                          y: Math.max(8, Math.min(r.bottom + 4, window.innerHeight - 170))
                        })
                      }}
                    >
                      ⋯
                    </button>
                  </div>
                ))}
              </div>
            )}
            {audioMenu && (
              <div
                className="context-menu"
                style={{ left: audioMenu.x, top: audioMenu.y }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="context-title truncate">{audioMenu.item.name}</div>
                <button
                  onClick={() => {
                    p.onPreviewAudio(audioMenu.item)
                    setAudioMenu(null)
                  }}
                >
                  Ver en Previa
                </button>
                <button
                  onClick={() => {
                    p.onPlayAudio(audioMenu.item)
                    setAudioMenu(null)
                  }}
                >
                  Reproducir en vivo
                </button>
                <div className="context-sep" />
                <button
                  className="danger-item"
                  onClick={() => {
                    const id = audioMenu.item.id
                    setAudioMenu(null)
                    void p.onRemoveMedia(id)
                  }}
                >
                  Eliminar de Medios…
                </button>
              </div>
            )}
          </div>
        )}

        {p.tool === 'timers' && (
          <div className="tool-pane">
            <span className="section-label">TEMPORIZADORES Y CUENTA REGRESIVA</span>
            <div className="timer-list">
              {p.timers.map((t) => (
                <div key={t.id} className="timer-card">
                  <div className="row between">
                    <strong className="truncate">{t.name}</strong>
                    <span className="timer-readout mono">{formatTimer(t, now)}</span>
                  </div>
                  <div className="row gap">
                    <button className="btn small" onClick={() => toggleTimer(t.id)}>
                      {t.running ? 'Pausar' : 'Iniciar'}
                    </button>
                    <button className="btn small" onClick={() => resetTimer(t.id)}>
                      Reiniciar
                    </button>
                    <button
                      className={`btn small ${p.timerOverlay === t.id ? 'primary' : ''}`}
                      onClick={() => p.onTimerOverlay(p.timerOverlay === t.id ? null : t.id)}
                      title="Mostrar u ocultar en la pantalla del público"
                    >
                      <IconLayers size={12} /> Público
                    </button>
                    <button className="icon-btn danger" onClick={() => removeTimer(t.id)} title="Eliminar">
                      <IconTrash size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="timer-new">
              <input
                value={newTimerName}
                placeholder="Nombre (ej. Pre-servicio)"
                onChange={(e) => setNewTimerName(e.target.value)}
              />
              <div className="row">
                <select value={newTimerMode} onChange={(e) => setNewTimerMode(e.target.value as TimerMode)}>
                  <option value="countdown">Cuenta regresiva</option>
                  <option value="to">Hasta hora</option>
                  <option value="elapsed">Cronómetro</option>
                </select>
                {newTimerMode !== 'elapsed' && (
                  <input
                    style={{ width: 82 }}
                    value={newTimerVal}
                    placeholder={newTimerMode === 'to' ? '10:30' : '5:00'}
                    onChange={(e) => setNewTimerVal(e.target.value)}
                  />
                )}
                <button className="btn primary small" onClick={addTimer}>
                  +
                </button>
              </div>
            </div>
          </div>
        )}

        {p.tool === 'messages' && (
          <div className="tool-pane">
            <span className="section-label">MENSAJES EN PANTALLA</span>
            <div className="segmented" style={{ width: '100%' }}>
              <button
                style={{ flex: 1 }}
                className={msgTarget === 'stage' ? 'active' : ''}
                onClick={() => setMsgTarget('stage')}
              >
                Solo Pastor / Músicos
              </button>
              <button
                style={{ flex: 1 }}
                className={msgTarget === 'audience' ? 'active' : ''}
                onClick={() => setMsgTarget('audience')}
              >
                Al Público
              </button>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 11.5 }}>
              {msgTarget === 'stage'
                ? 'Mensaje privado: aparece SOLO en la pantalla del Pastor / Escenario (el público NO lo ve).'
                : 'Aviso en la parte inferior de la pantalla del público.'}
            </p>
            <textarea
              rows={3}
              value={msgInput}
              placeholder={
                msgTarget === 'stage'
                  ? 'Ej. Quedan 5 minutos · Llamar a adoración'
                  : 'Ej. Favor de mover el vehículo placas ABC-123'
              }
              onChange={(e) => setMsgInput(e.target.value)}
            />
            <div className="row gap">
              <button
                className="btn primary grow"
                disabled={!msgInput.trim()}
                onClick={() => {
                  if (msgTarget === 'stage') p.onStageMessage(msgInput.trim())
                  else p.onMessage(msgInput.trim())
                }}
              >
                {msgTarget === 'stage' ? 'Enviar al Pastor' : 'Mostrar al Público'}
              </button>
              <button
                className="btn danger"
                disabled={msgTarget === 'stage' ? !p.stageMessage : !p.message}
                onClick={() => (msgTarget === 'stage' ? p.onStageMessage(null) : p.onMessage(null))}
              >
                Quitar
              </button>
            </div>
            {p.stageMessage && (
              <div className="active-msg private">
                <small>Mensaje importante (activo):</small>
                <div>{p.stageMessage}</div>
              </div>
            )}
            {p.message && (
              <div className="active-msg">
                <small>Activo en Público:</small>
                <div>{p.message}</div>
              </div>
            )}
          </div>
        )}

        {p.tool === 'theme' && (
          <div className="tool-pane">
            <ThemePanel
              theme={p.theme}
              fonts={p.fonts}
              transition={p.transition}
              onTransition={p.onTransition}
              transitionDuration={p.transitionDuration}
              onTransitionDuration={p.onTransitionDuration}
              onChange={p.onTheme}
              notify={p.notify}
            />
          </div>
        )}
      </div>
    </aside>
  )
}
