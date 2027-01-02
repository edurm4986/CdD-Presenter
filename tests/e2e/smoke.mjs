// Prueba de humo completa (fase 2): canciones, medios, Biblias, tipografías, público y escenario.
// Uso: npm run build && node tests/e2e/smoke.mjs
import { _electron as electron } from 'playwright'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const shots = process.env.SHOTS_DIR || join(tmpdir(), 'cdd-shots')
mkdirSync(shots, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'cdd-e2e-'))
const fontPath = process.env.TEST_FONT || 'C:\\Windows\\Fonts\\georgia.ttf'

// Biblia en formato fácil TXT (una línea por versículo)
const easyBible = join(userData, 'BibliaFacil.txt')
writeFileSync(
  easyBible,
  [
    'Juan 3:16 Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito.',
    'Juan 3:17 Porque no envió Dios a su Hijo al mundo para condenar al mundo.',
    'Salmos 23:1 Jehová es mi pastor; nada me faltará.'
  ].join('\n'),
  'utf8'
)

// Imagen de fondo de prueba (PNG 1x1 azul oscuro)
const imgPath = join(userData, 'FondoAzul.png')
writeFileSync(
  imgPath,
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR42mNkYGBg+M8AAQIAATgA8uMAAAAASUVORK5CYII=',
    'base64'
  )
)

function check(cond, msg) {
  if (!cond) throw new Error('FALLO: ' + msg)
  console.log('OK  ', msg)
}

const app = await (process.env.APP_EXE
  ? electron.launch({ executablePath: process.env.APP_EXE, args: [`--user-data-dir=${userData}`] })
  : electron.launch({ args: [root, `--user-data-dir=${userData}`], cwd: root }))

const errors = []
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.waitForSelector('.pp-toolbar')

  const stubDialog = (file) =>
    app.evaluate(({ dialog }, f) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] })
    }, file)

  // 1) Crear una canción con secciones y letras combinadas (neón dorado / rojo)
  await page.click('.pp-toolbar button:has-text("Editar")')
  await page.fill('.editor-title', 'Sublime Gracia')
  await page.click('.editor-rich')
  await page.keyboard.insertText(
    '[Verso 1]\nDIOS DE JACOB\nSublime gracia del SEÑOR\n\n[Coro]\nFui ciego mas hoy miro yo\nPerdido y Él me halló\n\n[Puente]\nTu gracia me sostuvo'
  )
  // Selecciona "DIOS DE JACOB" en el editor visual y aplica Neón Dorado sin mostrar etiquetas <s ...>
  await page.evaluate(() => {
    const ed = document.querySelector('.editor-rich')
    if (!ed) return
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      const idx = (node.textContent || '').indexOf('DIOS DE JACOB')
      if (idx !== -1) {
        const r = document.createRange()
        r.setStart(node, idx)
        r.setEnd(node, idx + 'DIOS DE JACOB'.length)
        const s = window.getSelection()
        s?.removeAllRanges()
        s?.addRange(r)
        break
      }
    }
  })
  await page.click('.rich-toolbar button:has-text("Neón Dorado")')
  const editorVisibleText = await page.locator('.editor-rich').innerText()
  check(!editorVisibleText.includes('<s '), 'Editor visual oculta etiquetas de estilo (<s ...>)')
  await page.screenshot({ path: join(shots, 'editor-neon.png') })
  await page.click('.song-editor button:has-text("Guardar")')
  await page.waitForSelector('.slide-card')
  const cardCount = await page.locator('.slide-card').count()
  check(cardCount === 3, `Cuadrícula muestra 3 diapositivas (${cardCount})`)

  // 2) Abrir pantalla Público y Escenario (en ventana de prueba)
  await page.click('.pp-toolbar button:has-text("Público")')
  const audience =
    app.windows().find((w) => w.url().includes('#output')) ?? (await app.waitForEvent('window'))
  await audience.waitForSelector('.slide')

  await page.click('.pp-toolbar button:has-text("Escenario")')
  const stage =
    app.windows().find((w) => w.url().includes('#stage')) ?? (await app.waitForEvent('window'))
  await stage.waitForSelector('.stage-root')

  // 3) Flujo EasyWorship: 1 clic va a PREVIA, doble clic o "Enviar ▶" manda EN VIVO, clic en activa oculta texto
  await page.click('.slide-card >> nth=0')
  await page.waitForSelector('.preview-mon .slide-content')
  check((await audience.locator('.slide-content').count()) === 0, '1 clic manda a Previa sin enviar al Público')
  await page.click('.mini-mon-head button:has-text("Enviar")')
  await audience.waitForSelector('.slide-content')
  const outText = await audience.locator('.slide-content').innerText()
  check(outText.includes('Sublime gracia'), 'Botón Enviar manda de Previa al Público')

  const stageCur = await stage.locator('.stage-current .stage-text').innerText()
  const stageNext = await stage.locator('.stage-next .stage-text').innerText()
  check(stageCur.includes('Sublime gracia') && stageNext.includes('Fui ciego'), 'Escenario muestra actual y siguiente')

  // Estando ya en vivo, flecha derecha avanza directo al Público sin doble clic
  await page.keyboard.press('ArrowRight')
  await audience.waitForFunction(() => (document.querySelector('.slide-content')?.textContent ?? '').includes('Fui ciego'))
  check(true, 'Flecha derecha avanza en vivo directo al Público')

  // Clic nuevamente sobre la diapositiva activa oculta el texto (toggle)
  await page.click('.slide-card >> nth=1')
  await audience.waitForFunction(() => document.querySelectorAll('.slide-content').length === 0)
  check(true, 'Segundo clic sobre la diapositiva activa oculta el texto')

  // Volver a proyectar diapositiva 1
  await page.click('.slide-card >> nth=0')
  await audience.waitForSelector('.slide-content')

  // 4) Importar imagen en Fondos (separado de Imágenes/Videos), usar menú contextual para Logo y probar transición
  await stubDialog(imgPath)
  await page.click('.media-bin-toolbar button:has-text("+ Agregar")')
  await page.waitForSelector('.media-card')
  await page.waitForSelector('.media-badge.bg-tag')
  // Verificar que Fondos NO aparece en la pestaña Imágenes
  await page.click('.media-bin-side button:has-text("Imágenes")')
  check((await page.locator('.media-card').count()) === 0, 'Fondos no se mezclan con Imágenes/Videos')
  await page.click('.media-bin-side button:has-text("Fondos")')
  await page.locator('.media-card >> nth=0').click({ button: 'right' })
  await page.click('.context-menu button:has-text("Usar como Logo")')
  await page.waitForSelector('.media-badge.logo-tag')
  await page.dblclick('.media-card >> nth=0')
  await audience.waitForSelector('.slide-bg-media')
  check(true, 'Fondo multimedia proyectado detrás de la letra (doble clic)')

  // Activar Logo sobre la canción y volver a la canción haciendo clic en otra diapositiva
  await page.click('.pp-toolbar button:has-text("Logo")')
  await audience.waitForFunction(() => getComputedStyle(document.querySelector('.logo-curtain')).opacity === '1')
  check(true, 'Capa Logo activada sobre la canción')
  await page.click('.slide-card >> nth=1')
  await audience.waitForFunction(() => getComputedStyle(document.querySelector('.logo-curtain')).opacity === '0')
  check(true, 'Al elegir otra diapositiva vuelve suavemente del Logo a la canción')

  // Mensaje privado solo para el Pastor / Músicos (visible en Escenario con "Mensaje importante:", oculto en Público)
  await page.click('.tool-tabs button[title*="Mensajes"]')
  await page.fill('.tool-body textarea', 'Quedan 5 minutos Pastor')
  await page.click('.tool-body button:has-text("Enviar al Pastor")')
  await stage.waitForSelector('.stage-alert:has-text("Mensaje importante:")')
  const pubHasMsg = await audience.locator('.message-bar').count()
  check(pubHasMsg === 0, 'Mensaje privado aparece SOLO en Pastor/Escenario y NO en Público')

  // 5) Importar tipografía y aplicarla
  await page.click('.pp-toolbar button:has-text("Tipografías")')
  await stubDialog(fontPath)
  await page.click('text=Importar tipografías…')
  await page.waitForSelector('.cards strong:has-text("georgia")', { timeout: 15000 })
  await page.click('.pp-toolbar button:has-text("Mostrar")')
  await page.click('.pp-toolbar button:has-text("Temas")')
  await page.waitForSelector('.themes-view')
  const fontSelect = page.locator('.themes-editor .theme-panel select').first()
  await fontSelect.selectOption({ label: 'georgia' })
  await page.click('.pp-toolbar button:has-text("Mostrar")')
  await audience.waitForFunction(() =>
    getComputedStyle(document.querySelector('.slide-block')).fontFamily.includes('georgia')
  )
  check(true, 'Gestor de Temas y tipografía personalizada aplicados en vivo')

  // Verificar barra de menú superior (Archivo / Ajustes / Acerca de)
  await page.click('.app-menubar button:has-text("Ajustes")')
  await page.waitForSelector('.settings-modal')
  await page.click('.settings-modal button:has-text("Listo")')
  await page.click('.app-menubar button:has-text("Acerca de")')
  await page.waitForSelector('.about-modal:has-text("San José, Costa Rica")')
  await page.screenshot({ path: join(shots, 'acerca-de.png') })
  await page.click('.about-modal button:has-text("Cerrar")')
  // Probar botón + Bloque (modal propio sin window.prompt)
  await page.click('button:has-text("+ Bloque")')
  await page.waitForSelector('.prompt-modal')
  await page.click('.prompt-modal button:has-text("Agregar bloque")')
  await page.waitForSelector('.pl-header:has-text("Alabanza")')
  check(true, 'Menú superior, Ajustes, Acerca de (CR) y + Bloque funcionan')

  // Capturas de la nueva interfaz estilo ProPresenter 7
  await page.screenshot({ path: join(shots, 'control-v2.png') })
  await audience.screenshot({ path: join(shots, 'salida-v2.png') })
  await stage.screenshot({ path: join(shots, 'escenario-v2.png') })

  // 6) Importar Biblia en formato fácil TXT, precargar Juan 3:16-17 al programa y proyectar desde la cuadrícula
  await page.click('.pp-toolbar button:has-text("Biblias")')
  await stubDialog(easyBible)
  await page.click('text=Importar desde archivo')
  await page.waitForSelector('.toast.ok:has-text("BibliaFacil")')
  await page.click('.pp-toolbar button:has-text("Biblia"):not(:has-text("Biblias"))')
  await page.fill('input[placeholder^="Juan 3:16"]', 'Juan 3:16-17')
  await page.press('input[placeholder^="Juan 3:16"]', 'Enter')
  await page.click('button:has-text("+ Al programa")')
  await page.waitForSelector('.pl-item:has-text("Juan 3:16-17")')
  await page.click('.pl-item:has-text("Juan 3:16-17")')
  await page.waitForSelector('.slide-card')
  const bibleCards = await page.locator('.slide-card').count()
  check(bibleCards === 2, `Pasaje precargado muestra 2 diapositivas de versículo (${bibleCards})`)
  await page.dblclick('.slide-card >> nth=0')
  await audience.waitForFunction(() =>
    (document.querySelector('.slide-content')?.textContent ?? '').includes('Porque de tal manera')
  )
  const stageNextBible = await stage.locator('.stage-next .stage-text').innerText()
  check(stageNextBible.includes('no envió Dios'), 'Escenario muestra el siguiente versículo precargado')
  await page.screenshot({ path: join(shots, 'programa-v3.png') })

  // 7) Limpiar y cerrar salidas
  await page.click('.clear-btn.all')
  await page.click('.pp-toolbar button:has-text("Público")')
  await page.click('.pp-toolbar button:has-text("Escenario")')

  const real = errors.filter((e) => !/Autofill|DevTools/i.test(e))
  check(real.length === 0, `Sin errores en consola (${real.join(' || ')})`)
  console.log('\nTodas las pruebas de fase 2 pasaron.')
} catch (err) {
  console.error(err)
  console.error('Errores de consola:', errors)
  process.exitCode = 1
} finally {
  await app.close()
}
