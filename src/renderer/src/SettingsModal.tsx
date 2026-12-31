export type UiTheme = 'dark' | 'light' | 'navy' | 'purple' | 'contrast'

export const UI_THEMES: { id: UiTheme; name: string; desc: string; bg: string; panel: string; accent: string }[] = [
  { id: 'dark', name: 'Oscuro (Pro)', desc: 'Estilo clásico de ProPresenter 7', bg: '#1b1c1e', panel: '#2a2c30', accent: '#2f80ed' },
  { id: 'light', name: 'Claro (Día)', desc: 'Fondo claro para entornos iluminados', bg: '#eef0f4', panel: '#ffffff', accent: '#2563eb' },
  { id: 'navy', name: 'Azul Noche', desc: 'Tonos azul profundo relajantes', bg: '#0f172a', panel: '#1e293b', accent: '#38bdf8' },
  { id: 'purple', name: 'Púrpura Culto', desc: 'Estética cálida violeta oscuro', bg: '#16121f', panel: '#2b223d', accent: '#a855f7' },
  { id: 'contrast', name: 'Cabina (Contraste)', desc: 'Negro puro con alto contraste', bg: '#09090b', panel: '#18181c', accent: '#f59e0b' }
]

interface Props {
  uiTheme: UiTheme
  onUiTheme: (t: UiTheme) => void
  transition: 'cut' | 'fade'
  onTransition: (t: 'cut' | 'fade') => void
  transitionDuration: number
  onTransitionDuration: (ms: number) => void
  linesPerSlide: number
  onLinesPerSlide: (n: number) => void
  previewMotion: boolean
  onPreviewMotion: (enabled: boolean) => void
  gpuSafeMode: boolean
  onGpuSafeMode: (enabled: boolean) => void
  onResetLayout: () => void
  onOpenDataFolder: () => void
  onClose: () => void
}

export function SettingsModal({
  uiTheme,
  onUiTheme,
  transition,
  onTransition,
  transitionDuration,
  onTransitionDuration,
  linesPerSlide,
  onLinesPerSlide,
  previewMotion,
  onPreviewMotion,
  gpuSafeMode,
  onGpuSafeMode,
  onResetLayout,
  onOpenDataFolder,
  onClose
}: Props): JSX.Element {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>Ajustes y Opciones — CdD Presenter</strong>
          <button className="icon-btn" onClick={onClose} title="Cerrar">
            ×
          </button>
        </div>

        <div className="settings-body">
          <section className="settings-sec">
            <h4 className="section-label">APARIENCIA DE LA APLICACIÓN</h4>
            <div className="ui-theme-grid">
              {UI_THEMES.map((t) => (
                <button
                  key={t.id}
                  className={`ui-theme-card ${uiTheme === t.id ? 'active' : ''}`}
                  onClick={() => onUiTheme(t.id)}
                >
                  <div className="swatch" style={{ background: t.bg, borderColor: t.accent }}>
                    <span style={{ background: t.panel }} />
                    <span style={{ background: t.accent }} />
                  </div>
                  <strong>{t.name}</strong>
                  <small className="muted">{t.desc}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="settings-sec">
            <h4 className="section-label">PROYECCIÓN POR DEFECTO</h4>
            <div className="row gap wrap">
              <label className="field grow">
                <span>Transición entre diapositivas</span>
                <select value={transition} onChange={(e) => onTransition(e.target.value as 'cut' | 'fade')}>
                  <option value="fade">Fundido suave</option>
                  <option value="cut">Corte inmediato</option>
                </select>
              </label>
              <label className="field grow">
                <span>Líneas por diapositiva (canciones)</span>
                <select value={linesPerSlide} onChange={(e) => onLinesPerSlide(Number(e.target.value))}>
                  {[2, 3, 4, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} líneas
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field" style={{ marginTop: 8, opacity: transition === 'fade' ? 1 : 0.45 }}>
              <span>
                Nivel de suavizado del fundido: <strong>{(transitionDuration / 1000).toFixed(1)} s</strong>{' '}
                <small className="muted">
                  ({transitionDuration <= 300 ? 'Rápido' : transitionDuration <= 800 ? 'Suave' : 'Muy suave'})
                </small>
              </span>
              <input
                type="range"
                min={200}
                max={2000}
                step={100}
                disabled={transition !== 'fade'}
                value={transitionDuration}
                onChange={(e) => onTransitionDuration(+e.target.value)}
              />
            </label>
          </section>

          <section className="settings-sec">
            <h4 className="section-label">RENDIMIENTO Y ESTABILIDAD DE VIDEO (GPU)</h4>
            <label className="row gap" style={{ alignItems: 'flex-start', cursor: 'pointer', marginBottom: 10 }}>
              <input
                type="checkbox"
                checked={previewMotion}
                onChange={(e) => onPreviewMotion(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                <strong>Movimiento ligero en vistas previas (360p · 15 fps)</strong>
                <br />
                <small className="muted">
                  Muestra movimiento en los monitores EN VIVO y PREVIA en baja resolución para cuidar el rendimiento.
                  La pantalla real del Público siempre proyecta a su resolución completa.
                </small>
              </span>
            </label>
            <label className="row gap" style={{ alignItems: 'flex-start', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={gpuSafeMode}
                onChange={(e) => onGpuSafeMode(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                <strong>Modo estable de video (desactivar aceleración por hardware GPU)</strong>
                <br />
                <small className="muted">
                  Actívalo si tu PC tiene controladores gráficos antiguos o presenta reinicios/pantallazos al proyectar
                  videos. Requiere cerrar y volver a abrir CdD Presenter para aplicarse.
                </small>
              </span>
            </label>
          </section>

          <section className="settings-sec">
            <h4 className="section-label">DATOS Y RESPALDOS EN LA PC</h4>
            <div className="row gap wrap">
              <button className="btn" onClick={onOpenDataFolder}>
                Abrir carpeta de datos (Biblias, canciones, fuentes)
              </button>
              <button className="btn" onClick={onResetLayout}>
                Restablecer tamaño de paneles
              </button>
            </div>
          </section>

          <section className="settings-sec">
            <h4 className="section-label">ATAJOS DE TECLADO</h4>
            <div className="shortcuts-grid">
              <span><code>Ctrl+S</code> Guardar servicio en PC</span>
              <span><code>Ctrl+O</code> Cargar servicio</span>
              <span><code>←</code> / <code>→</code> Diapositiva anterior / siguiente</span>
              <span><code>Esc</code> / <code>F1</code> Limpiar texto</span>
              <span><code>F2</code> Pantalla en negro</span>
              <span><code>F3</code> Mostrar / ocultar Logo</span>
            </div>
          </section>
        </div>

        <div className="modal-foot">
          <span className="muted" style={{ marginRight: 'auto', fontSize: 11.5 }}>
            CdD Presenter · Software gratuito para iglesias · Ciudad de Dios
          </span>
          <button className="btn primary" onClick={onClose}>
            Listo
          </button>
        </div>
      </div>
    </div>
  )
}
