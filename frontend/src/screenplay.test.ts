import { describe, expect, it } from 'vitest'
import { makeProject, newWorkspace, parseFountain, parseWorkspace, sceneLabel, toFountain, toPlainText } from './screenplay'
import { exportFilename, projectFromFile } from './storage'
import { getStudio } from './studio'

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
    expect(parseFountain(toFountain(project)).blocks).toEqual(project.blocks.map(({ kind, text }) => ({ kind, text })))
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

  it('keeps Fade In out of the title page when the separator contains spaces', () => {
    const parsed = parseFountain('Title: First Frame\nAuthor: A. Writer\n   \nFADE IN:\n\nINT. ROOM - DAY\n')
    expect(parsed.titlePage).toHaveLength(2)
    expect(parsed.blocks[0]).toEqual({ kind: 'transition', text: 'FADE IN:' })
    expect(sceneLabel('INT.')).toEqual({ prefix: 'INT.', location: '', time: '' })
  })

  it('imports a scene followed immediately by action', () => {
    const { blocks } = parseFountain('INT. ROOM - DAY\nA bell rings.\n\nRAVI\nIs anyone here?')
    expect(blocks.map(({ kind }) => kind)).toEqual(['scene', 'action', 'character', 'dialogue'])
  })

  it('shows an imported title page and keeps the project title authoritative on export', () => {
    const project = projectFromFile('screenplay.fountain', 'Title: First Frame\nAuthor: A. Writer\n\nINT. ROOM - DAY')
    expect(getStudio(project).layout.titlePage).toBe(true)
    expect(project.title).toBe('First Frame')
    expect(project.titlePage).toEqual([{ key: 'Author', value: 'A. Writer' }])
    expect(toFountain({ ...project, title: 'New Title' })).toMatch(/^Title: New Title\nAuthor: A\. Writer/u)
    expect(getStudio(projectFromFile('body.fountain', 'INT. ROOM - DAY')).layout.titlePage).toBe(false)
  })

  it('round-trips blank lines inside multiline title metadata', () => {
    const project = makeProject('Blue Hour', 'Feature film', [{ kind: 'scene', text: 'EXT. BEACH - DAWN' }])
    project.titlePage = [{ key: 'Contact', value: 'First line\n\nSecond line' }, { key: 'Notes', value: 'Keep this on the title page' }]
    const decoded = projectFromFile('blue-hour.fountain', toFountain(project))
    expect(decoded.titlePage).toEqual(project.titlePage)
    expect(decoded.blocks.map(({ kind }) => kind)).toEqual(['scene'])
  })

  it('preserves shots, forced action, standalone cues and punctuation in dialogue', () => {
    const project = makeProject('First Frame', 'Short film', [
      { kind: 'shot', text: 'TRACKING SHOT' },
      { kind: 'action', text: 'POV: the open window.' },
      { kind: 'character', text: 'MEERA' },
      { kind: 'action', text: 'The door shuts.' },
      { kind: 'character', text: 'RAVI' },
      { kind: 'dialogue', text: '.50 caliber' },
      { kind: 'dialogue', text: '!Wait.' },
      { kind: 'dialogue', text: '> Look there.' },
      { kind: 'dialogue', text: '===' },
      { kind: 'parenthetical', text: '(hardly audible)' },
      { kind: 'dialogue', text: 'I see it.' },
      { kind: 'action', text: 'उसने लिखा TO:' },
      { kind: 'character', text: 'రవి' },
    ])
    expect(parseFountain(toFountain(project)).blocks).toEqual(project.blocks.map(({ kind, text }) => ({ kind, text })))
    expect(parseFountain('!POV: the street.').blocks).toEqual([{ kind: 'action', text: 'POV: the street.' }])
  })

  it('uppercases formatted plain text and keeps each speech together', () => {
    const project = makeProject('First Frame', 'Short film', [
      { kind: 'scene', text: 'Int. room - day' },
      { kind: 'character', text: 'Ravi' },
      { kind: 'dialogue', text: 'Wait.' },
      { kind: 'parenthetical', text: '(beat)' },
      { kind: 'dialogue', text: 'I am here.' },
      { kind: 'transition', text: 'cut to:' },
      { kind: 'shot', text: 'tracking shot' },
    ])
    const output = toPlainText(project)
    expect(output).toContain('INT. ROOM - DAY')
    expect(output).toContain('CUT TO:')
    expect(output).toContain('TRACKING SHOT')
    expect(parseFountain(output).blocks.slice(1, 5)).toEqual([
      { kind: 'character', text: 'RAVI' },
      { kind: 'dialogue', text: 'Wait.' },
      { kind: 'parenthetical', text: '(beat)' },
      { kind: 'dialogue', text: 'I am here.' },
    ])
  })
})

describe('export filenames', () => {
  it.each(['CON', 'nul.txt', 'prn', 'AUX ', 'COM1.script', 'lpt9', 'LPT²'])('escapes the reserved name %s', (title) => {
    expect(exportFilename(title, 'fdx')).toMatch(/^_/u)
  })

  it('preserves usable names and removes invalid characters and trailing dots', () => {
    expect(exportFilename('CONNECTION', 'fdx')).toBe('CONNECTION.fdx')
    expect(exportFilename('INT: HOUSE. ', 'fountain')).toBe('INT_ HOUSE.fountain')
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

  it('recovers action text saved inside an old editable page break', () => {
    const workspace = newWorkspace()
    workspace.projects[0].blocks = [{ kind: 'pageBreak', text: 'Keep this sentence.' }]
    const loaded = parseWorkspace(JSON.stringify(workspace))
    expect(loaded.projects[0].blocks).toEqual([
      { kind: 'pageBreak', text: '', id: expect.any(String) },
      { kind: 'action', text: 'Keep this sentence.', id: expect.any(String) },
    ])
    expect(toFountain(workspace.projects[0])).toContain('===\n\nKeep this sentence.')
    expect(toPlainText(workspace.projects[0])).toContain('\f\n\nKeep this sentence.')
  })
})
