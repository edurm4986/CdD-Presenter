import { useEffect, useState } from 'react'
import type { FontInfo } from '@shared/types'

const loaded = new Map<string, FontFace>()
let syncing: Promise<FontInfo[]> | null = null
let again = false

async function doSync(): Promise<FontInfo[]> {
  const list = await window.api.fonts.list()
  const ids = new Set(list.map((f) => f.id))
  for (const [id, face] of [...loaded]) {
    if (!ids.has(id)) {
      document.fonts.delete(face)
      loaded.delete(id)
    }
  }
  for (const f of list) {
    if (loaded.has(f.id)) continue
    try {
      const data = await window.api.fonts.read(f.id)
      const face = new FontFace(f.family, new Uint8Array(data).buffer)
      await face.load()
      document.fonts.add(face)
      loaded.set(f.id, face)
    } catch (err) {
      console.warn(`No se pudo cargar la tipografía ${f.id}`, err)
    }
  }
  return list
}

/** Sincroniza las tipografías instaladas con document.fonts (evita ejecuciones simultáneas). */
export function syncFonts(): Promise<FontInfo[]> {
  if (syncing) {
    again = true
    return syncing
  }
  syncing = (async () => {
    let list: FontInfo[] = []
    do {
      again = false
      list = await doSync()
    } while (again)
    return list
  })().finally(() => {
    syncing = null
  })
  return syncing
}

export function isFontLoaded(id: string): boolean {
  return loaded.has(id)
}

/** Lista de tipografías propias, cargadas y actualizadas automáticamente. */
export function useFonts(): FontInfo[] {
  const [fonts, setFonts] = useState<FontInfo[]>([])
  useEffect(() => {
    let alive = true
    const refresh = (): void => {
      syncFonts()
        .then((list) => alive && setFonts(list))
        .catch((err) => console.error(err))
    }
    refresh()
    const off = window.api.fonts.onChanged(refresh)
    return () => {
      alive = false
      off()
    }
  }, [])
  return fonts
}
