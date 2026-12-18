import { getSchema, type Editor } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { AllSelection, EditorState, TextSelection, type Selection, type Transaction } from '@tiptap/pm/state'
import { describe, expect, it } from 'vitest'
import { editorContent, PageBreak, readBlocks, remapPageLocks, Screenplay, ScreenplayText, ScriptBlock, setKind } from './editor'
import { findMatches } from './find'
import { finalPhrases, insertDictation, localLanguage, localSpeechProvider, type SpeechWindow } from './dictation'
import type { Block } from './screenplay'

const schema = getSchema([Screenplay, ScreenplayText, ScriptBlock, PageBreak])

function createEditor(blocks: Block[], select: (doc: Node) => Selection) {
  const doc = schema.nodeFromJSON(editorContent(blocks))
  let state = EditorState.create({ doc, selection: select(doc) })
  return {
    get state() { return state },
    view: { dispatch: (transaction: Transaction) => { state = state.apply(transaction) } },
    commands: { focus: () => true },
  } as Editor
}

describe('screenplay editor', () => {
  it('adds an atomic page break after a selection without converting its text', () => {
    const blocks: Block[] = [{ kind: 'action', text: '', id: 'empty' }, { kind: 'action', text: 'Keep this line.', id: 'action' }]
    const editor = createEditor(blocks, (doc) => new AllSelection(doc))
    setKind(editor, 'pageBreak')
    expect(readBlocks(editor).slice(0, 3)).toEqual([...blocks, { kind: 'pageBreak', text: '', id: expect.any(String) }])
    expect(editor.state.doc.child(2).isLeaf).toBe(true)
    expect(editor.state.selection.$from.parent.attrs.kind).toBe('scene')
  })

  it('Keeps the scene identifier after changing the element type and back', () => {
    const scene: Block = { kind: 'scene', text: 'INT. STATION - NIGHT', id: 'station' }
    const editor = createEditor([scene], (doc) => TextSelection.create(doc, 1))
    setKind(editor, 'action')
    expect(readBlocks(editor)[0].id).toBe('station')
    setKind(editor, 'scene')
    expect(readBlocks(editor)).toEqual([scene])
  })

  it('returns literal search ranges on both sides of a page break', () => {
    const editor = createEditor([
      { kind: 'action', text: 'Meet at .5.' },
      { kind: 'pageBreak', text: '' },
      { kind: 'action', text: 'The .5 mark.' },
    ], (doc) => TextSelection.create(doc, 1))
    const ranges = findMatches(editor.state.doc, '.5')
    expect(ranges.map(({ from, to }) => editor.state.doc.textBetween(from, to))).toEqual(['.5', '.5'])
  })

  it('keeps a locked page boundary attached to text after insertion within the same paragraph', () => {
    const editor = createEditor([{ kind: 'action', text: 'First page. Second page.', id: 'action' }], (doc) => TextSelection.create(doc, 1))
    const tr = editor.state.tr.insertText('New. ', 1)
    editor.view.dispatch(tr)
    const [lock] = remapPageLocks([{ page: 2, anchor: { blockId: 'action', offset: 12 } }], tr, [], editor)
    expect(lock.anchor).toEqual({ blockId: 'action', offset: 17 })
    expect(readBlocks(editor)[0].text.slice(lock.anchor.offset)).toBe('Second page.')
  })

  it('clamps an imported lock offset to the original block before mapping it', () => {
    const editor = createEditor([
      { kind: 'action', text: 'First', id: 'first' }, { kind: 'action', text: 'Second', id: 'second' },
    ], (doc) => TextSelection.create(doc, 1))
    const tr = editor.state.tr.insertText('New ', 1)
    editor.view.dispatch(tr)
    const [lock] = remapPageLocks([{ page: 2, anchor: { blockId: 'first', offset: 500 } }], tr, [], editor)
    expect(lock.anchor).toEqual({ blockId: 'first', offset: 9 })
  })
})

describe('on-device dictation', () => {
  it('rejects cloud-only providers and requests a local dictation model', () => {
    class RemoteSpeechRecognition {
      static available() { return Promise.resolve('available') }
    }
    expect(localSpeechProvider({ SpeechRecognition: RemoteSpeechRecognition } as unknown as SpeechWindow)).toBeUndefined()
    expect(localLanguage('te-IN')).toEqual({ langs: ['te-IN'], processLocally: true, quality: 'dictation' })
  })

  it('emits only final phrases that have not already been inserted', () => {
    const results = [
      { isFinal: true, 0: { transcript: 'Old phrase' } },
      { isFinal: true, 0: { transcript: 'నమస్తే' } },
      { isFinal: false, 0: { transcript: 'In progress' } },
    ]
    expect(finalPhrases({ resultIndex: 0, results }, 1)).toEqual({ text: 'నమస్తే', next: 2 })
    expect(finalPhrases({ resultIndex: 1, results }, 2)).toEqual({ text: '', next: 2 })
  })

  it('inserts speech after selected text without changing the screenplay element', () => {
    const editor = createEditor([{ kind: 'dialogue', text: 'I waited.', id: 'speech' }], (doc) => TextSelection.create(doc, 3, 9))
    insertDictation(editor, ' here ')
    insertDictation(editor, 'until dawn')
    expect(readBlocks(editor)).toEqual([{ kind: 'dialogue', text: 'I waited here until dawn.', id: 'speech' }])
  })

  it('writes to a text block when a page break is selected', () => {
    const editor = createEditor([{ kind: 'pageBreak', text: '' }], (doc) => new AllSelection(doc))
    insertDictation(editor, 'Keep this line.')
    expect(readBlocks(editor).map(({ kind, text }) => ({ kind, text }))).toEqual([{ kind: 'pageBreak', text: '' }, { kind: 'action', text: 'Keep this line.' }])
  })
})
