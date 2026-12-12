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
export const scenePrefix = /^(?:(?:INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?))(?=\s|$)/iu
const shotCue = /^(?:CLOSE ON|CLOSE[- ]UP|WIDE SHOT|ANGLE ON|INSERT|POV|REVERSE ANGLE):/iu

export function makeProject(title: string, template: Template = 'Feature film', blocks: Block[] = []): Project {
  return { version: 1, id: crypto.randomUUID(), title, template, updatedAt: Date.now(), blocks: blocks.length ? blocks : [{ kind: 'scene', text: '', id: crypto.randomUUID() }], titlePage: [], notes: '', sceneNotes: {} }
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
  const prefix = heading.match(scenePrefix)?.[0]
  const description = heading.replace(/^\.?(?:INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?)\s+/iu, '').replace(/\s+#.*#$/u, '')
  const separator = description.match(/\s+[-–—]\s+(?=[^-–—]+$)/u)
  const location = separator?.index === undefined ? description : description.slice(0, separator.index)
  const time = separator?.index === undefined ? '' : description.slice(separator.index + separator[0].length)
  return { prefix, location: location.trim(), time: time.trim() }
}

export function parseFountain(source: string) {
  const lines = source.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n').split('\n')
  const titlePage: TitleField[] = []
  const knownFirstField = /^(?:title|credit|authors?|source|draft date|contact|copyright|notes):/iu
  let offset = 0
  if (knownFirstField.test(lines[0] ?? '')) {
    while (offset < lines.length && lines[offset]) {
      const field = /^([^:\s][^:]*):[ \t]*(.*)$/u.exec(lines[offset])
      const previous = titlePage.at(-1)
      if (field) titlePage.push({ key: field[1], value: field[2] })
      else if (previous && /^(?:\t| {3})/u.test(lines[offset])) {
        previous.value = [previous.value, lines[offset].trim()].filter(Boolean).join('\n')
      } else break
      offset += 1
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

    if (line.startsWith('!')) {
      text = line.slice(1)
      if (shotCue.test(text)) kind = 'shot'
    } else if (/^={3,}$/u.test(line)) {
      kind = 'pageBreak'
      text = ''
    } else if ((start && !following && scenePrefix.test(line)) || /^\.[^.\s]/u.test(line)) {
      kind = 'scene'
      text = line.replace(/^\./u, '')
    } else if (/^>(?!.*<\s*$)/u.test(line) || (start && !following && (/^[^a-z]+TO:$/u.test(line) || /^FADE (?:IN:|OUT\.?$)/u.test(line)))) {
      kind = 'transition'
      text = line.replace(/^>\s*/u, '')
    } else if (start && following && (line.startsWith('@') || (/\p{Lu}/u.test(line) && line === line.toUpperCase() && !/^[#=~>/*[]/u.test(line)))) {
      kind = 'character'
      text = line.replace(/^@/u, '')
    } else if (inSpeech) {
      kind = /^\(.*\)$/u.test(line) ? 'parenthetical' : 'dialogue'
    }

    inSpeech = kind === 'character' || kind === 'parenthetical' || kind === 'dialogue'
    blocks.push({ kind, text, ...(kind === 'scene' ? { id: crypto.randomUUID() } : {}) })
  }
  return { title: titlePage.find(({ key }) => key.toLowerCase() === 'title')?.value.replace(/\n/gu, ' '), titlePage, blocks }
}

function fountainLine({ kind, text }: Block) {
  switch (kind) {
    case 'scene': return scenePrefix.test(text) ? text : `.${text}`
    case 'character': return /\p{Lu}/u.test(text) && text === text.toUpperCase() && !text.startsWith('@') ? text : `@${text}`
    case 'parenthetical': return /^\(.*\)$/u.test(text) ? text : `(${text})`
    case 'transition': return `> ${text}`
    case 'shot': return `!${text}`
    case 'pageBreak': return '==='
    case 'action': return scenePrefix.test(text) || /^[.@!>]/u.test(text) || /^={3,}$/u.test(text) || /^FADE (?:IN|OUT)/u.test(text) || /^[^a-z]+TO:$/u.test(text) ? `!${text}` : text
    default: return text
  }
}

export function toFountain(project: Project) {
  const title = [`Title: ${project.title.replace(/\s+/gu, ' ')}`, ...project.titlePage
    .filter(({ key }) => key.toLowerCase() !== 'title')
    .map(({ key, value }) => value.includes('\n') ? `${key}:\n   ${value.replace(/\n/gu, '\n   ')}` : `${key}: ${value}`)]
  let body = ''
  let inSpeech = false
  for (const block of project.blocks) {
    if (!block.text.trim() && block.kind !== 'pageBreak') continue
    const continuation = block.kind === 'dialogue' || block.kind === 'parenthetical'
    if (body) body += continuation && inSpeech ? '\n' : '\n\n'
    body += fountainLine(block)
    inSpeech = continuation || block.kind === 'character'
  }
  return `${title.join('\n')}\n\n${body}\n`
}

export function toPlainText(project: Project) {
  const offsets = { character: 24, dialogue: 10, parenthetical: 16, transition: 49 }
  return project.blocks.filter(({ text, kind }) => text.trim() || kind === 'pageBreak').map(({ kind, text }) => {
    if (kind === 'pageBreak') return '\f'
    const prefix = kind in offsets ? ' '.repeat(offsets[kind as keyof typeof offsets]) : ''
    return `${prefix}${text}${kind === 'character' || kind === 'parenthetical' ? '' : '\n'}`
  }).join('\n')
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

export function isProject(value: unknown): value is Project {
  return record(value) && value.version === 1 && typeof value.id === 'string' && typeof value.title === 'string'
    && templates.some((template) => template === value.template) && typeof value.updatedAt === 'number'
    && typeof value.notes === 'string' && Array.isArray(value.blocks) && value.blocks.every((block) =>
      record(block) && elements.some(({ kind }) => kind === block.kind) && typeof block.text === 'string' && (block.id === undefined || typeof block.id === 'string'))
    && Array.isArray(value.titlePage) && value.titlePage.every((field) => record(field) && typeof field.key === 'string' && typeof field.value === 'string')
    && record(value.sceneNotes) && Object.values(value.sceneNotes).every((note) =>
      record(note) && typeof note.text === 'string' && sceneStatuses.some((status) => status === note.status))
}

export function parseWorkspace(raw: string) {
  const value: unknown = JSON.parse(raw)
  if (!record(value) || value.version !== 1 || !Array.isArray(value.projects) || !value.projects.every(isProject)
    || !value.projects.some(({ id }) => id === value.activeId) || typeof value.activeId !== 'string'
    || (value.theme !== 'light' && value.theme !== 'dark') || typeof value.zoom !== 'number' || value.zoom < 50 || value.zoom > 200) {
    throw new Error('This workspace file is invalid or uses an unsupported version.')
  }
  return { version: 1, projects: value.projects, activeId: value.activeId, theme: value.theme, zoom: value.zoom } satisfies Workspace
}
