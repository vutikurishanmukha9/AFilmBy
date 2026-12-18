import { describe, expect, it } from 'vitest'
import { linesFromPdfItems, screenplayFromPdfLines } from './pdf-lines'

describe('PDF screenplay import', () => {
  it('ignores margin marks and page numbers on a page with an offset crop box', () => {
    const lines = linesFromPdfItems([
      { text: '1.', x: 650, y: 960, width: 12 },
      { text: '8A', x: 103, y: 890, width: 12 },
      { text: 'INT. ROOM - DAY', x: 178, y: 890, width: 108 },
      { text: '8A', x: 640, y: 890, width: 12 },
      { text: 'RAVI', x: 322, y: 852, width: 28 },
      { text: 'Wait here.', x: 250, y: 839, width: 63 },
      { text: 'A door shuts.', x: 178, y: 821, width: 84 },
      { text: '*', x: 610, y: 821, width: 7 },
    ], [100, 200, 712, 992])
    expect(lines[0]).toEqual({ text: 'INT. ROOM - DAY', x: 78, y: 690 })
    expect(screenplayFromPdfLines([lines])).toEqual([
      { kind: 'scene', text: 'INT. ROOM - DAY' },
      { kind: 'character', text: 'RAVI' },
      { kind: 'dialogue', text: 'Wait here.' },
      { kind: 'action', text: 'A door shuts.' },
    ])
  })

  it('reads a cue on the preceding page and recognises dialogue across a page boundary', () => {
    const pages = [
      [{ text: 'INT. ROOM - DAY', x: 80, y: 600 }, { text: 'MEERA', x: 230, y: 84 }],
      [],
      [{ text: '(quietly)', x: 188, y: 710 }, { text: 'I found the key.', x: 150, y: 697 }],
      [{ text: 'It was in the drawer.', x: 150, y: 710 }, { text: 'The door opens.', x: 80, y: 693 }],
    ]
    expect(screenplayFromPdfLines(pages)).toEqual([
      { kind: 'scene', text: 'INT. ROOM - DAY' },
      { kind: 'character', text: 'MEERA' },
      { kind: 'parenthetical', text: '(quietly)' },
      { kind: 'dialogue', text: 'I found the key.' },
      { kind: 'dialogue', text: 'It was in the drawer.' },
      { kind: 'action', text: 'The door opens.' },
    ])
  })
})
