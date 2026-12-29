// Inserta el ícono de Ciudad de Dios y metadatos directamente en el .exe empaquetado de Windows
// sin depender del paquete winCodeSign (que falla sin Modo Desarrollador en Windows).
const { join } = require('node:path')
const { rcedit } = require('rcedit')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return
  const exe = join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`)
  const icon = join(context.packager.projectDir, 'build', 'icon.ico')
  await rcedit(exe, {
    icon,
    'version-string': {
      CompanyName: 'Ciudad de Dios',
      FileDescription: 'CdD Presenter',
      ProductName: 'CdD Presenter',
      OriginalFilename: 'CdD Presenter.exe'
    }
  })
}
