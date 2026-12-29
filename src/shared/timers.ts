import type { TimerState } from './types'

/** Milisegundos transcurridos de un temporizador. */
export function elapsedMs(t: TimerState, now: number): number {
  return t.accumulated + (t.running ? Math.max(0, now - t.startedAt) : 0)
}

/** Fecha objetivo de hoy para "HH:MM" (null si el formato no es válido). */
export function targetTime(target: string, now: number): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(target.trim())
  if (!m) return null
  const h = parseInt(m[1], 10)
  const min = parseInt(m[2], 10)
  if (h > 23 || min > 59) return null
  const d = new Date(now)
  d.setHours(h, min, 0, 0)
  return d.getTime()
}

/**
 * Valor a mostrar en milisegundos: restante (cuenta regresiva / hasta hora) o transcurrido.
 * Puede ser negativo cuando la cuenta regresiva se pasa del tiempo.
 */
export function timerValue(t: TimerState, now: number): number {
  if (t.mode === 'elapsed') return elapsedMs(t, now)
  if (t.mode === 'to') {
    const target = targetTime(t.target, now)
    return target === null ? 0 : target - now
  }
  return t.seconds * 1000 - elapsedMs(t, now)
}

export function formatDuration(ms: number): string {
  const negative = ms < 0
  // Redondeo hacia arriba en cuentas regresivas para que 0:00 aparezca justo al terminar
  const total = negative ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000 - 0.001)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m)
  const body = `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`
  return negative && total > 0 ? `-${body}` : body
}

export function formatTimer(t: TimerState, now: number): string {
  const v = timerValue(t, now)
  return formatDuration(t.mode === 'elapsed' ? Math.floor(v / 1000) * 1000 : v)
}

export function formatClock(now: number): string {
  return new Date(now).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' })
}

/** Convierte "m:ss" o "h:mm:ss" o segundos a segundos (null si no es válido). */
export function parseDuration(text: string): number | null {
  const t = text.trim()
  if (/^\d+$/.test(t)) return parseInt(t, 10) * 60
  const parts = t.split(':')
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null
  const nums = parts.map((p) => parseInt(p, 10))
  if (nums.slice(1).some((n) => n > 59)) return null
  return nums.reduce((acc, n) => acc * 60 + n, 0)
}
