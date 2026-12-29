import { useState } from 'react'
import type { FontInfo } from '@shared/types'
import { cssFont } from './theme'
import { isFontLoaded } from './fonts'

interface Props {
  fonts: FontInfo[]
  notify: (msg: string, kind?: 'error' | 'ok') => void
}

const SAMPLE = 'Porque de tal manera amó Dios al mundo — Juan 3:16'

export function FontsTab({ fonts, notify }: Props): JSX.Element {
  const [busy, setBusy] = useState(false)

  const importFiles = async (): Promise<void> => {
    setBusy(true)
    try {
      const { imported, errors } = await window.api.fonts.importFiles()
      if (imported.length > 0) notify(`Tipografías agregadas: ${imported.map((f) => f.family).join(', ')}`, 'ok')
      errors.forEach((e) => notify(e, 'error'))
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (f: FontInfo): Promise<void> => {
    if (!window.confirm(`¿Quitar la tipografía "${f.family}"?`)) return
    try {
      await window.api.fonts.remove(f.id)
      notify(`${f.family} eliminada.`, 'ok')
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    }
  }

  return (
    <div className="library">
      <section>
        <h3>Tipografías propias</h3>
        <p className="muted">
          Descarga cualquier tipografía en formato <b>TTF, OTF, WOFF o WOFF2</b> e impórtala aquí. Quedará disponible en el
          selector de fuente del tema, en la vista previa y en la pantalla de proyección. El nombre con el que aparece es el
          del archivo.
        </p>
        <button className="btn primary" disabled={busy} onClick={() => void importFiles()}>
          {busy ? 'Importando…' : 'Importar tipografías…'}
        </button>
        {fonts.length === 0 && <p className="muted">Todavía no has agregado tipografías.</p>}
        <ul className="cards">
          {fonts.map((f) => (
            <li key={f.id}>
              <div>
                <strong>{f.family}</strong>
                <span className="sample" style={{ fontFamily: cssFont(f.family) }}>
                  {SAMPLE}
                </span>
                {!isFontLoaded(f.id) && <small className="error-text">No se pudo cargar este archivo.</small>}
              </div>
              <button className="btn danger" onClick={() => void remove(f)}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
        <p className="muted">
          Respeta la licencia de cada tipografía. Las tipografías ya instaladas en el sistema también se pueden usar
          escribiendo su nombre en el selector de fuente.
        </p>
      </section>
    </div>
  )
}
