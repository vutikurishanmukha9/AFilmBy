import type { Block, ElementKind } from './screenplay'
import type { PageAnchor, PageLock, PageSettings } from './studio'

export const screenplayFonts = '"Courier Prime", "Noto Sans Telugu", "Noto Sans Devanagari", "Courier New", monospace'
const inch = 96
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const uppercase: ElementKind[] = ['scene', 'character', 'transition', 'shot']
const speech = ['dialogue', 'parenthetical']
const continuesSpeech = (kind: ElementKind, previous?: ElementKind) => speech.includes(kind)
  && (previous === 'character' || (previous !== undefined && speech.includes(previous)))

export type Measure = (text: string, kind: ElementKind) => number
export type PageLine = { text: string; kind: ElementKind; blockId: string; left: number; width: number }
export type ScriptPage = { label: string; start?: PageAnchor; lines: PageLine[]; omitted?: boolean }

export function pageDimensions(settings: PageSettings) {
  const width = settings.paper === 'a4' ? 210 * inch / 25.4 : 8.5 * inch
  const height = settings.paper === 'a4' ? 297 * inch / 25.4 : 11 * inch
  const line = settings.fontSize * 4 / 3 * settings.lineSpacing
  return { width, height, line, bodyWidth: width - (settings.left + settings.right) * inch,
    capacity: Math.floor((height - (settings.top + settings.bottom) * inch) / line) }
}

export function elementWidth(kind: ElementKind, bodyWidth: number) {
  const inset = kind === 'character' ? 2.2 : kind === 'parenthetical' ? 1.6 : kind === 'dialogue' ? 1 : 0
  const left = Math.min(inset * inch, bodyWidth * .43)
  const target = kind === 'dialogue' ? 3.5 * inch : kind === 'parenthetical' ? 2.5 * inch : bodyWidth
  return { left, width: Math.min(target, bodyWidth - left) }
}

function wrap(text: string, base: number, width: number, kind: ElementKind, measure: Measure) {
  const display = (raw: string) => uppercase.includes(kind) ? raw.toUpperCase() : raw
  const rows: { text: string; offset: number }[] = []
  let offset = base
  for (const paragraph of text.split('\n')) {
    const indices = Array.from(graphemes.segment(paragraph), ({ index }) => index)
    indices.push(paragraph.length)
    if (!paragraph) rows.push({ text: '', offset })
    for (let cursor = 0; cursor < indices.length - 1;) {
      let low = cursor + 1
      let high = indices.length - 1
      while (low < high) {
        const middle = Math.ceil((low + high) / 2)
        if (measure(display(paragraph.slice(indices[cursor], indices[middle])), kind) <= width) low = middle
        else high = middle - 1
      }
      let end = low
      const next = paragraph.slice(indices[end], indices[end + 1])
      if (end < indices.length - 1 && !/\s/u.test(next)) {
        for (let split = end; split > cursor + 1; split -= 1) {
          if (/\s/u.test(paragraph.slice(indices[split - 1], indices[split]))) {
            end = split
            break
          }
        }
      }
      rows.push({ text: display(paragraph.slice(indices[cursor], indices[end]).trimEnd()), offset: offset + indices[cursor] })
      cursor = end
      while (cursor < indices.length - 1 && /\s/u.test(paragraph.slice(indices[cursor], indices[cursor + 1]))) cursor += 1
    }
    offset += paragraph.length + 1
  }
  return rows
}

function suffix(number: number): string {
  if (number <= 0) return ''
  const index = number - 1
  return suffix(Math.floor(index / 26)) + String.fromCharCode(65 + index % 26)
}

export function paginate(blocks: Block[], settings: PageSettings, measure: Measure, locks: PageLock[] = []) {
  const { bodyWidth, capacity } = pageDimensions(settings)
  const byId = new Map<string, PageLock[]>()
  for (const lock of locks.slice(1)) {
    const entries = byId.get(lock.anchor.blockId) ?? []
    entries.push(lock)
    byId.set(lock.anchor.blockId, entries)
  }
  const pages: ScriptPage[] = []
  let number = 1
  let overflow = 0
  let current: ScriptPage = { label: '1', lines: [] }
  let lastKind: ElementKind | undefined

  function advance(start?: PageAnchor, nextNumber?: number) {
    if (current.lines.length || (!locks.length || overflow === 0)) {
      pages.push({ ...current, omitted: !!locks.length && !current.lines.length })
    }
    if (nextNumber !== undefined) { number = nextNumber; overflow = 0 }
    else if (locks.length) overflow += 1
    else number += 1
    current = { label: `${number}${suffix(overflow)}`, lines: [], start }
  }

  function put(block: Block, id: string, start: number, end: number, dependentLines = 0) {
    if (start === end) return
    const style = elementWidth(block.kind, bodyWidth)
    const rows = wrap(block.text.slice(start, end), start, style.width, block.kind, measure)
    const sameSpeech = continuesSpeech(block.kind, lastKind)
    const required = rows.length + dependentLines
    if (current.lines.length && start === 0 && !sameSpeech) {
      const needed = dependentLines ? Math.min(required, capacity - 1) : 1
      if (current.lines.length + 1 + needed > capacity) advance({ blockId: id, offset: start })
      else current.lines.push({ text: '', kind: block.kind, blockId: '', ...style })
    } else if (current.lines.length && dependentLines && current.lines.length + Math.min(required, capacity) > capacity) {
      advance({ blockId: id, offset: start })
    }
    for (const row of rows) {
      const anchor = { blockId: id, offset: row.offset }
      if (current.lines.length >= capacity) advance(anchor)
      if (!current.lines.length) current.start = anchor
      current.lines.push({ text: row.text, kind: block.kind, blockId: id, ...style })
    }
    lastKind = block.kind
  }

  for (const [index, block] of blocks.entries()) {
    const id = block.id ?? String(index)
    const boundaries = byId.get(id) ?? []
    let start = 0
    for (const lock of boundaries) {
      const offset = Math.max(start, Math.min(lock.anchor.offset, block.text.length))
      if (lock.page <= number) continue
      if (block.kind !== 'pageBreak') put(block, id, start, offset)
      advance({ blockId: id, offset }, lock.page)
      start = offset
    }
    if (block.kind === 'pageBreak') {
      const next = blocks[index + 1]
      advance({ blockId: next?.id ?? id, offset: 0 })
      lastKind = undefined
    } else if (block.text.trim()) {
      let dependentLines = 0
      if (block.kind === 'scene' || block.kind === 'character' || block.kind === 'parenthetical') {
        let previousKind: ElementKind = block.kind
        for (let cursor = index + 1; cursor < blocks.length; cursor += 1) {
          const next = blocks[cursor]
          if (next.kind === 'pageBreak') break
          if (!next.text.trim()) continue
          dependentLines += continuesSpeech(next.kind, previousKind) ? 1 : 2
          previousKind = next.kind
          if (next.kind !== 'character' && next.kind !== 'parenthetical') break
        }
      }
      put(block, id, start, block.text.length, dependentLines)
    }
  }
  if (current.lines.length || !pages.length || (!!locks.length && overflow === 0)) {
    pages.push({ ...current, omitted: !!locks.length && !current.lines.length })
  }
  return pages
}

export function lockPages(pages: ScriptPage[], blocks: Block[]): PageLock[] {
  const last = blocks.at(-1)
  return pages.map((page, index) => ({
    page: index + 1,
    anchor: page.start ?? { blockId: last?.id ?? '', offset: last?.text.length ?? 0 },
  }))
}
