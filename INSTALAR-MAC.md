# Instalación y Compilación de CdD Presenter para macOS

CdD Presenter es 100% compatible de forma nativa con **macOS** tanto en **Apple Silicon (M1, M2, M3, M4)** como en **Mac con procesador Intel (x64)**, incluyendo:
- Menú nativo de macOS (`Cmd+C`, `Cmd+V`, `Cmd+Z`, `Cmd+A` totalmente funcionales).
- Proyección instantánea en segundo monitor / proyector (`simpleFullscreen` sin crear Spaces ni tapar la pantalla de control).
- Importación nativa de presentaciones **Apple Keynote (`.key`)**, **PowerPoint (`.pptx`)** y **PDF**.

---

## Cómo generar los 2 instaladores (.exe para Windows y .dmg para macOS)

> **Nota técnica importante:** macOS exige que los archivos `.dmg` se construyan en un entorno macOS real (`hdiutil` no existe en Windows). Por eso tienes **2 opciones gratuitas y directas**:

### Opción 1 (Recomendada y 100% gratuita, sin necesitar una Mac): GitHub Actions
El proyecto ya incluye el flujo automático [`.github/workflows/build-installers.yml`](.github/workflows/build-installers.yml).
1. Sube la carpeta `CdD_Presenter` a un repositorio en GitHub.
2. Ve a la pestaña **Actions** → **Compilar Instaladores (Windows + macOS)** → **Run workflow**.
3. En ~3 minutos tendrás listos para descargar ambos instaladores oficiales:
   - **Windows:** `CdD Presenter Setup 1.4.0.exe`
   - **Mac Apple Silicon (M1/M2/M3/M4):** `CdD Presenter-1.4.0-arm64.dmg`
   - **Mac Intel:** `CdD Presenter-1.4.0-x64.dmg`

### Opción 2: Compilar directamente en una Mac
En cualquier Mac con Node.js 20+ instalado:
```bash
npm install
npm run dist:mac
```
Los archivos `.dmg` aparecerán en la carpeta `dist/`.

---

## Cómo instalar en macOS (primera vez)
1. Abre el archivo `.dmg` correspondiente a tu Mac (`arm64` para chips M1/M2/M3/M4, o `x64` para Mac Intel).
2. Arrastra **CdD Presenter** hacia la carpeta **Aplicaciones**.
3. Como CdD Presenter es software gratuito y de código abierto sin certificado comercial de pago de Apple, la primera vez que lo abras macOS puede mostrar un aviso de seguridad (*Gatekeeper*):
   - Haz **clic derecho** sobre `CdD Presenter` en Aplicaciones → **Abrir** → **Abrir**.
   - En macOS Sequoia (15+): si dice *"no se puede verificar"*, ve a **Ajustes del Sistema → Privacidad y seguridad** (abajo) y pulsa **Abrir igualmente**.
   - Solo se hace una vez; después abre normal con doble clic.
