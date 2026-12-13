import { describe, expect, it } from 'vitest'
import { filmCrafts, type CraftAssignment } from './crafts'
import { lockPages, paginate } from './pagination'
import { makeProject, parseWorkspace } from './screenplay'
import { callSheet, compareDraft, defaultPageSettings, getStudio, makeDraft, moneyFromInput, restoreDraft } from './studio'

const monospace = (text: string) => Array.from(text).length * 9.6

describe('script pagination', () => {
  it('inserts lettered overflow and retains original page text and numbering', () => {
    const project = makeProject('Night train', 'Short film', [
      { kind: 'scene', text: 'INT. TRAIN - NIGHT', id: 'train' },
      { kind: 'action', text: 'The train stops.', id: 'stop' },
      { kind: 'pageBreak', text: '' },
      { kind: 'scene', text: 'EXT. TRACKS - NIGHT', id: 'tracks' },
    ])
    const { blocks } = project
    const issued = paginate(blocks, defaultPageSettings, monospace)
    const locks = lockPages(issued, blocks)
    const updated = blocks.map((block) => block.id === 'stop'
      ? { ...block, text: block.text + (' The passengers wait for the lights to come back on.').repeat(68) }
      : block)
    const pages = paginate(updated, defaultPageSettings, monospace, locks)
    expect(pages.map(({ label }) => label)).toEqual(['1', '1A', '2'])
    expect(pages[2].lines[0].text).toBe('EXT. TRACKS - NIGHT')
    expect(paginate(blocks, defaultPageSettings, monospace, locks).map(({ label }) => label)).toEqual(['1', '2'])
  })

  it('maintains the boundary through a paragraph and preserves complex-script graphemes when wrapping', () => {
    const text = 'తెలుగు 👩🏽‍🎬 हिन्दी '.repeat(160)
    const project = makeProject('Mixed script', 'Short film', [{ kind: 'action', text, id: 'speech' }])
    const { blocks } = project
    const pages = paginate(blocks, defaultPageSettings, monospace)
    const locks = lockPages(pages, blocks)
    expect(locks[1].anchor.blockId).toBe('speech')
    expect(locks[1].anchor.offset).toBeGreaterThan(0)
    expect(paginate(blocks, defaultPageSettings, monospace, locks).map((page) => page.lines.map(({ text }) => text))).toEqual(
      pages.map((page) => page.lines.map(({ text }) => text)),
    )
    expect(pages.flatMap((page) => page.lines.map(({ text }) => text)).join('').replace(/\s/gu, '')).toBe(text.replace(/\s/gu, ''))
  })
})

describe('local production project', () => {
  it('converts valid amounts to cents and rejects values that would corrupt the budget', () => {
    expect(moneyFromInput('0')).toBe(0)
    expect(moneyFromInput('75.10')).toBe(7510)
    expect(moneyFromInput('1000000000')).toBe(100_000_000_000)
    for (const value of ['', ' ', 'NaN', 'Infinity', '-0.001', '1000000000.001']) {
      expect(moneyFromInput(value)).toBeNull()
    }
  })

  it('keeps a planned story’s roster separate from an existing screenplay and reads older projects', () => {
    const drafted = makeProject('Railway', 'Feature film', [{ kind: 'scene', text: 'INT. STATION - NIGHT' }])
    const planned = makeProject('The next film')
    const studio = getStudio(planned)
    const firstChoice: CraftAssignment = { id: 'lead', craftId: 'cinematography', name: 'A. Rao', role: 'Director of Photography', notes: 'Initial choice' }
    const assistant: CraftAssignment = { id: 'assistant', craftId: 'cinematography', name: 'S. Das', role: 'Camera Assistant', notes: '' }
    planned.studio = { ...studio, production: { ...studio.production, crafts: [firstChoice, assistant] } }
    drafted.studio = { ...studio, production: { ...studio.production, cast: { MEERA: 'A. Actor' } } }
    const workspace = { version: 1, projects: [drafted, planned], activeId: planned.id, theme: 'light', zoom: 100 }

    const [loadedDraft, loadedPlan] = parseWorkspace(JSON.stringify(workspace)).projects
    expect(loadedPlan.blocks.every(({ text }) => !text)).toBe(true)
    expect(loadedPlan.studio?.production.crafts).toEqual([firstChoice, assistant])
    expect(loadedDraft.studio?.production.crafts).toBeUndefined()
    expect(loadedDraft.studio?.production.cast.MEERA).toBe('A. Actor')
    expect(new Set(filmCrafts.map(({ id }) => id)).size).toBe(24)
  })

  it('restores a draft, saves the displaced text, and round-trips the production records', () => {
    const project = makeProject('Railway', 'Feature film', [{ kind: 'scene', text: 'INT. STATION - NIGHT', id: 'station' }])
    const draft = makeDraft(project, 'First draft')
    const station = { id: 'station', heading: project.blocks[0].text, number: 1, location: 'STATION', characters: ['MEERA'] }
    const day = { id: 'day', date: '2026-12-13', title: 'Day one', callTime: '06:00', location: 'Main entrance',
      contact: 'Production desk', notes: 'Bring ID', sceneIds: ['station'] }
    const studio = getStudio(project)
    const production = { ...studio.production, days: [day], cast: { MEERA: 'A. Actor' }, locations: { STATION: 'Platform 7' },
      shots: [{ id: 'shot', sceneId: 'station', number: '1A', framing: 'Wide', description: 'Empty platform' }],
      budget: [{ id: 'permit', category: 'Locations', description: 'Permit', planned: 10025, actual: 7510 }] }
    const blocks = [{ ...project.blocks[0], text: 'EXT. STATION - DAWN' }]
    expect(compareDraft(draft, blocks).map(({ type }) => type)).toEqual(['Edited'])
    const restored = restoreDraft({ ...project, blocks, studio: { ...studio, drafts: [draft], production } }, draft)
    expect(restored.blocks).toEqual(project.blocks)
    expect(restored.studio?.drafts[0].blocks).toEqual(blocks)
    const workspace = { version: 1, projects: [restored], activeId: restored.id, theme: 'light', zoom: 100 }
    expect(parseWorkspace(JSON.stringify(workspace)).projects[0].studio?.production).toEqual(production)
    const sheet = callSheet(project.title, day, [station], production)
    for (const value of ['MEERA — A. Actor', 'Platform 7', 'Shot 1A', 'Bring ID']) expect(sheet).toContain(value)
  })
})
