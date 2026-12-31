import { mediaUrl } from './theme'

/**
 * Pool singleton de decodificadores ocultos para las vistas previas (EN VIVO y PREVIA).
 * - Deduplica por mediaId: si EN VIVO y PREVIA muestran el mismo video, comparten 1 solo decodificador.
 * - Mantiene un límite estricto (máx. 2 videos activos) para proteger la GPU/VRAM en Windows y macOS.
 * - Libera agresivamente el elemento <video> (pause + removeAttribute + load) cuando ya no se usa.
 */

interface PoolEntry {
  mediaId: string
  video: HTMLVideoElement
  refs: number
  lastUsed: number
  cleanupTimer: number | null
}

const MAX_ACTIVE_PREVIEWS = 2
const RELEASE_GRACE_MS = 350

const pool = new Map<string, PoolEntry>()

function destroyEntry(entry: PoolEntry): void {
  if (entry.cleanupTimer !== null) {
    window.clearTimeout(entry.cleanupTimer)
    entry.cleanupTimer = null
  }
  pool.delete(entry.mediaId)
  try {
    entry.video.pause()
    entry.video.removeAttribute('src')
    entry.video.load()
  } catch {
    /* ignorar */
  }
}

function evictIfNeeded(keepId: string): void {
  if (pool.size < MAX_ACTIVE_PREVIEWS) return
  // Primero elimina entradas sin referencias activas
  for (const entry of pool.values()) {
    if (entry.mediaId !== keepId && entry.refs <= 0) {
      destroyEntry(entry)
      if (pool.size < MAX_ACTIVE_PREVIEWS) return
    }
  }
  // Si aún excede el máximo, desaloja la menos usada recientemente
  let oldest: PoolEntry | null = null
  for (const entry of pool.values()) {
    if (entry.mediaId === keepId) continue
    if (!oldest || entry.lastUsed < oldest.lastUsed) oldest = entry
  }
  if (oldest) destroyEntry(oldest)
}

export function acquirePreviewVideo(mediaId: string, loop: boolean): HTMLVideoElement {
  const existing = pool.get(mediaId)
  if (existing) {
    if (existing.cleanupTimer !== null) {
      window.clearTimeout(existing.cleanupTimer)
      existing.cleanupTimer = null
    }
    existing.refs += 1
    existing.lastUsed = Date.now()
    existing.video.loop = loop
    if (existing.video.paused && !document.hidden) {
      void existing.video.play().catch(() => undefined)
    }
    return existing.video
  }

  evictIfNeeded(mediaId)

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.loop = loop
  video.preload = 'auto'
  video.src = mediaUrl(mediaId)
  void video.play().catch(() => undefined)

  const entry: PoolEntry = {
    mediaId,
    video,
    refs: 1,
    lastUsed: Date.now(),
    cleanupTimer: null
  }
  pool.set(mediaId, entry)
  return video
}

export function releasePreviewVideo(mediaId: string): void {
  const entry = pool.get(mediaId)
  if (!entry) return
  entry.refs = Math.max(0, entry.refs - 1)
  if (entry.refs === 0 && entry.cleanupTimer === null) {
    entry.cleanupTimer = window.setTimeout(() => {
      const cur = pool.get(mediaId)
      if (cur && cur.refs <= 0) destroyEntry(cur)
    }, RELEASE_GRACE_MS)
  }
}

export function syncPreviewVideoPause(mediaId: string, paused: boolean): void {
  const entry = pool.get(mediaId)
  if (!entry) return
  if (paused) {
    if (!entry.video.paused) entry.video.pause()
  } else if (entry.video.paused && !document.hidden) {
    void entry.video.play().catch(() => undefined)
  }
}

export function syncPreviewVideoTime(mediaId: string, targetSec: number): void {
  const entry = pool.get(mediaId)
  if (!entry || !Number.isFinite(targetSec)) return
  const v = entry.video
  if (v.readyState >= 1 && Math.abs(v.currentTime - targetSec) > 1.2) {
    try {
      v.currentTime = Math.max(0, targetSec)
    } catch {
      /* ignorar */
    }
  }
}
