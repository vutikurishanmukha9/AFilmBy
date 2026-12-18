import { makeProject, type Block, type ElementKind, type Project, type TitleField } from './screenplay'
import { titlePageFields, titleField, getStudio } from './studio'

const paragraphTypes: Partial<Record<ElementKind, string>> = {
  scene: 'Scene Heading', action: 'Action', character: 'Character', dialogue: 'Dialogue',
  parenthetical: 'Parenthetical', transition: 'Transition', shot: 'Shot',
}
const blockKinds = new Map(Object.entries(paragraphTypes).map(([kind, type]) => [type.toLowerCase(), kind as ElementKind]))
const byline = /\bby$/iu
const labeledField = (line: string) => titlePageFields.find((field) => line.toLowerCase().startsWith(`${field.toLowerCase()}:`))
const escapeXml = (text: string) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/gu, '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

export function toFdx(project: Project) {
  let pageBreak = false
  const paragraphs: string[] = []
  function paragraph(type: string, text: string) {
    paragraphs.push(`<Paragraph Type="${type}"${pageBreak ? ' StartsNewPage="Yes"' : ''}><Text>${escapeXml(text)}</Text></Paragraph>`)
    pageBreak = false
  }
  for (const block of project.blocks) {
    if (block.kind === 'pageBreak') {
      if (pageBreak) paragraph('General', '')
      pageBreak = true
    } else if (block.text.trim()) paragraph(paragraphTypes[block.kind] ?? 'Action', block.text)
  }
  if (pageBreak) paragraph('General', '')
  if (!paragraphs.length) paragraph('Scene Heading', '')
  const author = titleField(project.titlePage, 'Author')
  const credit = titleField(project.titlePage, 'Credit') || (author ? 'Written by' : '')
  const formattedCredit = credit && (byline.test(credit) && !labeledField(credit) ? credit : `Credit: ${credit}`)
  const formattedAuthor = author && (byline.test(author) || labeledField(author) ? `Author: ${author}` : author)
  const titleParagraphs = [project.title, formattedCredit, formattedAuthor, ...titlePageFields.slice(2).flatMap((field) => {
    const value = titleField(project.titlePage, field)
    return value ? [`${field}: ${value}`] : []
  })].filter(Boolean).map((text) => `<Paragraph Alignment="Center"><Text>${escapeXml(text)}</Text></Paragraph>`)
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<FinalDraft DocumentType="Script" Template="No" Version="3">\n<Content>\n${paragraphs.join('\n')}\n</Content>\n<TitlePage><Content>\n${titleParagraphs.join('\n')}\n</Content></TitlePage>\n</FinalDraft>\n`
}

const paragraphText = (element: Element) => Array.from(element.children)
  .filter((child) => child.localName === 'Text')
  .map((child) => child.textContent ?? '').join('')

export function fromFdx(source: string, filename: string) {
  if (/<!DOCTYPE\s/iu.test(source)) throw new Error('FDX documents with external definitions cannot be opened.')
  const document = new DOMParser().parseFromString(source, 'application/xml')
  const draft = document.documentElement
  const content = Array.from(draft.children).find(({ localName }) => localName === 'Content')
  if (draft.localName !== 'FinalDraft' || !content || document.querySelector('parsererror')) {
    throw new Error('This file is not a valid Final Draft screenplay.')
  }
  const paragraphs = content.querySelectorAll('Paragraph')
  const blocks: Block[] = []
  for (const paragraph of paragraphs) {
    if (paragraph.closest('ScriptNote')) continue
    if (paragraph.getAttribute('StartsNewPage')?.toLowerCase() === 'yes') blocks.push({ kind: 'pageBreak', text: '' })
    const text = paragraphText(paragraph)
    if (text.trim()) blocks.push({ kind: blockKinds.get((paragraph.getAttribute('Type') ?? '').toLowerCase()) ?? 'action', text })
  }
  const lines = Array.from(draft.querySelectorAll('TitlePage Content Paragraph'), paragraphText).map((line) => line.trim()).filter(Boolean)
  const hasTitlePage = lines.length > 0
  const title = lines.shift() || filename
  const fields: TitleField[] = []
  for (const line of lines) {
    const key = labeledField(line)
    if (key) fields.push({ key, value: line.slice(key.length + 1).trim() })
    else if (byline.test(line)) fields.push({ key: 'Credit', value: line })
    else if (fields.at(-1)?.key === 'Credit') fields.push({ key: 'Author', value: line })
    else if (!fields.some((field) => field.key === 'Author')) fields.push({ key: 'Author', value: line })
    else fields.push({ key: 'Notes', value: line })
  }
  const titlePage = titlePageFields.flatMap((key) => {
    const value = titleField(fields, key)
    return value ? [{ key, value }] : []
  })
  const project = { ...makeProject(title, 'Feature film', blocks), titlePage }
  const studio = getStudio(project)
  return hasTitlePage ? { ...project, studio: { ...studio, layout: { ...studio.layout, titlePage: true } } } : project
}
