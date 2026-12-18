import { isStudio, type Studio } from './studio'

export const elements = [
  { kind: 'scene', label: 'Scene heading', shortcut: '1' },
  { kind: 'action', label: 'Action', shortcut: '2' },
  { kind: 'character', label: 'Character', shortcut: '3' },
  { kind: 'dialogue', label: 'Dialogue', shortcut: '4' },
  { kind: 'parenthetical', label: 'Parenthetical', shortcut: '5' },
  { kind: 'transition', label: 'Transition', shortcut: '6' },
  { kind: 'shot', label: 'Shot', shortcut: '7' },
  { kind: 'pageBreak', label: 'Page break', shortcut: '' },
] as const

export type ElementKind = (typeof elements)[number]['kind']
export type Block = { kind: ElementKind; text: string; id?: string }
export type SceneNote = { text: string; status: SceneStatus }
export type SceneStatus = 'Draft' | 'In progress' | 'Complete'
export type TitleField = { key: string; value: string }
export type Template = 'Feature film' | 'Short film' | 'Individual scene' | 'TV episode' | 'Web series' | 'Shooting script'
export type Project = {
  version: 1
  id: string
  title: string
  template: Template
  updatedAt: number
  blocks: Block[]
  titlePage: TitleField[]
  notes: string
  sceneNotes: Record<string, SceneNote>
  studio?: Studio
}

export type Workspace = {
  version: 1
  activeId: string
  projects: Project[]
  theme: 'light' | 'dark'
  zoom: number
}

export const templates: Template[] = ['Feature film', 'Short film', 'Individual scene', 'TV episode', 'Web series', 'Shooting script']
export const sceneStatuses: SceneStatus[] = ['Draft', 'In progress', 'Complete']
export const defaultSceneNote: SceneNote = { text: '', status: 'Draft' }
export const untitledScreenplay = 'Untitled Screenplay'
export const scenePrefix = /^(?:(?:INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?))(?=\s|$)/iu
const shotNote = '[[A FILM BY: shot]]'
const transitionCue = /^(?:[A-Z][A-Z0-9 .’'()&/-]* TO:|FADE IN:|FADE OUT[.:]?)$/u
const isSpeech = (kind?: ElementKind) => kind === 'dialogue' || kind === 'parenthetical'
const isCharacterCue = (text: string) => /\p{Lu}/u.test(text) && text === text.toUpperCase() && !/^[#=~>/*!@.\[]/u.test(text)

export function makeProject(title: string, template: Template = 'Feature film', blocks: Block[] = []): Project {
  return { version: 1, id: crypto.randomUUID(), title, template, updatedAt: Date.now(), blocks: identifyBlocks(blocks.length ? blocks : [{ kind: 'scene', text: '' }]), titlePage: [], notes: '', sceneNotes: {} }
}

export function identifyBlocks(blocks: Block[]) {
  const seen = new Set<string>()
  return blocks.map((block) => {
    const id = block.id && !seen.has(block.id) ? block.id : crypto.randomUUID()
    seen.add(id)
    return id === block.id ? block : { ...block, id }
  })
}

export function normalizeProject(project: Project) {
  const { studio } = project
  return {
    ...project,
    title: project.title.trim() ? project.title : untitledScreenplay,
    blocks: normalizeBlocks(project.blocks),
    ...(studio && { studio: { ...studio, drafts: studio.drafts.map((draft) => ({ ...draft, blocks: normalizeBlocks(draft.blocks) })) } }),
  }
}

export function normalizeBlocks(blocks: Block[]) {
  return identifyBlocks(blocks.length ? repairPageBreakText(blocks) : [{ kind: 'action', text: '' }])
}

export function newWorkspace(): Workspace {
  const project = makeProject('The Last Train', 'Short film', [
    { kind: 'transition', text: 'FADE IN:' },
    { kind: 'scene', id: 'station', text: 'INT. RAILWAY STATION – NIGHT' },
    { kind: 'action', text: 'An empty platform. A clock above the ticket window reads 11:47. Its second hand is still.' },
    { kind: 'action', text: 'RAVI, early thirties, sits with a small suitcase between his feet. In his hand, a ticket he has folded and unfolded too many times.' },
    { kind: 'action', text: 'A woman steps out of the shadows at the far end of the platform. MEERA. She carries nothing.' },
    { kind: 'character', text: 'MEERA' },
    { kind: 'dialogue', text: 'You came.' },
    { kind: 'character', text: 'RAVI' },
    { kind: 'parenthetical', text: '(still looking at the tracks)' },
    { kind: 'dialogue', text: 'I always come.' },
    { kind: 'action', text: 'She takes the seat beside him. Neither of them looks at the other.' },
    { kind: 'action', text: 'Somewhere down the line, a train sounds its horn.' },
    { kind: 'scene', id: 'street', text: 'EXT. CITY STREET – MORNING' },
    { kind: 'action', text: 'Rain has left the city looking freshly painted. A shopkeeper sweeps the water out of his doorway.' },
    { kind: 'action', text: 'Meera crosses the street holding a photograph face down in her palm.' },
    { kind: 'scene', id: 'apartment', text: 'INT. APARTMENT – DAY' },
    { kind: 'action', text: 'A half-packed room. Ravi lifts a record from its sleeve and holds it up to the light.' },
    { kind: 'character', text: 'RAVI' },
    { kind: 'dialogue', text: 'Did you leave anything for me?' },
    { kind: 'scene', id: 'beach', text: 'EXT. BEACH – EVENING' },
    { kind: 'action', text: 'The last light lifts off the water. Two sets of footprints lead toward the tide.' },
    { kind: 'transition', text: 'FADE OUT.' },
  ])
  project.sceneNotes.station = { status: 'Draft', text: '' }
  return { version: 1, activeId: project.id, projects: [project], theme: 'light', zoom: 100 }
}

export function words(text: string) {
  return text.trim() ? text.trim().split(/\s+/u).length : 0
}

export function sceneLabel(heading: string) {
  const text = heading.trim()
  const prefix = text.match(scenePrefix)?.[0]
  const description = text.slice(prefix?.length ?? 0).replace(/\s+#.*#$/u, '').trim()
  const separator = description.match(/\s+[-–—]\s+(?=[^-–—]+$)/u)
  const location = separator?.index === undefined ? description : description.slice(0, separator.index)
  const time = separator?.index === undefined ? '' : description.slice(separator.index + separator[0].length)
  return { prefix, location: location.trim(), time: time.trim() }
}

export function characterName(name: string) {
  return name.replace(/(?:\s*\([^()]*\))+\s*\^?$/u, '').trim().replace(/\s*\^$/u, '').toUpperCase()
}

export function speakingCharacters(blocks: Block[]) {
  return [...new Set(blocks.filter((block) => block.kind === 'character').map((block) => characterName(block.text)).filter(Boolean))]
}

export function parseFountain(source: string) {
  const lines = source.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n').split('\n')
  const titlePage: TitleField[] = []
  const knownFirstField = /^(?:title|credit|authors?|source|draft date|contact|copyright|notes):/iu
  const continuation = /^(?:\t| {3})/u
  let offset = 0
  if (knownFirstField.test(lines[0] ?? '')) {
    while (offset < lines.length) {
      const field = /^([^:\s][^:]*):[ \t]*(.*)$/u.exec(lines[offset])
      if (!field) break
      offset += 1
      const value = field[2] ? [field[2]] : []
      let pendingBlanks = 0
      while (continuation.test(lines[offset] ?? '')) {
        const line = lines[offset].trim()
        offset += 1
        if (!line) {
          pendingBlanks += 1
          continue
        }
        while (pendingBlanks > 0) {
          value.push('')
          pendingBlanks -= 1
        }
        value.push(line)
      }
      offset -= pendingBlanks
      titlePage.push({ key: field[1], value: value.join('\n') })
    }
  }

  const blocks: Block[] = []
  let inSpeech = false
  for (let index = offset; index < lines.length; index += 1) {
    const line = lines[index].trim()
    if (!line) {
      inSpeech = false
      continue
    }
    const start = index === offset || !lines[index - 1]?.trim()
    const following = lines[index + 1]?.trim()
    let kind: ElementKind = 'action'
    let text = line

    if (inSpeech) {
      kind = /^\(.*\)$/u.test(line) ? 'parenthetical' : 'dialogue'
    } else if (line === shotNote && following?.startsWith('!') && following.length > 1) {
      kind = 'shot'
      text = following.slice(1)
      index += 1
    } else if (line.startsWith('!')) {
      text = line.slice(1)
    } else if (/^={3,}$/u.test(line)) {
      kind = 'pageBreak'
      text = ''
    } else if ((start && scenePrefix.test(line)) || /^\.[^.\s]/u.test(line)) {
      kind = 'scene'
      text = line.replace(/^\./u, '')
    } else if (/^>(?!.*<\s*$)/u.test(line) || (start && !following && transitionCue.test(line))) {
      kind = 'transition'
      text = line.replace(/^>\s*/u, '')
    } else if (start && (line.startsWith('@') || (following && isCharacterCue(line)))) {
      kind = 'character'
      text = line.replace(/^@/u, '')
    }

    inSpeech = kind === 'character' || isSpeech(kind)
    blocks.push({ kind, text, ...(kind === 'scene' ? { id: crypto.randomUUID() } : {}) })
  }
  return { title: titlePage.find(({ key }) => key.toLowerCase() === 'title')?.value.replace(/\n/gu, ' '), titlePage, blocks }
}

function fountainLine({ kind, text }: Block, next?: ElementKind) {
  switch (kind) {
    case 'scene': return scenePrefix.test(text) ? text : `.${text}`
    case 'character': return isSpeech(next) && isCharacterCue(text) ? text : `@${text}`
    case 'parenthetical': return /^\(.*\)$/u.test(text) ? text : `(${text})`
    case 'transition': return `> ${text}`
    case 'shot': return `${shotNote}\n!${text}`
    case 'pageBreak': return '==='
    case 'action': return scenePrefix.test(text) || /^[.@!>]/u.test(text) || /^={3,}$/u.test(text) || text === shotNote || transitionCue.test(text) ? `!${text}` : text
    default: return text
  }
}

export function toFountain(project: Project) {
  const title = [`Title: ${project.title.replace(/\s+/gu, ' ')}`, ...project.titlePage
    .filter(({ key }) => key.toLowerCase() !== 'title')
    .map(({ key, value }) => {
      const text = value.replace(/\r\n?/gu, '\n').trimEnd()
      return text.includes('\n') ? `${key}:\n   ${text.replace(/\n/gu, '\n   ')}` : `${key}: ${text}`
    })]
  const body = formatBlocks(project, fountainLine)
  return `${title.join('\n')}\n\n${body}\n`
}

export function toPlainText(project: Project) {
  const offsets: Partial<Record<ElementKind, number>> = { character: 24, dialogue: 10, parenthetical: 16, transition: 49 }
  const uppercase: ElementKind[] = ['scene', 'character', 'transition', 'shot']
  return formatBlocks(project, ({ kind, text }) => {
    if (kind === 'pageBreak') return '\f'
    return ' '.repeat(offsets[kind] ?? 0) + (uppercase.includes(kind) ? text.toUpperCase() : text)
  })
}

function formatBlocks(project: Project, format: (block: Block, next?: ElementKind) => string) {
  const blocks = repairPageBreakText(project.blocks).filter(({ text, kind }) => text.trim() || kind === 'pageBreak')
  return blocks.map((block, index) => {
    const previous = blocks[index - 1]?.kind
    const sameSpeech = isSpeech(block.kind) && (previous === 'character' || isSpeech(previous))
    return (index === 0 ? '' : sameSpeech ? '\n' : '\n\n') + format(block, blocks[index + 1]?.kind)
  }).join('')
}

function repairPageBreakText(blocks: Block[]) {
  if (!blocks.some(({ kind, text }) => kind === 'pageBreak' && text)) return blocks
  return blocks.flatMap((block): Block[] => {
    if (block.kind !== 'pageBreak' || !block.text) return [block]
    return [{ ...block, text: '' }, { kind: 'action', text: block.text }]
  })
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const isBlock = (block: unknown) => record(block) && elements.some(({ kind }) => kind === block.kind)
  && typeof block.text === 'string' && (block.id === undefined || typeof block.id === 'string')
const validNotes = (notes: unknown) => record(notes) && Object.values(notes).every((note) =>
  record(note) && typeof note.text === 'string' && sceneStatuses.some((status) => status === note.status))

export function isProject(value: unknown): value is Project {
  return record(value) && value.version === 1 && typeof value.id === 'string' && typeof value.title === 'string'
    && templates.some((template) => template === value.template) && typeof value.updatedAt === 'number'
    && typeof value.notes === 'string' && Array.isArray(value.blocks) && value.blocks.every(isBlock)
    && Array.isArray(value.titlePage) && value.titlePage.every((field) => record(field) && typeof field.key === 'string' && typeof field.value === 'string')
    && validNotes(value.sceneNotes) && (value.studio === undefined || isStudio(value.studio, isBlock, validNotes))
}

export function parseWorkspace(raw: string) {
  const value: unknown = JSON.parse(raw)
  if (!record(value) || value.version !== 1 || !Array.isArray(value.projects) || !value.projects.every(isProject)
    || !value.projects.some(({ id }) => id === value.activeId) || typeof value.activeId !== 'string'
    || (value.theme !== 'light' && value.theme !== 'dark') || typeof value.zoom !== 'number' || value.zoom < 50 || value.zoom > 200) {
    throw new Error('This workspace file is invalid or uses an unsupported version.')
  }
  return { version: 1, projects: value.projects.map(normalizeProject), activeId: value.activeId, theme: value.theme, zoom: value.zoom } satisfies Workspace
}
