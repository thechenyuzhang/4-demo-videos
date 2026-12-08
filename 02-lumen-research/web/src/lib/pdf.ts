import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export { pdfjs }

const cache = new Map<string, Promise<pdfjs.PDFDocumentProxy>>()

export function loadPdf(url: string): Promise<pdfjs.PDFDocumentProxy> {
  let p = cache.get(url)
  if (!p) {
    p = pdfjs.getDocument({ url }).promise
    p.catch(() => cache.delete(url))
    cache.set(url, p)
  }
  return p
}
