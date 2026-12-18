import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { linesFromPdfItems, screenplayFromPdfLines } from './pdf-lines'
import { makeProject, scenePrefix } from './screenplay'
import { getStudio } from './studio'

export async function projectFromPdf(name: string, bytes: Uint8Array) {
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({ data: bytes, disableFontFace: true, useSystemFonts: true, useWasm: false })
  try {
    const pdf = await task.promise
    const pages: ReturnType<typeof linesFromPdfItems>[] = []
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const page = await pdf.getPage(index)
      const content = await page.getTextContent()
      const text = content.items.flatMap((item) => 'str' in item && item.str.trim()
        ? [{ text: item.str, x: item.transform[4], y: item.transform[5], width: item.width }] : [])
      pages.push(linesFromPdfItems(text, page.view))
    }
    if (!pages.some((page) => page.length)) throw new Error('No selectable text was found. Scanned PDFs require OCR before import.')
    const first = pages[0]
    const credit = first.findIndex(({ text }) => /^(?:written|screenplay) by$/iu.test(text))
    const titlePage = pages.length > 1 && credit > 0 && !first.some(({ text }) => scenePrefix.test(text))
    const blocks = screenplayFromPdfLines(titlePage ? pages.slice(1) : pages)
    if (!blocks.length) throw new Error('The PDF does not contain any screenplay text.')
    const project = makeProject(titlePage ? first[0].text : name, 'Feature film', blocks)
    if (titlePage) {
      project.titlePage = [{ key: 'Credit', value: first[credit].text }]
      if (first[credit + 1]) project.titlePage.push({ key: 'Author', value: first[credit + 1].text })
      const studio = getStudio(project)
      project.studio = { ...studio, layout: { ...studio.layout, titlePage: true } }
    }
    return project
  } finally {
    await task.destroy()
  }
}
