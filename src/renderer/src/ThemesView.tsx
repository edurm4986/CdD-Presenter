import { useState } from 'react'
import { EMPTY_OUTPUT, type FontInfo, type OutputState, type Theme } from '@shared/types'
import { PromptModal, type PromptConfig } from './PromptModal'
import { Slide } from './Slide'
import { ThemePanel } from './ThemePanel'
import { DEFAULT_THEME, THEME_PRESETS } from './theme'

export interface SavedTheme {
  id: string
  name: string
  theme: Theme
}

const SAVED_THEMES_KEY = 'cdd.savedThemes.v1'

export function loadSavedThemes(): SavedTheme[] {
  try {
    const raw = localStorage.getItem(SAVED_THEMES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as SavedTheme[]) : []
  } catch {
    return []
  }
}

function saveSavedThemes(list: SavedTheme[]): void {
  try {
    localStorage.setItem(SAVED_THEMES_KEY, JSON.stringify(list))
  } catch {
    /* ignorar */
  }
}

interface Props {
  theme: Theme
  fonts: FontInfo[]
  transition: 'cut' | 'fade'
  onTransition: (t: 'cut' | 'fade') => void
  transitionDuration: number
  onTransitionDuration: (ms: number) => void
  onChange: (t: Theme) => void
  notify: (msg: string, kind?: 'error' | 'ok' | 'info') => void
}

export function ThemesView({
  theme,
  fonts,
  transition,
  onTransition,
  transitionDuration,
  onTransitionDuration,
  onChange,
  notify
}: Props): JSX.Element {
  const [saved, setSaved] = useState<SavedTheme[]>(loadSavedThemes)
  const [sampleMode, setSampleMode] = useState<'song' | 'bible'>('song')
  const [promptCfg, setPromptCfg] = useState<PromptConfig | null>(null)

  const makeSample = (t: Theme): OutputState => ({
    ...EMPTY_OUTPUT,
    slide:
      sampleMode === 'song'
        ? { kind: 'lyrics', label: 'Coro', text: 'Cuán grande es Él\nCanta mi alma a Ti, Señor', theme: t }
        : {
            kind: 'bible',
            blocks: [
              {
                reference: 'Juan 3:16 (RV1909)',
                verses: [{ n: 16, text: 'Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito.' }]
              }
            ],
            theme: t
          }
  })

  const saveCurrent = (): void => {
    setPromptCfg({
      title: 'Guardar tema de proyección',
      label: 'Escribe un nombre para este tema:',
      initialValue: `Tema ${saved.length + 1}`,
      presets: ['Alabanza', 'Predicación', 'Biblia', 'Juvenil'],
      confirmLabel: 'Guardar tema',
      onConfirm: (name) => {
        const next = [...saved, { id: `th-${Date.now()}`, name, theme: { ...theme } }]
        setSaved(next)
        saveSavedThemes(next)
        notify(`Tema "${name}" guardado.`, 'ok')
      }
    })
  }

  const removeSaved = (id: string): void => {
    const next = saved.filter((x) => x.id !== id)
    setSaved(next)
    saveSavedThemes(next)
    notify('Tema eliminado.', 'ok')
  }

  return (
    <div className="themes-view">
      <div className="themes-gallery">
        <div className="row between" style={{ marginBottom: 10 }}>
          <div>
            <h3 style={{ margin: 0 }}>Temas de proyección</h3>
            <small className="muted">Haz clic en cualquier tema para aplicarlo en vivo a tus canciones y Biblia.</small>
          </div>
          <div className="row gap">
            <div className="segmented">
              <button className={sampleMode === 'song' ? 'active' : ''} onClick={() => setSampleMode('song')}>
                Ejemplo Canción
              </button>
              <button className={sampleMode === 'bible' ? 'active' : ''} onClick={() => setSampleMode('bible')}>
                Ejemplo Biblia
              </button>
            </div>
            <button className="btn primary small" onClick={saveCurrent}>
              + Guardar tema actual
            </button>
          </div>
        </div>

        <h4 className="section-label">PREESTABLECIDOS</h4>
        <div className="themes-grid">
          {THEME_PRESETS.map((p) => {
            const full: Theme = { ...DEFAULT_THEME, ...p.theme }
            return (
              <div
                key={p.name}
                className="theme-card"
                onClick={() => {
                  onChange({ ...theme, ...p.theme })
                  notify(`Tema "${p.name}" aplicado.`, 'ok')
                }}
              >
                <div className="theme-card-preview">
                  <Slide state={makeSample(full)} />
                </div>
                <div className="theme-card-name">{p.name}</div>
              </div>
            )
          })}
        </div>

        <h4 className="section-label" style={{ marginTop: 16 }}>
          MIS TEMAS GUARDADOS ({saved.length})
        </h4>
        {saved.length === 0 ? (
          <p className="muted" style={{ fontSize: 12 }}>
            Ajusta el tema a la derecha (tipografía, colores, caja, posición) y pulsa <b>+ Guardar tema actual</b> para
            reutilizarlo cuando quieras.
          </p>
        ) : (
          <div className="themes-grid">
            {saved.map((s) => (
              <div
                key={s.id}
                className="theme-card"
                onClick={() => {
                  onChange({ ...s.theme })
                  notify(`Tema "${s.name}" aplicado.`, 'ok')
                }}
              >
                <div className="theme-card-preview">
                  <Slide state={makeSample(s.theme)} />
                </div>
                <div className="theme-card-name row between">
                  <span className="truncate">{s.name}</span>
                  <button
                    className="icon-btn tiny danger"
                    title="Eliminar tema"
                    onClick={(e) => {
                      e.stopPropagation()
                      removeSaved(s.id)
                    }}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="themes-editor">
        <div className="theme-live-sample">
          <Slide state={makeSample(theme)} />
        </div>
        <ThemePanel
          theme={theme}
          fonts={fonts}
          transition={transition}
          onTransition={onTransition}
          transitionDuration={transitionDuration}
          onTransitionDuration={onTransitionDuration}
          onChange={onChange}
          notify={notify}
        />
      </div>
      {promptCfg && <PromptModal config={promptCfg} onClose={() => setPromptCfg(null)} />}
    </div>
  )
}
