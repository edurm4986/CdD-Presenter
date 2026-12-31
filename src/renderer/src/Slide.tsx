import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { formatTimer } from '@shared/timers'
import type { BackgroundLayer, OutputState, SlideContent, Theme, TimerState } from '@shared/types'
import { LowResVideoCanvas } from './LowResVideoCanvas'
import { RichText } from './RichText'
import { cssFont, hexToRgba, mediaUrl, presSlideUrl, thumbUrl } from './theme'

function SlideText({ slide }: { slide: Exclude<SlideContent, { kind: 'image-slide' }> }): JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [tick, setTick] = useState(0)
  const theme = slide.theme

  useEffect(() => {
    const bump = (): void => setTick((t) => t + 1)
    document.fonts.addEventListener('loadingdone', bump)
    const ro = new ResizeObserver(bump)
    if (boxRef.current) ro.observe(boxRef.current)
    return () => {
      document.fonts.removeEventListener('loadingdone', bump)
      ro.disconnect()
    }
  }, [])

  useLayoutEffect(() => {
    const box = boxRef.current
    const content = contentRef.current
    if (!box || !content) return
    let scale = 1
    content.style.setProperty('--fit', '1')
    const available = box.clientHeight
    for (let i = 0; i < 40 && content.offsetHeight > available && scale > 0.15; i++) {
      scale *= 0.94
      content.style.setProperty('--fit', String(scale))
    }
  }, [slide, tick])

  const justify =
    theme.vAlign === 'top' ? 'flex-start' : theme.vAlign === 'bottom' ? 'flex-end' : 'center'

  const textStyle: CSSProperties = {
    fontFamily: cssFont(theme.fontFamily),
    fontSize: `calc(${theme.fontSize} * var(--fit, 1) * 1cqh)`,
    color: theme.color,
    fontWeight: theme.bold ? 700 : 400,
    fontStyle: theme.italic ? 'italic' : 'normal',
    textTransform: theme.uppercase ? 'uppercase' : 'none',
    lineHeight: theme.lineHeight || 1.24,
    textAlign: theme.align,
    textShadow: theme.shadow ? '0 0.25cqh 1cqh rgba(0,0,0,0.9)' : 'none',
    whiteSpace: 'pre-line'
  }

  const refStyle: CSSProperties = {
    ...textStyle,
    fontSize: `calc(${theme.refFontSize} * var(--fit, 1) * 1cqh)`,
    color: theme.refColor,
    fontWeight: 700,
    fontStyle: 'normal',
    textTransform: 'none'
  }

  const innerStyle: CSSProperties = theme.boxColor
    ? {
        backgroundColor: hexToRgba(theme.boxColor, theme.boxOpacity ?? 0.75),
        padding: '2.5cqh 4cqh',
        borderRadius: '1.2cqh'
      }
    : {}

  return (
    <div
      ref={boxRef}
      className="slide-box"
      style={{
        inset: `calc(${theme.padding} * 1cqh) calc(${theme.padding * 1.4} * 1cqh)`,
        justifyContent: justify
      }}
    >
      <div ref={contentRef} className="slide-content" style={innerStyle}>
        {slide.kind === 'lyrics' ? (
          <div className="slide-block" style={textStyle}>
            <RichText text={slide.text} />
          </div>
        ) : (
          slide.blocks.map((b, i) => (
            <div key={i} className="slide-block" style={{ marginBottom: i < slide.blocks.length - 1 ? '3cqh' : 0 }}>
              {theme.refPosition === 'top' && <div style={{ ...refStyle, marginBottom: '1.2cqh' }}>{b.reference}</div>}
              <div style={textStyle}>
                {b.verses.map((v, j) => (
                  <span key={v.n}>
                    {j > 0 ? ' ' : ''}
                    {theme.showNumbers && (
                      <sup style={{ fontSize: '0.55em', color: theme.refColor, marginRight: '0.15em' }}>{v.n}</sup>
                    )}
                    {v.text}
                  </span>
                ))}
              </div>
              {theme.refPosition === 'bottom' && <div style={{ ...refStyle, marginTop: '1.6cqh' }}>{b.reference}</div>}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function TimerBadge({ timer }: { timer: TimerState }): JSX.Element {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])
  return (
    <div className="timer-overlay">
      <span className="timer-overlay-val">{formatTimer(timer, now)}</span>
    </div>
  )
}

interface SlideProps {
  state: OutputState
  /** true en la ventana de salida real; false en vistas previas (video silenciado). */
  live?: boolean
  /** Habilita movimiento ligero 360p @ 15fps en vistas previas (!live) usando canvas 2D compartido. */
  previewMotion?: boolean
  /** Sincroniza pausa en la vista previa EN VIVO con el video real de Público. */
  previewPaused?: boolean
  /** Sincroniza tiempo (segundos) en la vista previa EN VIVO con el video real de Público. */
  previewSyncTime?: number
  videoRef?: React.MutableRefObject<HTMLVideoElement | null>
  onVideoTime?: (time: number, duration: number, paused: boolean, ended: boolean) => void
}

function slideContentKey(slide: SlideContent | null): string {
  if (!slide) return ''
  if (slide.kind === 'lyrics') return `L:${slide.text}`
  if (slide.kind === 'image-slide') return `I:${slide.presId}/${slide.file}`
  return `B:${slide.blocks.map((b) => `${b.reference}:${b.verses.map((v) => v.n).join(',')}`).join('|')}`
}

function renderSlideLayerContent(slide: SlideContent): JSX.Element {
  if (slide.kind === 'image-slide') {
    return (
      <img
        className="slide-pres-img"
        src={presSlideUrl(slide.presId, slide.file)}
        alt={slide.label}
        draggable={false}
      />
    )
  }
  return <SlideText slide={slide} />
}

/** Composición multicapa proporcional (fondo A/B, diapositiva A/B con fundido configurable, temporizador, mensaje, negro). */
export function Slide({
  state,
  live = false,
  previewMotion = false,
  previewPaused,
  previewSyncTime,
  videoRef,
  onVideoTime
}: SlideProps): JSX.Element {
  const internalRef = useRef<HTMLVideoElement | null>(null)
  const vRef = videoRef ?? internalRef
  const logoVideoRef = useRef<HTMLVideoElement | null>(null)
  const bg = state.background
  const theme: Theme | undefined = state.slide?.theme
  const activeTimer = state.timerOverlay ? state.timers.find((t) => t.id === state.timerOverlay) : undefined
  const isFade = state.transition === 'fade'
  const fadeMs = Math.max(150, Math.min(2500, Number(state.transitionDuration) || 600))

  /* Doble buffer A/B para diapositivas (permite fundido suave real entre estrofas, versículos y PPT) */
  const curSlideKey = slideContentKey(state.slide)
  const lastSlideRef = useRef<{ key: string; slide: SlideContent | null }>({
    key: curSlideKey,
    slide: state.slide
  })
  const [outSlide, setOutSlide] = useState<{ key: string; slide: SlideContent } | null>(null)
  const [slideEntered, setSlideEntered] = useState(true)

  useEffect(() => {
    const prev = lastSlideRef.current
    lastSlideRef.current = { key: curSlideKey, slide: state.slide }
    if (!isFade) {
      setOutSlide(null)
      setSlideEntered(true)
      return undefined
    }
    if (prev.key === curSlideKey) return undefined
    setOutSlide(prev.slide ? { key: prev.key, slide: prev.slide } : null)
    setSlideEntered(false)
    let raf2 = 0
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setSlideEntered(true))
    })
    const clearTimer = window.setTimeout(() => setOutSlide(null), fadeMs + 60)
    return () => {
      window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
      window.clearTimeout(clearTimer)
    }
  }, [curSlideKey, isFade, fadeMs])

  /* Doble buffer A/B solo para imágenes de fondo (evita abrir 2 decodificadores de video GPU a la vez) */
  const lastBgRef = useRef<BackgroundLayer | null>(bg)
  const [prevBg, setPrevBg] = useState<BackgroundLayer | null>(null)
  const [bgReady, setBgReady] = useState(true)

  useEffect(() => {
    const previous = lastBgRef.current
    lastBgRef.current = bg
    if (!isFade) {
      setPrevBg(null)
      setBgReady(true)
      return undefined
    }
    if (previous?.mediaId === bg?.mediaId) return undefined
    // Nunca mantener un <video> anterior montado mientras arranca otro (reduce presión DXVA/GPU)
    if (previous && bg && previous.kind === 'image' && bg.kind === 'image') {
      setPrevBg(previous)
      setBgReady(false)
      const fallback = window.setTimeout(() => setBgReady(true), fadeMs + 60)
      return () => window.clearTimeout(fallback)
    }
    setPrevBg(null)
    setBgReady(true)
    return undefined
  }, [bg?.mediaId, bg?.kind, isFade, fadeMs])

  useEffect(() => {
    if (!prevBg || !bgReady) return undefined
    const timer = window.setTimeout(() => setPrevBg(null), fadeMs + 60)
    return () => window.clearTimeout(timer)
  }, [prevBg, bgReady, fadeMs])

  useEffect(() => {
    const el = vRef.current
    if (!el || !bg || bg.kind !== 'video') return
    el.muted = !live || bg.muted
    el.volume = Math.max(0, Math.min(1, bg.volume))
    el.loop = bg.loop
  }, [bg, live, vRef])

  // Libera inmediatamente el decodificador de video GPU al cambiar o desmontar el video principal
  useEffect(() => {
    const el = vRef.current
    return () => {
      if (el) {
        try {
          el.pause()
          el.removeAttribute('src')
          el.load()
        } catch {
          /* ignorar */
        }
      }
    }
  }, [bg?.mediaId, live, vRef])

  // Libera el decodificador de video GPU del Logo al desmontarlo
  useEffect(() => {
    const el = logoVideoRef.current
    return () => {
      if (el) {
        try {
          el.pause()
          el.removeAttribute('src')
          el.load()
        } catch {
          /* ignorar */
        }
      }
    }
  }, [state.logo?.mediaId, live])

  const baseStyle: CSSProperties & Record<'--fade-ms', string> = {
    ...(!bg && theme
      ? {
          backgroundColor: theme.bgColor,
          backgroundImage: theme.bgImage ? `url("${theme.bgImage}")` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }
      : { backgroundColor: '#000' }),
    '--fade-ms': `${fadeMs}ms`
  }

  const fadeClass = isFade ? 'with-fade' : ''
  const bgFit = bg?.fit ?? 'scale-down'
  const prevFit = prevBg?.fit ?? 'scale-down'
  const incomingStyle: CSSProperties = prevBg
    ? { opacity: bgReady ? 1 : 0, transition: `opacity ${fadeMs}ms ease-in-out`, objectFit: bgFit }
    : { objectFit: bgFit }

  return (
    <div className="slide" style={baseStyle}>
      {/* Capa 1A: Fondo anterior durante el crossfade (solo imágenes) */}
      {prevBg && prevBg.kind === 'image' && (
        <img
          className="slide-bg-media"
          style={{ objectFit: prevFit }}
          src={mediaUrl(prevBg.mediaId)}
          alt=""
          draggable={false}
        />
      )}

      {/* Capa 1B: Fondo multimedia activo */}
      {bg && bg.kind === 'image' && (
        <img
          key={bg.mediaId}
          className="slide-bg-media"
          style={incomingStyle}
          src={mediaUrl(bg.mediaId)}
          alt=""
          draggable={false}
          onLoad={() => setBgReady(true)}
        />
      )}
      {bg && bg.kind === 'video' && live && (
        <video
          key={bg.mediaId}
          ref={vRef}
          className="slide-bg-media"
          style={incomingStyle}
          src={mediaUrl(bg.mediaId)}
          autoPlay
          playsInline
          loop={bg.loop}
          muted={bg.muted}
          onCanPlay={() => setBgReady(true)}
          onTimeUpdate={(e) => {
            if (!onVideoTime) return
            const v = e.currentTarget
            onVideoTime(v.currentTime, Number.isFinite(v.duration) ? v.duration : 0, v.paused, v.ended)
          }}
          onPlay={(e) => {
            if (!onVideoTime) return
            const v = e.currentTarget
            onVideoTime(v.currentTime, Number.isFinite(v.duration) ? v.duration : 0, false, false)
          }}
          onPause={(e) => {
            if (!onVideoTime) return
            const v = e.currentTarget
            onVideoTime(v.currentTime, Number.isFinite(v.duration) ? v.duration : 0, true, v.ended)
          }}
          onEnded={(e) => {
            if (!onVideoTime) return
            const v = e.currentTarget
            onVideoTime(v.currentTime, Number.isFinite(v.duration) ? v.duration : 0, true, true)
          }}
        />
      )}
      {/* En monitores de control (!live): movimiento ligero 360p @ 15fps en canvas 2D, o miniatura estática */}
      {bg && bg.kind === 'video' && !live && previewMotion && (
        <LowResVideoCanvas
          key={`lowres-${bg.mediaId}`}
          mediaId={bg.mediaId}
          loop={bg.loop}
          fit={bgFit}
          paused={previewPaused}
          syncTime={previewSyncTime}
        />
      )}
      {bg && bg.kind === 'video' && !live && !previewMotion && (
        <img
          key={`thumb-${bg.mediaId}`}
          className="slide-bg-media"
          style={{ objectFit: bgFit }}
          src={thumbUrl(bg.mediaId)}
          alt=""
          draggable={false}
          onError={(e) => {
            e.currentTarget.style.display = 'none'
          }}
        />
      )}

      {/* Capa 2A: Diapositiva saliente durante el fundido suave */}
      {isFade && outSlide && (
        <div
          key={`out-${outSlide.key}`}
          className="slide-layer with-fade"
          style={{ opacity: slideEntered ? 0 : 1, pointerEvents: 'none' }}
        >
          {renderSlideLayerContent(outSlide.slide)}
        </div>
      )}

      {/* Capa 2B: Diapositiva activa (letra, Biblia o diapositiva de presentación PowerPoint/Keynote/PDF) */}
      {state.slide && (
        <div
          key={isFade ? `in-${curSlideKey}` : 'cut-slide'}
          className={`slide-layer ${fadeClass}`}
          style={{ opacity: isFade ? (slideEntered ? 1 : 0) : 1 }}
        >
          {renderSlideLayerContent(state.slide)}
        </div>
      )}

      {/* Capa 3: Temporizador en pantalla */}
      {activeTimer && <TimerBadge timer={activeTimer} />}

      {/* Capa 4: Mensaje / Tercio inferior */}
      {state.message && (
        <div className="message-bar">
          <span>{state.message}</span>
        </div>
      )}

      {/* Capa 5: Logo de la iglesia (imagen o video en bucle) */}
      <div className={`logo-curtain ${fadeClass}`} style={{ opacity: state.logo ? 1 : 0 }}>
        {state.logo && state.logo.kind === 'image' && (
          <img className="slide-bg-media" src={mediaUrl(state.logo.mediaId)} alt="" draggable={false} />
        )}
        {state.logo && state.logo.kind === 'video' && live && (
          <video
            key={state.logo.mediaId}
            ref={logoVideoRef}
            className="slide-bg-media"
            src={mediaUrl(state.logo.mediaId)}
            autoPlay
            playsInline
            loop
            muted
          />
        )}
        {state.logo && state.logo.kind === 'video' && !live && previewMotion && (
          <LowResVideoCanvas
            key={`logo-lowres-${state.logo.mediaId}`}
            mediaId={state.logo.mediaId}
            loop
            fit="cover"
          />
        )}
        {state.logo && state.logo.kind === 'video' && !live && !previewMotion && (
          <img
            key={`logo-thumb-${state.logo.mediaId}`}
            className="slide-bg-media"
            src={thumbUrl(state.logo.mediaId)}
            alt=""
            draggable={false}
          />
        )}
      </div>

      {/* Capa 6: Cortina negra */}
      <div className={`black-curtain ${fadeClass}`} style={{ opacity: state.black ? 1 : 0 }} />
    </div>
  )
}
