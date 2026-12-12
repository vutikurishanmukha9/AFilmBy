import { Extension, type Editor } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

type Match = { from: number; to: number }
const highlight = new PluginKey<DecorationSet>('findHighlight')

export const FindHighlight = Extension.create({
  name: 'findHighlight',
  addProseMirrorPlugins: () => [new Plugin({
    key: highlight,
    state: {
      init: () => DecorationSet.empty,
      apply(transaction, decorations) {
        const match: Match | null | undefined = transaction.getMeta(highlight)
        if (match) {
          return DecorationSet.create(transaction.doc, [
            Decoration.inline(match.from, match.to, { class: 'find-match' }),
          ])
        }
        return match === null || transaction.docChanged ? DecorationSet.empty : decorations
      },
    },
    props: { decorations: (state) => highlight.getState(state) },
  })],
})

export function findMatches(doc: Node, term: string) {
  if (!term) return []
  const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
  const matches: Match[] = []
  doc.forEach((node, offset) => {
    for (const match of node.textContent.matchAll(pattern)) {
      const from = offset + 1 + match.index
      matches.push({ from, to: from + match[0].length })
    }
  })
  return matches
}

export function showFindMatch(editor: Editor, match: Match | null) {
  editor.view.dispatch(editor.state.tr.setMeta(highlight, match))
  if (match) editor.view.dom.querySelector('.find-match')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
