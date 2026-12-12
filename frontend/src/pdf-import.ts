import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { makeProject, scenePrefix, type Block, type ElementKind } from './screenplay'
import { getStudio } from './studio'

type PlacedText = { text: string; x: number; y: number; width: number }
type PdfLine = { text: string; x: number; y: number }
const transition = /^(?:[A-Z][A-Z0-9 .’'()&/-]* TO:|FADE IN:|FADE OUT[.:]?)$/u

function linesFromItems(items: PlacedText[], width: number, height: number) {
  const rows: { y: number; items: PlacedText[] }[] = []
  for (const item of items.sort((a, b) => b.y - a.y)) {
    const previous = rows.at(-1)
    if (previous && Math.abs(previous.y - item.y) < 3) previous.items.push(item)
    else rows.push({ y: item.y, items: [item] })
  }
  return rows.map(({ y, items }): PdfLine => {
    const sorted = items.filter((item) => items.length === 1 || item.x < width * .8 || !/^\*+$/u.test(item.text.trim()))
      .sort((a, b) => a.x - b.x)
    if (!sorted.length) return { text: '', x: 0, y }
    const text = sorted.map((item, index) => {
      const before = sorted[index - 1]
      return (before && item.x - before.x - before.width > 1.5 ? ' ' : '') + item.text
    }).join('').trim()
    return { text, x: sorted[0].x, y }
  }).filter(({ text, y }) => text && !((y > height * .88 || y < height * .12) && /^\d+[A-Z]*\.?$/u.test(text)))
}

export function screenplayFromPdfLines(pages: PdfLine[][]) {
  const blocks: Block[] = []
  const left = pages.flat().reduce((margin, line) => Math.min(margin, line.x), Infinity)
  for (const page of pages) {
    let previous: PdfLine | undefined
    let inDialogue = false
    for (const [index, line] of page.entries()) {
      const { text, x, y } = line
      const next = page[index + 1]
      const indent = x - left
      const gap = previous ? previous.y - y : Infinity
      let kind: ElementKind = 'action'
      if (scenePrefix.test(text)) kind = 'scene'
      else if (transition.test(text)) kind = 'transition'
      else if (indent > 115 && next && next.x < x - 15 && y - next.y < 25 && text === text.toUpperCase()) kind = 'character'
      else if (inDialogue && gap < 24 && indent > 28) kind = text.startsWith('(') ? 'parenthetical' : 'dialogue'

      const last = blocks.at(-1)
      if (previous && gap < 16 && Math.abs(previous.x - x) < 8 && last?.kind === kind && (kind === 'action' || kind === 'dialogue')) {
        last.text += ` ${text}`
      } else blocks.push({ kind, text })
      inDialogue = kind === 'character' || kind === 'dialogue' || kind === 'parenthetical'
      previous = line
    }
  }
  return blocks
}

export async function projectFromPdf(name: string, bytes: Uint8Array) {
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({ data: bytes, disableFontFace: true, useSystemFonts: true, useWasm: false })
  try {
    const pdf = await task.promise
    const pages: PdfLine[][] = []
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const page = await pdf.getPage(index)
      const content = await page.getTextContent()
      const text = content.items.flatMap((item) => 'str' in item && item.str.trim()
        ? [{ text: item.str, x: item.transform[4], y: item.transform[5], width: item.width }] : [])
      pages.push(linesFromItems(text, page.view[2], page.view[3]))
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
