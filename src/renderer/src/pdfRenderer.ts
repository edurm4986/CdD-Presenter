import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

/**
 * Renderiza cada página de un PDF (exportado de PowerPoint, Keynote, Canva o Google Slides)
 * a imágenes PNG nítidas de hasta 1920px de ancho conservando el 100% del diseño y tipografías.
 */
export async function renderPdfToPngDataUrls(
  pdfBytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<string[]> {
  const loadingTask = getDocument({ data: new Uint8Array(pdfBytes) })
  const pdf = await loadingTask.promise
  const total = pdf.numPages
  const out: string[] = []
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo inicializar el lienzo para renderizar la presentación.')

  for (let i = 1; i <= total; i++) {
    onProgress?.(i, total)
    const page = await pdf.getPage(i)
    const baseVp = page.getViewport({ scale: 1 })
    const scale = Math.min(2.5, Math.max(1, 1920 / Math.max(baseVp.width, 1)))
    const vp = page.getViewport({ scale })
    canvas.width = Math.round(vp.width)
    canvas.height = Math.round(vp.height)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise
    out.push(canvas.toDataURL('image/png'))
    page.cleanup()
  }
  await loadingTask.destroy()
  return out
}
