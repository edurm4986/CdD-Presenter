import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_OUTPUT, type MediaCommand, type OutputState } from '@shared/types'
import { useFonts } from './fonts'
import { Slide } from './Slide'
import { mediaUrl } from './theme'

/** Ventana de proyección al público (segundo monitor o ventana de prueba). */
export function OutputView(): JSX.Element {
  const [state, setState] = useState<OutputState>(EMPTY_OUTPUT)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const lastVideoReport = useRef<{ ts: number; paused: boolean; ended: boolean }>({
    ts: 0,
    paused: false,
    ended: false
  })
  const lastAudioReport = useRef<{ ts: number; paused: boolean; ended: boolean }>({
    ts: 0,
    paused: false,
    ended: false
  })
  useFonts()

  useEffect(() => {
    let alive = true
    window.api.output
      .getState()
      .then((s) => alive && setState(s))
      .catch((err) => console.error(err))
    const offState = window.api.output.onState(setState)
    const offCmd = window.api.output.onCommand((cmd: MediaCommand) => {
      const el = cmd.layer === 'audio' ? audioRef.current : videoRef.current
      if (!el) return
      if (cmd.action === 'play') void el.play().catch(() => undefined)
      else if (cmd.action === 'pause') el.pause()
      else if (cmd.action === 'restart') {
        el.currentTime = 0
        void el.play().catch(() => undefined)
      } else if (cmd.action === 'seek' && typeof cmd.time === 'number') {
        el.currentTime = Math.max(0, cmd.time)
      }
    })
    return () => {
      alive = false
      offState()
      offCmd()
    }
  }, [])

  useEffect(() => {
    const el = audioRef.current
    if (!el || !state.audio) return
    el.volume = Math.max(0, Math.min(1, state.audio.volume))
    el.loop = state.audio.loop
  }, [state.audio])

  useEffect(() => {
    const el = audioRef.current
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
  }, [state.audio?.mediaId])

  // Limita reportes IPC a máx. 1 cada 400 ms (o inmediato si cambia pausa/fin)
  const reportVideo = useCallback((time: number, duration: number, paused: boolean, ended: boolean) => {
    const now = Date.now()
    const prev = lastVideoReport.current
    if (paused === prev.paused && ended === prev.ended && now - prev.ts < 400) return
    lastVideoReport.current = { ts: now, paused, ended }
    void window.api.output.reportProgress({ layer: 'background', time, duration, paused, ended })
  }, [])

  return (
    <div className="output-root">
      <Slide state={state} live videoRef={videoRef} onVideoTime={reportVideo} />
      {state.audio && (
        <audio
          key={state.audio.mediaId}
          ref={audioRef}
          src={mediaUrl(state.audio.mediaId)}
          autoPlay
          loop={state.audio.loop}
          onTimeUpdate={(e) => {
            const a = e.currentTarget
            const now = Date.now()
            const prev = lastAudioReport.current
            if (a.paused === prev.paused && a.ended === prev.ended && now - prev.ts < 400) return
            lastAudioReport.current = { ts: now, paused: a.paused, ended: a.ended }
            void window.api.output.reportProgress({
              layer: 'audio',
              time: a.currentTime,
              duration: Number.isFinite(a.duration) ? a.duration : 0,
              paused: a.paused,
              ended: a.ended
            })
          }}
        />
      )}
    </div>
  )
}
