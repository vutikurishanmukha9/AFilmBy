import type { Editor } from '@tiptap/core'
import { Selection, TextSelection } from '@tiptap/pm/state'

type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable'
type LanguageOptions = { langs: string[]; processLocally: true; quality: 'dictation' }
type SpeechResult = { isFinal: boolean; 0?: { transcript: string } }
type ResultEvent = { resultIndex: number; results: ArrayLike<SpeechResult> }

export interface LocalSpeechRecognition {
  processLocally: boolean
  lang: string
  continuous: boolean
  interimResults: boolean
  onstart: (() => void) | null
  onend: (() => void) | null
  onerror: ((event: { error: string }) => void) | null
  onresult: ((event: ResultEvent) => void) | null
  start(): void
  stop(): void
  abort(): void
}

interface RecognitionProvider {
  new (): LocalSpeechRecognition
  prototype: LocalSpeechRecognition
  available(options: LanguageOptions): Promise<Availability>
  install?(options: LanguageOptions): Promise<boolean>
}

export type SpeechWindow = {
  SpeechRecognition?: RecognitionProvider
  webkitSpeechRecognition?: RecognitionProvider
}

export function localSpeechProvider(scope: SpeechWindow) {
  return [scope.SpeechRecognition, scope.webkitSpeechRecognition].find((provider) =>
    provider && typeof provider.available === 'function' && 'processLocally' in provider.prototype)
}

export const localLanguage = (lang: string): LanguageOptions => ({ langs: [lang], processLocally: true, quality: 'dictation' })

export function finalPhrases(event: ResultEvent, processed: number) {
  const phrases: string[] = []
  let next = Math.max(event.resultIndex, processed)
  for (; next < event.results.length; next += 1) {
    const result = event.results[next]
    if (!result.isFinal) break
    const text = result[0]?.transcript.trim()
    if (text) phrases.push(text)
  }
  return { text: phrases.join(' '), next }
}

const closingPunctuation = /^[\p{Pe}\p{Pf}.,!?;:%।॥]/u

export function insertDictation(editor: Pick<Editor, 'state' | 'view'>, speech: string) {
  const phrase = speech.trim().replace(/\s+/gu, ' ')
  if (!phrase) return

  const { state } = editor
  const { $to } = state.selection
  const caret = $to.parent.isTextblock
    ? $to
    : (Selection.findFrom($to, 1, true) ?? Selection.findFrom($to, -1, true))?.$from
  const tr = state.tr
  if (caret) {
    const { parent, parentOffset, pos } = caret
    const before = parent.textBetween(Math.max(0, parentOffset - 1), parentOffset)
    const after = parent.textBetween(parentOffset, Math.min(parent.content.size, parentOffset + 1))
    const leading = before && !/[\s\p{Ps}\p{Pi}]/u.test(before) && !closingPunctuation.test(phrase) ? ' ' : ''
    const trailing = after && !/^\s/u.test(after) && !closingPunctuation.test(after) ? ' ' : ''
    const text = leading + phrase + trailing
    tr.insertText(text, pos, pos)
    tr.setSelection(TextSelection.create(tr.doc, pos + leading.length + phrase.length))
  } else {
    const { scriptBlock } = state.schema.nodes
    tr.insert($to.pos, scriptBlock.create({ kind: 'action' }, state.schema.text(phrase)))
    tr.setSelection(TextSelection.create(tr.doc, $to.pos + 1 + phrase.length))
  }
  editor.view.dispatch(tr.scrollIntoView())
}

export function dictationError(code: string) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed': return 'Microphone or speech access was blocked. Check your microphone permissions.'
    case 'audio-capture': return 'No microphone is available. Connect a microphone and try again.'
    case 'language-not-supported': return 'On-device dictation is unavailable for this language. Choose another language.'
    case 'no-speech': return 'No speech was detected. Start dictation again when you are ready.'
    default: return 'On-device dictation stopped. Check the microphone and try again.'
  }
}
