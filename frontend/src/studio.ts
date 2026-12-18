import { normalizeBlocks, untitledScreenplay, type Block, type Project, type SceneNote, type TitleField } from './screenplay'
import { filmCrafts, type CraftAssignment } from './crafts'

export type PageSettings = {
  paper: 'letter' | 'a4'
  left: number
  right: number
  top: number
  bottom: number
  fontSize: number
  lineSpacing: number
  pageNumbers: boolean
  titlePage: boolean
}

export const defaultPageSettings: PageSettings = {
  paper: 'letter', left: 1.5, right: 1, top: 1, bottom: 1, fontSize: 12, lineSpacing: 1.1, pageNumbers: true, titlePage: false,
}

export type PageAnchor = { blockId: string; offset: number }
export type PageLock = { page: number; anchor: PageAnchor }
export type Draft = {
  id: string
  name: string
  savedAt: number
  title: string
  blocks: Block[]
  titlePage: TitleField[]
  notes: string
  sceneNotes: Record<string, SceneNote>
  layout: PageSettings
  locks: PageLock[]
}
export const revisionColors = ['Blue', 'Pink', 'Yellow', 'Green', 'Goldenrod'] as const
export type Revision = { draftId: string; color: (typeof revisionColors)[number] }
export type Shot = { id: string; sceneId: string; number: string; framing: string; description: string }
export type ShootDay = { id: string; date: string; title: string; callTime: string; location: string; contact: string; notes: string; sceneIds: string[] }
export type BudgetItem = { id: string; category: string; description: string; planned: number; actual: number }
export const currencies = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'] as const
export type Currency = (typeof currencies)[number]
export type Production = {
  shots: Shot[]
  days: ShootDay[]
  budget: BudgetItem[]
  currency: Currency
  cast: Record<string, string>
  locations: Record<string, string>
  crafts?: CraftAssignment[]
}
export type Studio = { layout: PageSettings; drafts: Draft[]; locks: PageLock[]; revision?: Revision; production: Production }

export const titlePageFields = ['Credit', 'Author', 'Source', 'Draft Date', 'Contact', 'Copyright', 'Notes'] as const
export const emptyStudio: Studio = {
  layout: defaultPageSettings, drafts: [], locks: [],
  production: { shots: [], days: [], budget: [], currency: 'INR', cast: {}, locations: {} },
}
export const getStudio = (project: Project) => project.studio ?? emptyStudio

export function titleField(fields: TitleField[], key: string) {
  const normalized = key.toLowerCase()
  return fields.filter((field) => field.key.toLowerCase() === normalized).map(({ value }) => value).filter(Boolean).join('\n')
}

export function setTitleField(fields: TitleField[], key: string, value: string) {
  const rest = fields.filter((field) => field.key.toLowerCase() !== key.toLowerCase())
  return value ? [...rest, { key, value }] : rest
}

export function makeDraft(project: Project, name: string): Draft {
  const { title, blocks, titlePage, notes, sceneNotes } = project
  const { layout, locks } = getStudio(project)
  return { id: crypto.randomUUID(), name, savedAt: Date.now(), title, blocks, titlePage, notes, sceneNotes, layout, locks }
}

export function restoreDraft(project: Project, draft: Draft): Project {
  const studio = getStudio(project)
  const { title, blocks, titlePage, notes, sceneNotes, layout, locks } = draft
  return {
    ...project, title: title.trim() ? title : untitledScreenplay, blocks: normalizeBlocks(blocks), titlePage, notes, sceneNotes,
    studio: { ...studio, layout, locks, revision: undefined, drafts: [makeDraft(project, 'Before restore'), ...studio.drafts] },
  }
}

export function compareDraft(draft: Draft, current: Block[]) {
  const previous = new Map(draft.blocks.filter(({ id }) => id).map((block) => [block.id, block]))
  const present = new Set(current.map((block) => block.id))
  const changes: { type: 'Added' | 'Edited' | 'Removed'; before?: Block; after?: Block }[] = []
  for (const block of current) {
    const earlier = previous.get(block.id)
    if (!earlier) changes.push({ type: 'Added', after: block })
    else if (earlier.kind !== block.kind || earlier.text !== block.text) changes.push({ type: 'Edited', before: earlier, after: block })
  }
  for (const block of draft.blocks) {
    if (!block.id || !present.has(block.id)) changes.push({ type: 'Removed', before: block })
  }
  return changes
}

export const maxBudgetAmount = 1_000_000_000
const maxBudgetCents = maxBudgetAmount * 100

export function moneyFromInput(value: string) {
  const amount = Number(value)
  if (!value.trim() || !Number.isFinite(amount) || amount < 0 || amount > maxBudgetAmount) return null
  return Math.round(amount * 100)
}

export function formatMoney(value: number, currency: Currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value / 100)
}

export function budgetTotals(items: BudgetItem[]) {
  return items.reduce((total, item) => ({
    planned: total.planned + item.planned, actual: total.actual + item.actual,
  }), { planned: 0, actual: 0 })
}

export type ProductionScene = { id: string; number: number; heading: string; location: string; characters: string[] }

export function castAndLocations(scenes: ProductionScene[]) {
  const people = new Map<string, number>()
  const places = new Map<string, number>()
  for (const { characters, location } of scenes) {
    for (const name of new Set(characters)) people.set(name, (people.get(name) ?? 0) + 1)
    if (location) places.set(location, (places.get(location) ?? 0) + 1)
  }
  return { people, places }
}

export function callSheetContent(day: ShootDay, scenes: ProductionScene[], production: Production) {
  const selected = day.sceneIds.map((id) => scenes.find((scene) => scene.id === id))
  const names = [...new Set(selected.flatMap((scene) => scene?.characters ?? []))]
  const sceneLines = selected.flatMap((scene) => {
    if (!scene) return ['Removed screenplay scene']
    const shots = production.shots.filter((shot) => shot.sceneId === scene.id)
    return [
      `${scene.number}. ${scene.heading}${production.locations[scene.location] ? ` — ${production.locations[scene.location]}` : ''}`,
      ...shots.map((shot) => `   Shot ${shot.number} · ${shot.framing} · ${shot.description}`),
    ]
  })
  const details = [
    { label: 'Crew call', value: day.callTime || 'To be confirmed' },
    { label: 'Meet at', value: day.location || 'To be confirmed' },
  ]
  if (day.contact) details.push({ label: 'Production contact', value: day.contact })
  return {
    details,
    sceneLines,
    cast: names.map((name) => production.cast[name] ? `${name} — ${production.cast[name]}` : name),
  }
}

export function callSheet(title: string, day: ShootDay, scenes: ProductionScene[], production: Production) {
  const { details, sceneLines, cast } = callSheetContent(day, scenes, production)
  return [
    title.toUpperCase(), 'CALL SHEET', `${day.title} · ${day.date}`, '',
    ...details.map(({ label, value }) => `${label}: ${value}`),
    '', 'SCENES AND SHOTS', ...(sceneLines.length ? sceneLines : ['No scenes scheduled.']),
    '', 'CAST', ...(cast.length ? cast : ['No speaking roles scheduled.']),
    ...(day.notes ? ['', 'NOTES', day.notes] : []), '',
  ].join('\n')
}

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const string = (value: unknown): value is string => typeof value === 'string'
const fields = (value: unknown, keys: string[]) => object(value) && keys.every((key) => string(value[key]))
const list = (value: unknown, item: (entry: unknown) => boolean) => Array.isArray(value) && value.every(item)
const range = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max

function validLayout(value: unknown) {
  return object(value) && (value.paper === 'letter' || value.paper === 'a4')
    && ['left', 'right', 'top', 'bottom'].every((key) => range(value[key], 0.5, 2))
    && range(value.fontSize, 10, 16) && range(value.lineSpacing, 1, 1.6)
    && typeof value.pageNumbers === 'boolean' && typeof value.titlePage === 'boolean'
}

function validLocks(value: unknown) {
  return Array.isArray(value) && value.every((lock, index) => object(lock) && lock.page === index + 1 &&
    object(lock.anchor) && string(lock.anchor.blockId) && typeof lock.anchor.offset === 'number' &&
    Number.isSafeInteger(lock.anchor.offset) && lock.anchor.offset >= 0)
}

export function isStudio(value: unknown, validBlock: (entry: unknown) => boolean, validNotes: (value: unknown) => boolean): value is Studio {
  if (!object(value) || !validLayout(value.layout) || !validLocks(value.locks) || !object(value.production)) return false
  const { production } = value
  const stringMap = (map: unknown) => object(map) && Object.values(map).every(string)
  return list(value.drafts, (draft) => object(draft) && fields(draft, ['id', 'name', 'title', 'notes'])
    && range(draft.savedAt, 0, Number.MAX_SAFE_INTEGER) && list(draft.blocks, validBlock)
    && list(draft.titlePage, (field) => fields(field, ['key', 'value'])) && validNotes(draft.sceneNotes)
    && validLayout(draft.layout) && validLocks(draft.locks))
    && (value.revision === undefined || (object(value.revision) && string(value.revision.draftId)
      && revisionColors.some((color) => color === (value.revision as Record<string, unknown>).color)))
    && currencies.some((currency) => currency === production.currency) && stringMap(production.cast) && stringMap(production.locations)
    && (production.crafts === undefined || list(production.crafts, (entry) => object(entry)
      && fields(entry, ['id', 'name', 'role', 'notes']) && filmCrafts.some(({ id }) => id === entry.craftId)))
    && list(production.shots, (shot) => fields(shot, ['id', 'sceneId', 'number', 'framing', 'description']))
    && list(production.days, (day) => object(day) && fields(day, ['id', 'date', 'title', 'callTime', 'location', 'contact', 'notes']) && list(day.sceneIds, string))
    && list(production.budget, (item) => object(item) && fields(item, ['id', 'category', 'description'])
      && range(item.planned, 0, maxBudgetCents) && range(item.actual, 0, maxBudgetCents))
}
