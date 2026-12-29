import { useRef, useState } from 'react'
import type { FontInfo, Theme } from '@shared/types'
import { DEFAULT_THEME, imageToDataUrl, SYSTEM_FONTS, THEME_PRESETS } from './theme'

interface Props {
  theme: Theme
  fonts: FontInfo[]
  transition: 'cut' | 'fade'
  onTransition: (t: 'cut' | 'fade') => void
  transitionDuration: number
  onTransitionDuration: (ms: number) => void
  onChange: (t: Theme) => void
  notify: (msg: string, kind?: 'error' | 'ok') => void
}

const OTHER = '__other__'

export function ThemePanel({
  theme,
  fonts,
  transition,
  onTransition,
  transitionDuration,
  onTransitionDuration,
  onChange,
  notify
}: Props): JSX.Element {
  const fileRef = useRef<HTMLInputElement>(null)
  const known = new Set([...fonts.map((f) => f.family), ...SYSTEM_FONTS])
  const [forceCustom, setForceCustom] = useState(false)
  const custom = forceCustom || !known.has(theme.fontFamily)
  const set = <K extends keyof Theme>(key: K, value: Theme[K]): void => onChange({ ...theme, [key]: value })

  const pickImage = async (file: File | undefined): Promise<void> => {
    if (!file) return
    try {
      set('bgImage', await imageToDataUrl(file))
    } catch {
      notify('No se pudo leer la imagen. Usa un archivo JPG, PNG o WEBP.', 'error')
    }
  }

  return (
    <div className="theme-panel">
      <div className="presets">
        {THEME_PRESETS.map((p) => (
          <button key={p.name} className="btn small" onClick={() => onChange({ ...theme, ...p.theme })}>
            {p.name}
          </button>
        ))}
        <button className="btn small" onClick={() => onChange(DEFAULT_THEME)}>
          Restablecer
        </button>
      </div>

      <label className="field">
        <span>Tipografía</span>
        <select
          value={custom ? OTHER : theme.fontFamily}
          onChange={(e) => {
            if (e.target.value === OTHER) {
              setForceCustom(true)
            } else {
              setForceCustom(false)
              set('fontFamily', e.target.value)
            }
          }}
        >
          {fonts.length > 0 && (
            <optgroup label="Mis tipografías">
              {fonts.map((f) => (
                <option key={f.id} value={f.family}>
                  {f.family}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="Del sistema">
            {SYSTEM_FONTS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </optgroup>
          <option value={OTHER}>Otra fuente instalada…</option>
        </select>
      </label>
      {custom && (
        <input
          value={theme.fontFamily}
          placeholder="Nombre exacto de la fuente"
          onChange={(e) => set('fontFamily', e.target.value)}
        />
      )}

      <div className="two">
        <label className="field">
          <span>Tamaño texto ({theme.fontSize})</span>
          <input type="range" min={3} max={14} step={0.5} value={theme.fontSize} onChange={(e) => set('fontSize', +e.target.value)} />
        </label>
        <label className="field">
          <span>Tamaño ref. ({theme.refFontSize})</span>
          <input type="range" min={2} max={9} step={0.5} value={theme.refFontSize} onChange={(e) => set('refFontSize', +e.target.value)} />
        </label>
        <label className="field">
          <span>Margen ({theme.padding})</span>
          <input type="range" min={2} max={15} step={1} value={theme.padding} onChange={(e) => set('padding', +e.target.value)} />
        </label>
      </div>

      <div className="colors">
        <label>
          Texto <input type="color" value={theme.color} onChange={(e) => set('color', e.target.value)} />
        </label>
        <label>
          Ref. <input type="color" value={theme.refColor} onChange={(e) => set('refColor', e.target.value)} />
        </label>
        <label>
          Fondo <input type="color" value={theme.bgColor} onChange={(e) => set('bgColor', e.target.value)} />
        </label>
      </div>

      <div className="row gap wrap">
        <div className="segmented">
          {(['left', 'center', 'right'] as const).map((a) => (
            <button key={a} className={theme.align === a ? 'active' : ''} onClick={() => set('align', a)}>
              {a === 'left' ? 'Izq.' : a === 'center' ? 'Centro' : 'Der.'}
            </button>
          ))}
        </div>
        <div className="segmented">
          {(['top', 'center', 'bottom'] as const).map((v) => (
            <button key={v} className={theme.vAlign === v ? 'active' : ''} onClick={() => set('vAlign', v)}>
              {v === 'top' ? 'Arriba' : v === 'center' ? 'Medio' : 'Abajo'}
            </button>
          ))}
        </div>
      </div>

      <div className="row gap wrap">
        <label className="check">
          <input type="checkbox" checked={theme.bold} onChange={(e) => set('bold', e.target.checked)} /> Negrita
        </label>
        <label className="check">
          <input type="checkbox" checked={theme.italic} onChange={(e) => set('italic', e.target.checked)} /> Cursiva
        </label>
        <label className="check">
          <input type="checkbox" checked={theme.uppercase} onChange={(e) => set('uppercase', e.target.checked)} /> MAYÚS.
        </label>
        <label className="check">
          <input type="checkbox" checked={theme.shadow} onChange={(e) => set('shadow', e.target.checked)} /> Sombra
        </label>
        <label className="check">
          <input type="checkbox" checked={theme.showNumbers} onChange={(e) => set('showNumbers', e.target.checked)} /> N.º versículo
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={theme.boxColor !== null}
            onChange={(e) => set('boxColor', e.target.checked ? '#000000' : null)}
          />{' '}
          Caja detrás
        </label>
      </div>

      {theme.boxColor !== null && (
        <div className="row gap">
          <label>
            Color caja <input type="color" value={theme.boxColor} onChange={(e) => set('boxColor', e.target.value)} />
          </label>
          <label className="field grow">
            <span>Opacidad ({Math.round(theme.boxOpacity * 100)}%)</span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={theme.boxOpacity}
              onChange={(e) => set('boxOpacity', +e.target.value)}
            />
          </label>
        </div>
      )}

      <div className="row gap">
        <label className="field grow">
          <span>Transición</span>
          <select value={transition} onChange={(e) => onTransition(e.target.value as 'cut' | 'fade')}>
            <option value="fade">Fundido suave</option>
            <option value="cut">Corte inmediato</option>
          </select>
        </label>
        <label className="field grow">
          <span>Ref. Biblia</span>
          <select value={theme.refPosition} onChange={(e) => set('refPosition', e.target.value as Theme['refPosition'])}>
            <option value="bottom">Abajo</option>
            <option value="top">Arriba</option>
          </select>
        </label>
      </div>

      {transition === 'fade' && (
        <label className="field">
          <span>Suavizado de transición ({(transitionDuration / 1000).toFixed(1)} s)</span>
          <input
            type="range"
            min={200}
            max={2000}
            step={100}
            value={transitionDuration}
            onChange={(e) => onTransitionDuration(+e.target.value)}
          />
        </label>
      )}

      <div className="row gap">
        <button className="btn small" onClick={() => fileRef.current?.click()}>
          Imagen de fondo…
        </button>
        {theme.bgImage && (
          <button className="btn small danger" onClick={() => set('bgImage', null)}>
            Quitar imagen
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            void pickImage(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}
