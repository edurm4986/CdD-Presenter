import { useEffect, useState } from 'react'
import type { BibleInfo, CatalogEntry } from '@shared/types'
import { invalidateBible } from './bibleCache'

interface Props {
  bibles: BibleInfo[]
  refresh: () => Promise<void>
  notify: (msg: string, kind?: 'error' | 'ok') => void
}

export function LibraryTab({ bibles, refresh, notify }: Props): JSX.Element {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([])
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    window.api.bibles
      .catalog()
      .then(setCatalog)
      .catch((e) => notify(String(e), 'error'))
  }, [notify])

  const importFiles = async (): Promise<void> => {
    setBusy('import')
    try {
      const { imported, errors } = await window.api.bibles.importFiles()
      imported.forEach((b) => invalidateBible(b.id))
      await refresh()
      if (imported.length > 0) notify(`Se importó: ${imported.map((b) => b.name).join(', ')}`, 'ok')
      errors.forEach((e) => notify(e, 'error'))
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  const download = async (entry: CatalogEntry): Promise<void> => {
    setBusy(entry.id)
    try {
      await window.api.bibles.download(entry.id)
      invalidateBible(entry.id)
      await refresh()
      notify(`${entry.name} instalada.`, 'ok')
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  const remove = async (b: BibleInfo): Promise<void> => {
    if (!window.confirm(`¿Eliminar "${b.name}"? Podrás volver a instalarla después.`)) return
    try {
      await window.api.bibles.remove(b.id)
      invalidateBible(b.id)
      await refresh()
      notify(`${b.name} eliminada.`, 'ok')
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error')
    }
  }

  return (
    <div className="library">
      <section>
        <h3>Biblias instaladas</h3>
        {bibles.length === 0 && <p className="muted">No hay Biblias instaladas todavía.</p>}
        <ul className="cards">
          {bibles.map((b) => (
            <li key={b.id}>
              <div>
                <strong>
                  {b.abbreviation} — {b.name}
                </strong>
                <small>
                  {b.verseCount.toLocaleString('es')} versículos{b.language ? ` · ${b.language}` : ''}
                </small>
              </div>
              <button className="btn danger" onClick={() => void remove(b)}>
                Eliminar
              </button>
            </li>
          ))}
        </ul>
        <button className="btn primary" disabled={busy !== null} onClick={() => void importFiles()}>
          {busy === 'import' ? 'Importando…' : 'Importar desde archivo…'}
        </button>
        <p className="muted">
          Formatos compatibles: <b>Quelea / OpenSong / Holyrics (.xml, .xmm)</b>, <b>Zefania XML</b>, <b>OSIS XML</b>,{' '}
          <b>USFM</b> (varios libros a la vez), <b>JSON</b>, <b>CSV / TSV</b> y <b>TXT</b>.
        </p>
        <div className="info-box">
          <strong>¿Buscas RVR1960, RVC, NVI, NTV, LBLA/NBLA, TLA o DHH?</strong>
          <p>
            Esas traducciones tienen derechos de autor de sus editoriales (Sociedades Bíblicas Unidas, Biblica, Tyndale,
            Lockman), por lo que una aplicación gratuita no puede incluirlas para descarga directa. Si ya tienes tu copia
            en formato <b>Zefania XML, OSIS, USFM, JSON, CSV o TXT</b>, puedes importarla arriba con un clic y usarla sin
            límites.
          </p>
        </div>
      </section>

      <section>
        <h3>Descargar Biblias gratuitas</h3>
        <ul className="cards">
          {catalog.map((c) => {
            const installed = bibles.some((b) => b.id === c.id)
            return (
              <li key={c.id}>
                <div>
                  <strong>
                    {c.abbreviation} — {c.name}
                  </strong>
                  <small>
                    {c.license} · {c.language}
                  </small>
                </div>
                <button className="btn" disabled={busy !== null} onClick={() => void download(c)}>
                  {busy === c.id ? 'Descargando…' : installed ? 'Reinstalar' : 'Descargar'}
                </button>
              </li>
            )
          })}
        </ul>
        <p className="muted">La descarga requiere conexión a internet (aprox. 8 MB por Biblia).</p>
      </section>
    </div>
  )
}
