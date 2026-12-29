import { useEffect, useState } from 'react'
import { formatClock, formatTimer } from '@shared/timers'
import { EMPTY_OUTPUT, type OutputState } from '@shared/types'

/** Pantalla de escenario para músicos y predicador: reloj, temporizadores, actual y siguiente. */
export function StageView(): JSX.Element {
  const [state, setState] = useState<OutputState>(EMPTY_OUTPUT)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    let alive = true
    window.api.output
      .getState()
      .then((s) => alive && setState(s))
      .catch((err) => console.error(err))
    const off = window.api.output.onState(setState)
    const tick = window.setInterval(() => setNow(Date.now()), 250)
    return () => {
      alive = false
      off()
      window.clearInterval(tick)
    }
  }, [])

  const activeTimers = state.timers.filter((t) => t.running || t.mode === 'to' || t.accumulated > 0)
  const isUppercase = state.stage.uppercase ?? Boolean(state.slide?.theme.uppercase)
  const stageTextStyle = isUppercase ? { textTransform: 'uppercase' as const } : undefined

  return (
    <div className="stage-root">
      <header className="stage-top">
        <div className="stage-clock">
          <small>RELOJ</small>
          <span>{formatClock(now)}</span>
        </div>
        <div className="stage-timers">
          {(activeTimers.length > 0 ? activeTimers : state.timers.slice(0, 1)).map((t) => (
            <div key={t.id} className="stage-timer">
              <small>{t.name.toUpperCase()}</small>
              <span>{formatTimer(t, now)}</span>
            </div>
          ))}
        </div>
      </header>

      <section className="stage-current">
        <div className="stage-label">{state.stage.label || 'EN PANTALLA'}</div>
        <div className="stage-text" style={state.black ? undefined : stageTextStyle}>
          {state.black ? '(Pantalla en negro)' : state.stage.current || '—'}
        </div>
      </section>

      <section className="stage-next">
        <div className="stage-label">SIGUIENTE {state.stage.nextLabel ? `· ${state.stage.nextLabel}` : ''}</div>
        <div className="stage-text" style={stageTextStyle}>
          {state.stage.next || '—'}
        </div>
      </section>

      {(state.stageMessage || state.message) && (
        <div className={`stage-alert ${state.stageMessage ? 'private' : ''}`}>
          <b>{state.stageMessage ? 'Mensaje importante:' : 'Aviso:'}</b> {state.stageMessage || state.message}
        </div>
      )}
    </div>
  )
}
