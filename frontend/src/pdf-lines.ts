import { scenePrefix, type Block, type ElementKind } from './screenplay'

type PlacedText = { text: string; x: number; y: number; width: number }
type PdfLine = { text: string; x: number; y: number }
const sceneNumber = /^\d+[A-Z]*\.?$/u
const transition = /^(?:[A-Z][A-Z0-9 .’'()&/-]* TO:|FADE IN:|FADE OUT[.:]?)$/u

function joinItems(items: PlacedText[]) {
  return items.map((item, index) => {
    const before = items[index - 1]
    return (before && item.x - before.x - before.width > 1.5 ? ' ' : '') + item.text
  }).join('').trim()
}

export function linesFromPdfItems(items: PlacedText[], [left, bottom, right, top]: readonly number[]) {
  const width = right - left
  const height = top - bottom
  const rows: { y: number; items: PlacedText[] }[] = []
  const relative = items.map((item) => ({ ...item, x: item.x - left, y: item.y - bottom }))
  relative.sort((a, b) => b.y - a.y)
  for (const item of relative) {
    const previous = rows.at(-1)
    if (previous && Math.abs(previous.y - item.y) < 3) previous.items.push(item)
    else rows.push({ y: item.y, items: [item] })
  }

  const lines: PdfLine[] = []
  for (const row of rows) {
    const sorted = row.items.filter((item) => item.x < width * .8 || !/^\*+$/u.test(item.text.trim()))
      .sort((a, b) => a.x - b.x)
    if (!sorted.length) continue
    const leftNumber = sorted.length > 1 && sceneNumber.test(sorted[0].text.trim()) && scenePrefix.test(joinItems(sorted.slice(1)))
    const body = leftNumber ? sorted.slice(1) : sorted
    const last = body[body.length - 1]
    const bodyText = joinItems(body)
    const rightNumber = body.length > 1 && scenePrefix.test(bodyText) && sceneNumber.test(last.text.trim())
      && (last.x > width * .8 || (leftNumber && last.text.trim() === sorted[0].text.trim()))
    const text = rightNumber ? joinItems(body.slice(0, -1)) : bodyText
    if (!text || (sceneNumber.test(text) && (row.y > height * .88 || row.y < height * .12))) continue
    lines.push({ text, x: body[0].x, y: row.y })
  }
  return lines
}

export function screenplayFromPdfLines(pages: PdfLine[][]) {
  const blocks: Block[] = []
  const allLines = pages.flat()
  const headingLeft = allLines.reduce((margin, line) => scenePrefix.test(line.text) ? Math.min(margin, line.x) : margin, Infinity)
  const left = Number.isFinite(headingLeft) ? headingLeft : allLines.reduce((margin, line) => Math.min(margin, line.x), Infinity)
  const nonempty = pages.map((page) => page.filter(({ text, x }) => x >= left - 20 || !sceneNumber.test(text))).filter((page) => page.length)
  let inDialogue = false
  for (const [pageIndex, page] of nonempty.entries()) {
    let previous: PdfLine | undefined
    for (const [index, line] of page.entries()) {
      const { text, x, y } = line
      const nextOnPage = page[index + 1]
      const next = nextOnPage ?? nonempty[pageIndex + 1]?.[0]
      const indent = x - left
      const gap = previous ? previous.y - y : Infinity
      let kind: ElementKind = 'action'
      if (scenePrefix.test(text)) kind = 'scene'
      else if (transition.test(text)) kind = 'transition'
      else if (indent > 115 && next && next.x < x - 15 && (nextOnPage ? y - next.y < 25 : next.x - left > 28)
        && /\p{Lu}/u.test(text) && text === text.toUpperCase()) kind = 'character'
      else if (inDialogue && (!previous || gap < 24) && indent > 28) kind = text.startsWith('(') ? 'parenthetical' : 'dialogue'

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
