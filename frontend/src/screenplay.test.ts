import { describe, expect, it } from 'vitest'
import { makeProject, newWorkspace, parseFountain, parseWorkspace, sceneLabel, toFountain, toPlainText } from './screenplay'

describe('Fountain interchange', () => {
  it('round-trips mixed-script dialogue, forced elements, title-page fields and page breaks', () => {
    const source = [
      'Title: The Platform', 'Author:', '   A. Writer', '   B. Writer', '',
      'INT. PLATFORM - NIGHT', '', 'The lights go out.', '',
      '@రవి', '(quietly)', 'क्या तुम ठीक हो?', '', '===', '', '.THE OTHER SIDE', '',
      '> CUT TO:', '',
    ].join('\n')
    const original = parseFountain(source)
    const project = makeProject(original.title!, 'Short film', original.blocks)
    project.titlePage = original.titlePage
    const decoded = parseFountain(toFountain(project))
    expect(decoded.titlePage).toEqual(original.titlePage)
    expect(decoded.blocks.map(({ kind, text }) => [kind, text])).toEqual([
      ['scene', 'INT. PLATFORM - NIGHT'], ['action', 'The lights go out.'],
      ['character', 'రవి'], ['parenthetical', '(quietly)'], ['dialogue', 'क्या तुम ठीक हो?'],
      ['pageBreak', ''], ['scene', 'THE OTHER SIDE'], ['transition', 'CUT TO:'],
    ])
  })

  it('preserves action lines that resemble forced Fountain elements', () => {
    const text = ['INT. ROOM - NIGHT', '@literal', '.A period-led line', '!An exclamation', '> Quoted speech', '===', 'CUT TO:']
    const project = makeProject('Literal text', 'Feature film', text.map((line) => ({ kind: 'action', text: line })))
    expect(parseFountain(toFountain(project)).blocks).toEqual(project.blocks)
  })

  it('keeps a form feed for an explicit page break in plain text', () => {
    const project = makeProject('Print cues', 'Short film', [
      { kind: 'scene', text: 'EXT. ROAD - DAWN' },
      { kind: 'pageBreak', text: '' },
      { kind: 'scene', text: 'INT./EXT. CAR – DAY' },
    ])
    expect(toPlainText(project)).toContain('\f')
    expect(sceneLabel(project.blocks[2].text)).toEqual({ prefix: 'INT./EXT.', location: 'CAR', time: 'DAY' })
  })
})

describe('workspace restore', () => {
  it('keeps the active project, scene identifiers and scene notes intact', () => {
    const workspace = newWorkspace()
    workspace.projects[0].sceneNotes.station = { status: 'In progress', text: 'Remember the ticket.' }
    expect(parseWorkspace(JSON.stringify(workspace))).toEqual(workspace)
  })

  it('rejects a malformed project before accepting the workspace', () => {
    const workspace = newWorkspace()
    const invalid = { ...workspace, projects: [{ ...workspace.projects[0], blocks: [{ kind: 'unknown', text: '' }] }] }
    expect(() => parseWorkspace(JSON.stringify(invalid))).toThrow(/invalid/u)
  })
})
