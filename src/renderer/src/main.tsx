import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ControlApp } from './ControlApp'
import { OutputView } from './OutputView'
import { StageView } from './StageView'
import './styles.css'

const hash = window.location.hash
const isOutput = hash === '#output' || hash === '#stage'
document.body.classList.toggle('is-output', isOutput)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {hash === '#output' ? <OutputView /> : hash === '#stage' ? <StageView /> : <ControlApp />}
  </StrictMode>
)
