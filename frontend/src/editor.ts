import { InputRule, Node, mergeAttributes, type Editor, type JSONContent } from '@tiptap/core'
import { TextSelection, NodeSelection, Plugin, type Transaction } from '@tiptap/pm/state'
import { DOMSerializer } from '@tiptap/pm/model'
import { Mapping } from '@tiptap/pm/transform'
import { elements, scenePrefix, type Block, type ElementKind } from './screenplay'
import type { PageLock } from './studio'

export const Screenplay = Node.create({
  name: 'doc',
  topNode: true,
  content: '(scriptBlock | pageBreak)+',
})

export const ScreenplayText = Node.create({ name: 'text', group: 'inline' })

const blockId = {
  default: null,
  parseHTML: (element: HTMLElement) => element.getAttribute('data-block-id') ?? element.getAttribute('data-scene-id'),
  renderHTML: (attrs: { id?: string }) => attrs.id ? { 'data-block-id': attrs.id } : {},
}

export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  addAttributes: () => ({ id: blockId }),
  parseHTML: () => [{ tag: '[data-kind="pageBreak"]', priority: 60 }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { class: 'script-block', 'data-kind': 'pageBreak', contenteditable: 'false', role: 'separator', 'aria-label': 'Page break' })],
})

const nextKind: Record<ElementKind, ElementKind> = {
  scene: 'action', action: 'action', character: 'dialogue', dialogue: 'action',
  parenthetical: 'dialogue', transition: 'scene', shot: 'action', pageBreak: 'scene',
}

function attrsFor(kind: ElementKind, id?: string) {
  return { kind, id: id ?? crypto.randomUUID() }
}

function setCaretAfterBreak(tr: Transaction, position: number) {
  const { scriptBlock } = tr.doc.type.schema.nodes
  if (tr.doc.resolve(position).nodeAfter?.type !== scriptBlock) {
    tr.insert(position, scriptBlock.create(attrsFor('scene')))
  }
  tr.setSelection(TextSelection.create(tr.doc, position + 1))
}

export function setKind(editor: Editor, kind: ElementKind) {
  const { state } = editor
  const selection = state.selection
  const { $from, $to, from, to } = selection
  const { scriptBlock, pageBreak } = state.schema.nodes
  const tr = state.tr
  if (kind === 'pageBreak') {
    if (selection instanceof NodeSelection && selection.node.type === pageBreak) return true
    const emptyBlock = selection.empty && $from.parent.type === scriptBlock && !$from.parent.textContent && $from.parent.attrs.kind !== 'scene'
    const position = emptyBlock ? $from.before() : $to.depth ? $to.after() : to
    if (emptyBlock) tr.replaceWith(position, $from.after(), pageBreak.create({ id: $from.parent.attrs.id }))
    else tr.insert(position, pageBreak.create({ id: crypto.randomUUID() }))
    setCaretAfterBreak(tr, position + 1)
  } else if (selection instanceof NodeSelection && selection.node.type === pageBreak) {
    tr.replaceWith(from, to, scriptBlock.create(attrsFor(kind, selection.node.attrs.id)))
    tr.setSelection(TextSelection.create(tr.doc, from + 1))
  } else {
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type === scriptBlock && node.attrs.kind !== kind) {
        tr.setNodeMarkup(pos, undefined, attrsFor(kind, node.attrs.id))
      }
      return false
    })
  }
  if (tr.docChanged) editor.view.dispatch(tr.scrollIntoView())
  editor.commands.focus()
  return true
}

function advance(editor: Editor) {
  const { state, view } = editor
  if (view.composing) return false
  const selection = state.selection
  if (selection instanceof NodeSelection && selection.node.type === state.schema.nodes.pageBreak) {
    const tr = state.tr
    setCaretAfterBreak(tr, selection.to)
    view.dispatch(tr.scrollIntoView())
    return true
  }
  const tr = state.tr.deleteSelection()
  const $from = tr.selection.$from
  if ($from.depth !== 1) return false
  const current = $from.parent
  let kind: ElementKind = current.attrs.kind
  if (kind === 'action' && scenePrefix.test(current.textContent.trim())) {
    kind = 'scene'
    tr.setNodeMarkup($from.before(), undefined, attrsFor(kind, current.attrs.id))
  }
  if (!current.textContent && kind !== 'scene' && kind !== 'action') {
    tr.setNodeMarkup($from.before(), undefined, attrsFor(kind === 'character' ? 'action' : nextKind[kind], current.attrs.id))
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
          return elements.find((item) => item.kind === kind && kind !== 'pageBreak')?.kind ?? 'action'
        },
        renderHTML: (attrs) => ({ 'data-kind': attrs.kind }),
      },
      id: blockId,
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
        state.tr.setNodeMarkup($start.before(), undefined, attrsFor('scene', $start.parent.attrs.id))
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
          clipboardTextSerializer: (slice) => slice.content.textBetween(0, slice.content.size, '\n', (node) => node.type.name === 'pageBreak' ? '===' : ''),
          clipboardSerializer: DOMSerializer.fromSchema(this.editor.schema),
        },
        appendTransaction: (transactions, previous, state) => {
          if (!transactions.some((transaction) => transaction.docChanged)) return null
          const tr = state.tr
          const mapping = new Mapping()
          for (const transaction of transactions) mapping.appendMapping(transaction.mapping)
          const original = new Map<string, number>()
          previous.doc.forEach((node, pos) => {
            const mapped = mapping.map(pos, 1)
            if (node.attrs.id && state.doc.nodeAt(mapped)?.attrs.id === node.attrs.id) original.set(node.attrs.id, mapped)
          })
          const seen = new Set<string>()
          state.doc.forEach((node, pos) => {
            let id: string | null = node.attrs.id
            if (!id || seen.has(id) || (original.has(id) && original.get(id) !== pos)) {
              id = crypto.randomUUID()
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, id })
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
  const content = blocks.map(({ kind, id, text }) => kind === 'pageBreak' ? { type: 'pageBreak', attrs: { id: id ?? crypto.randomUUID() } } : ({
    type: 'scriptBlock',
    attrs: attrsFor(kind, id),
    content: text ? [{ type: 'text', text }] : undefined,
  }))
  return { type: 'doc', content: content.length ? content : [{ type: 'scriptBlock', attrs: attrsFor('action') }] }
}

export function remapPageLocks(locks: PageLock[], first: Transaction, appended: Transaction[], editor: Editor): PageLock[] {
  if (!locks.length) return locks
  const mapping = new Mapping()
  mapping.appendMapping(first.mapping)
  for (const transaction of appended) mapping.appendMapping(transaction.mapping)
  const previous = new Map<string, { pos: number; leaf: boolean; length: number }>()
  first.before.forEach((node, pos) => {
    if (node.attrs.id) previous.set(node.attrs.id, { pos, leaf: node.isLeaf, length: node.content.size })
  })
  const doc = editor.state.doc
  return locks.map((lock) => {
    const entry = previous.get(lock.anchor.blockId)
    if (!entry) return lock
    const offset = Math.max(0, Math.min(lock.anchor.offset, entry.length))
    const pos = mapping.map(entry.pos + (entry.leaf ? 0 : 1 + offset), 1)
    const at = doc.resolve(Math.min(pos, doc.content.size))
    if (at.parent.isTextblock) return { ...lock, anchor: { blockId: at.parent.attrs.id, offset: at.parentOffset } }
    if (at.nodeAfter) return { ...lock, anchor: { blockId: at.nodeAfter.attrs.id, offset: 0 } }
    return { ...lock, anchor: { blockId: doc.lastChild?.attrs.id ?? lock.anchor.blockId, offset: doc.lastChild?.textContent.length ?? 0 } }
  })
}

export function readBlocks(editor: Editor) {
  const blocks: Block[] = []
  editor.state.doc.forEach((node) => {
    const { kind = 'pageBreak', id } = node.attrs
    blocks.push({ kind, text: node.textContent, ...(id ? { id } : {}) })
  })
  return blocks
}
