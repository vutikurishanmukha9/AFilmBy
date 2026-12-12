import { useCallback, useEffect, useState, useRef } from 'react'
import type { Editor } from '@tiptap/core'
import { X } from 'lucide-react'
import { dictationError, finalPhrases, insertDictation, localLanguage, localSpeechProvider, type LocalSpeechRecognition, type SpeechWindow } from './dictation'

type Status = { phase: 'idle' | 'checking' | 'pack' | 'installing' | 'starting' | 'listening' | 'stopping' | 'error'; message: string }
type Operation = { recognition?: LocalSpeechRecognition; stopping?: boolean }

const ready: Status = { phase: 'idle', message: 'Place the cursor in your screenplay, then start dictation.' }
const languages = [
  ['en-US', 'English (United States)'],
  ['en-IN', 'English (India)'],
  ['hi-IN', 'Hindi'],
  ['te-IN', 'Telugu'],
]

export function useDictation(editor: Editor | null) {
  const provider = localSpeechProvider(window as Window & SpeechWindow)
  const [language, setLanguage] = useState('en-US')
  const [status, setStatus] = useState<Status>(ready)
  const operation = useRef<Operation | null>(null)

  const abort = useCallback(() => {
    const recognition = operation.current?.recognition
    operation.current = null
    if (recognition) {
      try { recognition.abort() } catch { /* The browser may have already ended the session. */ }
    }
  }, [])

  const close = useCallback(() => {
    abort()
    setStatus(ready)
  }, [abort])

  useEffect(() => {
    function onHidden() {
      if (document.hidden && operation.current?.recognition) {
        abort()
        setStatus({ phase: 'idle', message: 'Dictation stopped when you left the window.' })
      }
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      abort()
    }
  }, [editor, abort])

  async function start() {
    if (!editor || editor.isDestroyed || !provider || operation.current) return
    const pending: Operation = {}
    operation.current = pending
    setStatus({ phase: 'checking', message: 'Checking on-device language support…' })
    const finish = (next: Status) => {
      if (operation.current !== pending) return
      operation.current = null
      setStatus(next)
    }

    try {
      const availability = await provider.available(localLanguage(language))
      if (pending !== operation.current) return
      if (availability !== 'available') {
        if (availability === 'downloadable' && provider.install) {
          finish({ phase: 'pack', message: 'Set up this language pack to dictate offline. A first-time download may require internet access.' })
        } else if (availability === 'downloading') {
          finish({ phase: 'idle', message: 'The language pack is downloading. Start dictation again once it finishes.' })
        } else {
          finish({ phase: 'error', message: 'On-device dictation is unavailable for this language. Choose another language.' })
        }
        return
      }
      if (document.hidden || editor.isDestroyed) {
        finish(ready)
        return
      }
      const recognition = new provider()
      recognition.lang = language
      recognition.processLocally = true
      recognition.continuous = true
      recognition.interimResults = false
      pending.recognition = recognition
      let processed = 0
      recognition.onstart = () => {
        if (operation.current === pending && !pending.stopping) {
          setStatus({ phase: 'listening', message: 'Listening. Press F8 or choose Stop dictation to finish.' })
        }
      }
      recognition.onresult = (event) => {
        if (operation.current !== pending || editor.isDestroyed) return
        const result = finalPhrases(event, processed)
        processed = result.next
        insertDictation(editor, result.text)
      }
      recognition.onerror = ({ error }) => finish({ phase: 'error', message: dictationError(error) })
      recognition.onend = () => finish({ phase: 'idle', message: 'Dictation stopped.' })
      setStatus({ phase: 'starting', message: 'Starting the microphone…' })
      recognition.start()
    } catch {
      finish({ phase: 'error', message: 'Could not start on-device dictation. Check your speech and microphone permissions.' })
    }
  }

  async function install() {
    if (!provider?.install || operation.current) return
    const pending: Operation = {}
    operation.current = pending
    setStatus({ phase: 'installing', message: 'Setting up the language pack…' })
    let installed = false
    try { installed = await provider.install(localLanguage(language)) } catch { /* Report failures in the status region. */ }
    if (operation.current !== pending) return
    operation.current = null
    setStatus(installed
      ? { phase: 'idle', message: 'Language pack ready. Start dictation when you are ready.' }
      : { phase: 'pack', message: 'The language pack could not be set up. Check your connection and try again.' })
  }

  function toggle() {
    const active = operation.current
    if (!active) {
      void start()
      return
    }
    if (!active.recognition || active.stopping) return
    active.stopping = true
    setStatus({ phase: 'stopping', message: 'Finishing dictation…' })
    try { active.recognition.stop() } catch {
      abort()
      setStatus({ phase: 'idle', message: 'Dictation stopped.' })
    }
  }

  return {
    supported: !!provider,
    language,
    status,
    install,
    toggle,
    selectLanguage: (next: string) => { setLanguage(next); setStatus(ready) },
    close,
  }
}

export function DictationPanel({ dictation, onClose }: { dictation: ReturnType<typeof useDictation>; onClose: () => void }) {
  const { supported, language, status, selectLanguage, toggle, install } = dictation
  const listening = status.phase === 'starting' || status.phase === 'listening'
  const busy = status.phase === 'checking' || status.phase === 'installing' || status.phase === 'stopping'
  const needsPack = status.phase === 'pack'
  const label = listening ? 'Stop dictation' : needsPack ? 'Set up language pack' : 'Start dictation'
  return <section id="dictation-panel" className="dictation-panel" aria-label="Local dictation">
    <div className="dictation-controls">
      {supported && <>
        <label>Speech language<select value={language} disabled={busy || listening} onChange={(event) => selectLanguage(event.target.value)}>
          {languages.map(([tag, name]) => <option key={tag} value={tag}>{name}</option>)}
        </select></label>
        <button type="button" className="button bordered" aria-disabled={busy} onClick={() => {
          if (!busy) needsPack ? void install() : toggle()
        }}>{label}</button>
      </>}
      <button type="button" className="icon-button" aria-label="Close dictation controls" title="Close dictation controls" onClick={onClose}><X size={16} /></button>
    </div>
    <p role="status" aria-atomic="true">{supported ? status.message : 'This app window does not offer on-device speech recognition.'}</p>
    {(!supported || status.phase === 'error') && <p>On Windows 11, open Settings → Accessibility → Speech and turn on Voice access. Focus the screenplay editor and speak.</p>}
  </section>
}
