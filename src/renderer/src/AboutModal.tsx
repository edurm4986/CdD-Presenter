import logoUrl from './assets/logo.png'

interface Props {
  onClose: () => void
}

export function AboutModal({ onClose }: Props): JSX.Element {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card about-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>Acerca de CdD Presenter</strong>
          <button className="icon-btn" onClick={onClose} title="Cerrar">
            ×
          </button>
        </div>

        <div className="about-body">
          <div className="about-logo-box">
            <img src={logoUrl} alt="Logo Ciudad de Dios" />
          </div>

          <h2 className="about-title">CdD Presenter</h2>
          <div className="about-version">Versión 1.4.1</div>
          <p className="about-tagline">Proyectando mensajes, compartiendo esperanza.</p>

          <div className="about-text">
            <p>
              CdD Presenter nace con el propósito de servir a las iglesias mediante una herramienta tecnológica que
              facilite la presentación de contenido audiovisual.
            </p>
            <p>
              Creada con pasión, dedicación y espíritu de servicio, esta aplicación busca contribuir al desarrollo de
              las reuniones y actividades de la iglesia, haciendo que la tecnología sea un recurso accesible para
              compartir mensajes de fe y esperanza.
            </p>
          </div>

          <div className="about-credits">
            <div>
              <strong>Creado por:</strong> Eduardo Ramírez Martínez
            </div>
            <div className="about-location">
              <span>San José, Costa Rica</span>
              <svg
                className="cr-flag"
                width="20"
                height="13"
                viewBox="0 0 20 12"
                aria-label="Bandera de Costa Rica"
              >
                <rect width="20" height="2" y="0" fill="#002b7f" />
                <rect width="20" height="2" y="2" fill="#ffffff" />
                <rect width="20" height="4" y="4" fill="#ce1126" />
                <rect width="20" height="2" y="8" fill="#ffffff" />
                <rect width="20" height="2" y="10" fill="#002b7f" />
              </svg>
            </div>
            <button
              type="button"
              className="about-donate"
              onClick={() => void window.api.shell.openExternal('https://paypal.me/Edu4986')}
              title="Abrir PayPal en el navegador para apoyar este proyecto"
            >
              <svg
                className="heart-icon"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="#ef4444"
                aria-hidden="true"
              >
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
              <span>
                Donaciones · PayPal: <strong>https://paypal.me/Edu4986</strong>
              </span>
            </button>
            <div>Software gratuito y de código abierto.</div>
            <div className="muted">
              Este proyecto se desarrolla sin fines de lucro, con el deseo de aportar a la comunidad Cristiana.
            </div>
          </div>

          <blockquote className="about-verse">
            «Todo lo que hagáis, hacedlo de corazón, como para el Señor».
            <footer>Colosenses 3:23</footer>
          </blockquote>
        </div>

        <div className="modal-foot">
          <button className="btn primary" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
