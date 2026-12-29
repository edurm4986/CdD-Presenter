import type { Bible } from '@shared/types'

const cache = new Map<string, Promise<Bible>>()

/** Carga una Biblia (una sola vez) desde el proceso principal. */
export function loadBible(id: string): Promise<Bible> {
  let p = cache.get(id)
  if (!p) {
    p = window.api.bibles.get(id)
    cache.set(id, p)
    p.catch(() => cache.delete(id))
  }
  return p
}

export function invalidateBible(id: string): void {
  cache.delete(id)
}
