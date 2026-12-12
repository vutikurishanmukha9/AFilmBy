import { InputRule, Node, mergeAttributes, type Editor, type JSONContent } from '@tiptap/core'
import { TextSelection, Plugin } from '@tiptap/pm/state'
import { DOMSerializer } from '@tiptap/pm/model'
import { elements, scenePrefix, type Block, type ElementKind } from './screenplay'

export const Screenplay = Node.create({
  name: 'doc',
  topNode: true,
  content: 'scriptBlock+',
})

export const ScreenplayText = Node.create({ name: 'text', group: 'inline' })

const nextKind: Record<ElementKind, ElementKind> = {
  scene: 'action', action: 'action', character: 'dialogue', dialogue: 'action',
  parenthetical: 'dialogue', transition: 'scene', shot: 'action', pageBreak: 'scene',
}

function attrsFor(kind: ElementKind, id?: string) {
  return { kind, id: kind === 'scene' ? id ?? crypto.randomUUID() : null }
}

export function setKind(editor: Editor, kind: ElementKind) {
  const block = editor.state.selection.$from.parent
  if (block.type.name !== 'scriptBlock') return false
  if (kind === 'pageBreak' && block.textContent.trim()) {
    return editor.chain().focus().insertContentAt(editor.state.selection.$from.after(), [
      { type: 'scriptBlock', attrs: attrsFor('pageBreak') },
      { type: 'scriptBlock', attrs: attrsFor('scene') },
    ]).run()
  }
  return editor.chain().focus().updateAttributes('scriptBlock', attrsFor(kind, block.attrs.id ?? undefined)).run()
}

function advance(editor: Editor) {
  const { state, view } = editor
  if (view.composing) return false
  const tr = state.tr.deleteSelection()
  const $from = tr.selection.$from
  if ($from.depth !== 1) return false
  const current = $from.parent
  let kind: ElementKind = current.attrs.kind
  if (kind === 'action' && scenePrefix.test(current.textContent.trim())) {
    kind = 'scene'
    tr.setNodeMarkup($from.before(), undefined, attrsFor(kind))
  }
  if (kind === 'pageBreak') {
    const after = $from.after()
    const next = current.type.create(attrsFor('scene'))
    tr.insert(after, next)
    tr.setSelection(TextSelection.create(tr.doc, after + 1))
  } else if (!current.textContent && kind !== 'scene' && kind !== 'action') {
    tr.setNodeMarkup($from.before(), undefined, attrsFor(nextKind[kind]))
  } else {
    const followingKind = $from.parentOffset < current.content.size && kind !== 'scene' ? kind : nextKind[kind]
    tr.split($from.pos, 1, [{ type: current.type, attrs: attrsFor(followingKind) }])
    tr.setSelection(TextSelection.create(tr.doc, $from.pos + 2))
  }
  view.dispatch(tr.scrollIntoView())
  return true
}

export const ScriptBlock = Node.create({
  name: 'scriptBlock',
  group: 'block',
  content: 'text*',
  marks: '',
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: 'action',
        parseHTML: (element) => {
          const kind = element.getAttribute('data-kind')
          return elements.find((item) => item.kind === kind)?.kind ?? 'action'
        },
        renderHTML: (attrs) => ({ 'data-kind': attrs.kind }),
      },
      id: { default: null, parseHTML: (element) => element.getAttribute('data-scene-id'), renderHTML: (attrs) => attrs.id ? { 'data-scene-id': attrs.id } : {} },
    }
  },

  parseHTML() {
    return [{ tag: 'p' }, { tag: 'div[data-kind]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['p', mergeAttributes(HTMLAttributes, { class: 'script-block' }), 0]
  },

  addInputRules() {
    return [new InputRule({
      find: /^(?:INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?) $/iu,
      handler: ({ state, range, match }) => {
        const $start = state.doc.resolve(range.from)
        if ($start.parent.attrs.kind !== 'action') return null
        state.tr.insertText(match[0], range.from, range.to)
        state.tr.setNodeMarkup($start.before(), undefined, attrsFor('scene'))
      },
    })]
  },

  addKeyboardShortcuts() {
    const shortcuts: Record<string, () => boolean> = {
      Enter: () => advance(this.editor),
      'Shift-Enter': () => advance(this.editor),
      Tab: () => {
        if (this.editor.view.composing) return false
        const kind = this.editor.state.selection.$from.parent.attrs.kind
        if (kind === 'dialogue') return setKind(this.editor, 'parenthetical')
        if (kind === 'action') return setKind(this.editor, 'character')
        return setKind(this.editor, 'action')
      },
      'Shift-Tab': () => false,
      Escape: () => {
        document.querySelector<HTMLElement>('[data-editor-toolbar]')?.focus()
        return false
      },
    }
    for (const { kind, shortcut } of elements) {
      if (shortcut) shortcuts[`Mod-${shortcut}`] = () => !this.editor.view.composing && setKind(this.editor, kind)
    }
    return shortcuts
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          clipboardTextSerializer: (slice) => slice.content.textBetween(0, slice.content.size, '\n', ''),
          clipboardSerializer: DOMSerializer.fromSchema(this.editor.schema),
        },
        appendTransaction: (transactions, _previous, state) => {
          if (!transactions.some((transaction) => transaction.docChanged)) return null
          const tr = state.tr
          const seen = new Set<string>()
          state.doc.forEach((node, pos) => {
            if (node.attrs.kind !== 'scene') return
            let id: string | null = node.attrs.id
            if (!id || seen.has(id)) {
              id = crypto.randomUUID()
              tr.setNodeMarkup(pos, undefined, attrsFor('scene', id))
            }
            seen.add(id)
          })
          return tr.docChanged ? tr : null
        },
      }),
    ]
  },
})

export function editorContent(blocks: Block[]): JSONContent {
  const content = blocks.map(({ kind, id, text }) => ({
    type: 'scriptBlock',
    attrs: attrsFor(kind, id),
    content: text ? [{ type: 'text', text }] : undefined,
  }))
  return { type: 'doc', content: content.length ? content : [{ type: 'scriptBlock' }] }
}

export function readBlocks(editor: Editor) {
  const blocks: Block[] = []
  editor.state.doc.forEach((node) => {
    const { kind, id } = node.attrs
    blocks.push({ kind, text: node.textContent, ...(id ? { id } : {}) })
  })
  return blocks
}
