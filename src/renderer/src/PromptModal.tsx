import { useState } from 'react'

export interface PromptConfig {
  title: string
  label?: string
  initialValue?: string
  placeholder?: string
  presets?: string[]
  colors?: string[]
  initialColor?: string
  confirmLabel?: string
  onConfirm: (value: string, color?: string) => void
}

interface Props {
  config: PromptConfig
  onClose: () => void
}

export function PromptModal({ config, onClose }: Props): JSX.Element {
  const [value, setValue] = useState(config.initialValue ?? '')
  const [color, setColor] = useState(config.initialColor ?? config.colors?.[0] ?? '#2b7bb9')

  const submit = (): void => {
    const trimmed = value.trim()
    if (!trimmed) return
    config.onConfirm(trimmed, color)
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card prompt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>{config.title}</strong>
          <button className="icon-btn" onClick={onClose} title="Cerrar">
            ×
          </button>
        </div>

        <div className="prompt-body">
          {config.label && <div className="muted" style={{ fontSize: 12 }}>{config.label}</div>}
          <input
            autoFocus
            value={value}
            placeholder={config.placeholder}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
              else if (e.key === 'Escape') onClose()
            }}
          />

          {config.presets && config.presets.length > 0 && (
            <div className="row gap wrap">
              {config.presets.map((p) => (
                <button key={p} className="btn tiny" onClick={() => setValue(p)}>
                  {p}
                </button>
              ))}
            </div>
          )}

          {config.colors && config.colors.length > 0 && (
            <div className="row gap" style={{ marginTop: 4 }}>
              <span className="muted" style={{ fontSize: 11.5 }}>Color:</span>
              {config.colors.map((c) => (
                <button
                  key={c}
                  className={`color-dot ${color === c ? 'active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                  title={c}
                />
              ))}
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={!value.trim()} onClick={submit}>
            {config.confirmLabel ?? 'Aceptar'}
          </button>
        </div>
      </div>
    </div>
  )
}

export interface ConfirmConfig {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void | Promise<void>
}

export function ConfirmModal({ config, onClose }: { config: ConfirmConfig; onClose: () => void }): JSX.Element {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card prompt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>{config.title}</strong>
          <button className="icon-btn" onClick={onClose} title="Cerrar">
            ×
          </button>
        </div>
        <div className="prompt-body">
          <p style={{ margin: 0, lineHeight: 1.45 }}>{config.message}</p>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            className={`btn ${config.danger ? 'danger' : 'primary'}`}
            autoFocus
            onClick={() => {
              onClose()
              void config.onConfirm()
            }}
          >
            {config.confirmLabel ?? 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  )
}
