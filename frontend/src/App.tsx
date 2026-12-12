import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import { History } from '@tiptap/extension-history'
import type { Editor } from '@tiptap/core'
import { confirm } from '@tauri-apps/plugin-dialog'
import {
  AlignLeft, ArrowDown, ArrowDownToLine, ArrowUp, Check, ChevronDown, CircleAlert,
  Copy, Crosshair, FileDown, FilePlus2, FileText, FolderOpen, Info, Keyboard, List, Maximize, Minimize,
  Minus, Moon, PanelLeft, PanelRight, PenLine, Plus, Printer, Redo2, Search, Sun, Undo2, X,
} from 'lucide-react'
import { editorContent, readBlocks, Screenplay, ScreenplayText, ScriptBlock, setKind } from './editor'
import {
  defaultSceneNote, elements, makeProject, newWorkspace, sceneLabel, sceneStatuses, templates, toFountain, toPlainText, words,
  type ElementKind, type Project, type SceneNote, type SceneStatus, type Template, type Workspace,
} from './screenplay'
import { desktop, exportFile, loadWorkspace, openDesktopProject, projectFromFile, saveWorkspace } from './storage'

const twoDigits = (index: number) => String(index).padStart(2, '0')
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error)
type SaveState = 'saved' | 'pending' | 'error'
type ModalName = 'library' | 'new' | 'rename' | 'shortcuts' | 'about'
type InspectorTab = 'Scene' | 'Characters' | 'Notes'

function IconButton({ label, children, onClick, disabled, pressed }: {
  label: string; children: ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean
}) {
  return <button className="icon-button" type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} aria-pressed={pressed}>{children}</button>
}

function Dropdown({ label, children, items, align = 'left', className = '', toolbar = false }: {
  label: string
  children: ReactNode
  items: { icon?: ReactNode; label: string; hint?: string; action: () => void; selected?: boolean }[]
  align?: 'left' | 'right'
  className?: string
  toolbar?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!expanded) return
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setExpanded(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [expanded])

  return <div
    className={`dropdown ${className}`}
    ref={root}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false) }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && expanded) {
        event.stopPropagation()
        setExpanded(false)
        trigger.current?.focus()
      }
    }}
  >
    <button ref={trigger} className="dropdown-trigger" data-editor-toolbar={toolbar || undefined} type="button" aria-label={label} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {children}<ChevronDown size={14} className="chevron" />
    </button>
    {expanded && <div className={`dropdown-panel ${align}`}>
      {items.map((item) => <button type="button" key={item.label} onClick={() => {
        setExpanded(false)
        trigger.current?.focus()
        item.action()
      }}>
        {item.icon}{item.label}{item.hint && <kbd>{item.hint}</kbd>}
        {item.selected && <Check size={14} className="menu-check" />}
      </button>)}
    </div>}
  </div>
}

function Modal({ title, children, onClose, className = '' }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return <dialog ref={dialog} className={`modal ${className}`} aria-label={title} onCancel={(event) => { event.preventDefault(); onClose() }}>
    <div className="modal-heading"><h2>{title}</h2><IconButton label="Close dialog" onClick={onClose}><X size={18} /></IconButton></div>
    {children}
  </dialog>
}

export function App() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('pending')
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const [recoveryBlocked, setRecoveryBlocked] = useState(false)
  const latest = useRef<Workspace | null>(null)
  const saved = useRef<Workspace | null>(null)
  const firstEdit = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    loadWorkspace().then(({ workspace: existing, recovered }) => {
      const next = existing ?? newWorkspace()
      if (existing && !recovered) saved.current = existing
      if (recovered) setNotice({ text: 'Recovered the last valid copy of your workspace.' })
      latest.current = next
      setWorkspace(next)
    }).catch((error: unknown) => {
      setRecoveryBlocked(true)
      setSaveState('error')
      setNotice({ text: `Could not read the local workspace. Export to keep changes from this session. ${errorMessage(error)}`, error: true })
      const sample = newWorkspace()
      saved.current = sample
      latest.current = sample
      setWorkspace(sample)
    })
  }, [])

  const persist = useCallback(async () => {
    window.clearTimeout(timer.current)
    firstEdit.current = 0
    const snapshot = latest.current
    if (!snapshot || saved.current === snapshot || recoveryBlocked) return
    setSaveState('pending')
    try {
      await saveWorkspace(snapshot)
      saved.current = snapshot
      if (snapshot === latest.current) setSaveState('saved')
    } catch (error) {
      setSaveState('error')
      setNotice({ text: `Could not save locally. ${errorMessage(error)}`, error: true })
    }
  }, [recoveryBlocked])

  useEffect(() => {
    if (!workspace || recoveryBlocked) return
    if (workspace === saved.current) {
      setSaveState('saved')
      return
    }
    setSaveState('pending')
    const now = Date.now()
    if (!firstEdit.current) firstEdit.current = now
    timer.current = window.setTimeout(() => void persist(), Math.max(0, Math.min(1100, 5000 - (now - firstEdit.current))))
    return () => window.clearTimeout(timer.current)
  }, [workspace, persist, recoveryBlocked])

  useEffect(() => {
    if (recoveryBlocked) return
    const flush = () => void persist()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [persist, recoveryBlocked])

  useEffect(() => {
    if (!desktop) return
    let unlisten: (() => void) | undefined
    let disposed = false
    let closing = false
    void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
      const current = getCurrentWindow()
      return current.onCloseRequested(async (event) => {
        if (!latest.current || latest.current === saved.current) return
        if (closing) {
          event.preventDefault()
          return
        }
        closing = true
        try {
          await persist()
          const canClose = latest.current === saved.current || await confirm(
            'The latest changes could not be saved locally. Close and discard those changes?',
            { title: 'Unsaved changes', kind: 'warning' },
          )
          if (!canClose) event.preventDefault()
        } catch (error) {
          event.preventDefault()
          setNotice({ text: `Could not close with unsaved changes. ${errorMessage(error)}`, error: true })
        } finally {
          closing = false
        }
      })
    }).then((stop) => { if (disposed) stop(); else unlisten = stop }).catch(() => undefined)
    return () => { disposed = true; unlisten?.() }
  }, [persist])

  const changeWorkspace = (update: (previous: Workspace) => Workspace) => {
    if (!latest.current) return
    const next = update(latest.current)
    latest.current = next
    setWorkspace(next)
  }

  if (!workspace) return <div className="loading" role="status"><span className="wordmark">A FILM BY</span><span>Opening workspace…</span></div>
  return <Writer
    workspace={workspace}
    changeWorkspace={changeWorkspace}
    project={workspace.projects.find(({ id }) => id === workspace.activeId)!}
    saveState={saveState}
    persist={persist}
    notice={notice}
    setNotice={setNotice}
    key={workspace.activeId}
  />
}

function Writer({ project, workspace, changeWorkspace, saveState, persist, notice, setNotice }: {
  project: Project
  workspace: Workspace
  changeWorkspace: (update: (previous: Workspace) => Workspace) => void
  saveState: SaveState
  persist: () => Promise<void>
  notice: { text: string; error?: boolean } | null
  setNotice: (value: { text: string; error?: boolean } | null) => void
}) {
  const [position, setPosition] = useState(0)
  const [kind, setCurrentKind] = useState<ElementKind>('scene')
  const [modal, setModal] = useState<ModalName | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [template, setTemplate] = useState<Template>('Feature film')
  const [focusMode, setFocusMode] = useState(false)
  const [navVisible, setNavVisible] = useState(() => window.innerWidth > 760)
  const [inspectorVisible, setInspectorVisible] = useState(() => window.innerWidth > 1100)
  const [tab, setTab] = useState<InspectorTab>('Scene')
  const [sceneFilter, setSceneFilter] = useState('')
  const [findOpen, setFindOpen] = useState(false)
  const [findTerm, setFindTerm] = useState('')
  const [matchIndex, setMatchIndex] = useState(-1)
  const fileInput = useRef<HTMLInputElement>(null)
  const findInput = useRef<HTMLInputElement>(null)

  const updateProject = (update: (current: Project) => Project) => changeWorkspace((previous) => ({
    ...previous,
    projects: previous.projects.map((existing) => existing.id === project.id ? { ...update(existing), updatedAt: Date.now() } : existing),
  }))

  const syncSelection = ({ editor }: { editor: Editor }) => {
    const { $from } = editor.state.selection
    setPosition($from.index(0))
    setCurrentKind($from.parent.attrs.kind ?? 'action')
  }

  const editor = useEditor({
    extensions: [Screenplay, ScreenplayText, ScriptBlock, History],
    content: editorContent(project.blocks),
    autofocus: project.blocks.length === 1 && !project.blocks[0].text ? 'start' : false,
    editorProps: { attributes: { 'aria-label': 'Screenplay editor', 'aria-multiline': 'true', role: 'textbox', spellcheck: 'true' } },
    onUpdate: ({ editor: current }) => updateProject((previous) => ({ ...previous, blocks: readBlocks(current) })),
    onSelectionUpdate: syncSelection,
    onCreate: ({ editor: current }) => {
      const first = project.blocks.findIndex((block) => block.kind === 'scene')
      if (first >= 0) {
        let start = 0
        current.state.doc.forEach((_node, offset, index) => { if (index === first) start = offset })
        current.commands.setTextSelection(start + 1)
      }
      syncSelection({ editor: current })
    },
    shouldRerenderOnTransaction: true,
  })

  const scenes = project.blocks.flatMap((block, index) => block.kind === 'scene' && block.text.trim() ? [{ ...block, index, ...sceneLabel(block.text) }] : [])
  const sceneIndex = scenes.findLastIndex((scene) => scene.index <= position)
  const activeScene = scenes[Math.max(0, sceneIndex)]
  const followingScene = scenes[Math.max(0, sceneIndex) + 1]
  const activeNumber = activeScene ? scenes.indexOf(activeScene) + 1 : 0
  const activeNote = activeScene?.id ? Object.hasOwn(project.sceneNotes, activeScene.id) ? project.sceneNotes[activeScene.id] : defaultSceneNote : defaultSceneNote
  const characterName = (name: string) => name.replace(/(?:\s*\([^()]*\))+\s*\^?$/u, '').trim().replace(/\s*\^$/u, '')
  const characters = [...new Set(project.blocks.filter((block) => block.kind === 'character' && block.text.trim()).map((block) => characterName(block.text)).filter(Boolean))]
  const sceneCharacters = activeScene ? [...new Set(project.blocks.slice(activeScene.index + 1, followingScene?.index).filter((block) => block.kind === 'character' && block.text.trim()).map((block) => characterName(block.text)).filter(Boolean))] : []
  const wordCount = project.blocks.reduce((count, block) => count + words(block.text), 0)
  const matches: { from: number; to: number }[] = []
  if (findOpen && findTerm && editor) {
    const pattern = new RegExp(findTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
    editor.state.doc.forEach((node, offset) => {
      for (const match of node.textContent.matchAll(pattern)) {
        const from = offset + 1 + match.index
        matches.push({ from, to: from + match[0].length })
      }
    })
  }

  function jumpTo(index: number) {
    if (!editor) return
    editor.state.doc.forEach((_node, offset, nodeIndex) => {
      if (index === nodeIndex) editor.chain().focus().setTextSelection(offset + 1).scrollIntoView().run()
    })
  }

  function addScene() {
    if (!editor) return
    const last = editor.state.doc.lastChild
    if (last?.attrs.kind === 'scene' && !last.textContent.trim()) {
      editor.chain().focus('end').scrollIntoView().run()
      return
    }
    editor.chain().focus().insertContentAt(editor.state.doc.content.size, {
      type: 'scriptBlock', attrs: { kind: 'scene', id: crypto.randomUUID() },
    }).focus('end').scrollIntoView().run()
  }

  function changeNote(update: Partial<SceneNote>) {
    const id = activeScene?.id
    if (!id) return
    updateProject((current) => ({ ...current, sceneNotes: { ...current.sceneNotes, [id]: { ...activeNote, ...update } } }))
  }

  function addProject(next: Project) {
    changeWorkspace((previous) => ({ ...previous, activeId: next.id, projects: [next, ...previous.projects] }))
  }

  function openNew() {
    setDraftTitle('')
    setTemplate('Feature film')
    setModal('new')
  }

  async function importProject() {
    if (!desktop) {
      fileInput.current?.click()
      return
    }
    try {
      const incoming = await openDesktopProject()
      if (incoming) addProject(incoming)
    } catch (error) {
      setNotice({ text: `Could not open this screenplay. ${errorMessage(error)}`, error: true })
    }
  }

  async function handleExport(format: 'fountain' | 'txt' | 'filmby') {
    const text = format === 'fountain' ? toFountain(project) : format === 'txt' ? toPlainText(project) : JSON.stringify(project, null, 2)
    try {
      if (await exportFile(project.title, format, text)) setNotice({ text: `Exported ${project.title}.${format}` })
    } catch (error) {
      setNotice({ text: `Could not export this screenplay. ${errorMessage(error)}`, error: true })
    }
  }

  function changeZoom(delta: number) {
    changeWorkspace((previous) => ({ ...previous, zoom: Math.max(50, Math.min(200, previous.zoom + delta)) }))
  }

  function openFinder() {
    setFindOpen(true)
    window.requestAnimationFrame(() => findInput.current?.select())
  }

  function moveMatch(direction: number) {
    if (!editor || !matches.length) return
    const next = matchIndex < 0 ? (direction > 0 ? 0 : matches.length - 1) : (matchIndex + direction + matches.length) % matches.length
    const range = matches[next]
    setMatchIndex(next)
    editor.chain().focus().setTextSelection(range).scrollIntoView().run()
  }

  useEffect(() => {
    function handleKeys(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented) return
      if (event.key === 'Escape' && !modal) {
        if (findOpen) { setFindOpen(false); editor?.commands.focus() }
        else if (focusMode) setFocusMode(false)
        return
      }
      if ((!event.ctrlKey && !event.metaKey) || event.altKey || modal) return
      const key = event.key.toLowerCase()
      const actions: Record<string, () => void> = {
        n: openNew,
        o: () => void importProject(),
        s: event.shiftKey ? () => void handleExport('filmby') : () => void persist(),
        f: openFinder,
      }
      if (actions[key]) {
        event.preventDefault()
        actions[key]()
      }
    }
    window.addEventListener('keydown', handleKeys)
    return () => window.removeEventListener('keydown', handleKeys)
  })

  const visibleScenes = scenes.map((scene, index) => ({ ...scene, number: index + 1 })).filter((scene) => scene.text.toLowerCase().includes(sceneFilter.trim().toLowerCase()))
  const activeElement = elements.find((element) => element.kind === kind) ?? elements[1]
  const zoom = workspace.zoom
  const dark = workspace.theme === 'dark'

  return <div className={`app ${dark ? 'dark' : 'light'} ${focusMode ? 'focus-mode' : ''}`}>
    <header className="app-header">
      <button type="button" className="brand" onClick={() => setModal('library')} aria-label="A FILM BY project library">
        <span className="wordmark">A FILM BY</span><span className="wordmark-compact" aria-hidden="true">AFB</span>
      </button>
      <div className="header-project">
        <Dropdown label="Project actions" className="project-menu" items={[
          { label: 'Project library', icon: <FolderOpen size={15} />, action: () => setModal('library') },
          { label: 'New screenplay', icon: <FilePlus2 size={15} />, hint: 'Ctrl+N', action: openNew },
          { label: 'Open file', icon: <FolderOpen size={15} />, hint: 'Ctrl+O', action: () => void importProject() },
          { label: 'Rename project', icon: <PenLine size={15} />, action: () => { setDraftTitle(project.title); setModal('rename') } },
          { label: 'Duplicate project', icon: <Copy size={15} />, action: () => addProject({ ...project, title: `${project.title} (copy)`, id: crypto.randomUUID(), updatedAt: Date.now() }) },
          { label: 'Save locally', icon: <Check size={15} />, hint: 'Ctrl+S', action: () => void persist() },
          { label: 'About A FILM BY', icon: <Info size={15} />, action: () => setModal('about') },
        ]}>
          <span className="project-icon"><FileText size={16} /></span><span className="project-title">{project.title}</span>
        </Dropdown>
        <span className="project-template">{project.template}</span>
      </div>
      <div className="header-actions">
        <button type="button" className="button subtle focus-button" aria-label={focusMode ? 'Exit focus mode' : 'Enter focus mode'} aria-pressed={focusMode} title={focusMode ? 'Exit focus mode' : 'Enter focus mode'} onClick={() => setFocusMode(!focusMode)}>
          {focusMode ? <Minimize size={16} /> : <Maximize size={16} />}<span>{focusMode ? 'Exit focus' : 'Focus'}</span>
        </button>
        <Dropdown label="Export screenplay" align="right" className="export-menu" items={[
          { label: 'Fountain (.fountain)', icon: <FileText size={15} />, action: () => void handleExport('fountain') },
          { label: 'Plain text (.txt)', icon: <FileText size={15} />, action: () => void handleExport('txt') },
          { label: 'Project copy (.filmby)', icon: <FileDown size={15} />, action: () => void handleExport('filmby') },
          { label: 'Print / Save as PDF', icon: <Printer size={15} />, action: () => window.print() },
        ]}>
          <ArrowDownToLine size={16} /><span>Export</span>
        </Dropdown>
      </div>
    </header>
    <div className={`workspace ${!navVisible || focusMode ? 'hide-nav' : ''} ${!inspectorVisible || focusMode ? 'hide-inspector' : ''}`}>
      {navVisible && !focusMode && <aside className="navigator" aria-label="Scene navigator">
        <div className="panel-heading"><div><List size={17} /><h2>Scenes</h2><span className="scene-count">{scenes.length}</span></div><IconButton label="Add scene" onClick={addScene}><Plus size={18} /></IconButton></div>
        <label className="scene-search"><Search size={15} /><input type="search" aria-label="Search scenes" placeholder="Search scenes…" value={sceneFilter} onChange={(event) => setSceneFilter(event.target.value)} /></label>
        <div className="scene-list">
          {visibleScenes.map((scene) => <button type="button" key={scene.id ?? scene.index} className={`scene-link ${scene.index === activeScene?.index ? 'selected' : ''}`} aria-current={scene.index === activeScene?.index ? 'location' : undefined} onClick={() => { jumpTo(scene.index); if (window.innerWidth <= 760) setNavVisible(false) }}>
            <span className="scene-index">{twoDigits(scene.number)}</span>
            <span className="scene-link-text"><strong>{scene.location || scene.text}</strong><small>{[scene.prefix?.replace(/\.$/u, ''), scene.time].filter(Boolean).join(' · ') || 'Scene heading'}</small></span>
          </button>)}
          {!visibleScenes.length && <p className="panel-empty">{sceneFilter ? 'No matching scenes.' : 'Scene headings will appear here.'}</p>}
        </div>
        <button className="sidebar-bottom" type="button" onClick={() => setModal('library')}><FolderOpen size={17} /><span>Project library</span></button>
      </aside>}
      <main className="writing-area">
        <div className="toolbar" aria-label="Writing toolbar">
          <div className="toolbar-group">
            <IconButton label="Toggle scene navigator" pressed={!focusMode && navVisible} onClick={() => { if (focusMode) setFocusMode(false); else setNavVisible(!navVisible) }}><PanelLeft size={17} /></IconButton>
            <span className="toolbar-divider" />
            <IconButton label="Undo" disabled={!editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()}><Undo2 size={17} /></IconButton>
            <IconButton label="Redo" disabled={!editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()}><Redo2 size={17} /></IconButton>
            <span className="toolbar-divider" />
            <Dropdown label="Screenplay element" className="element-menu" toolbar items={elements.map((element) => ({
              label: element.label, hint: element.shortcut ? `Ctrl+${element.shortcut}` : undefined, selected: kind === element.kind,
              action: () => { if (editor) setKind(editor, element.kind) },
            }))}><AlignLeft size={16} /><span>{activeElement.label}</span></Dropdown>
          </div>
          <div className="toolbar-group toolbar-right">
            <IconButton label="Find in screenplay" pressed={findOpen} onClick={() => findOpen ? setFindOpen(false) : openFinder()}><Search size={17} /></IconButton>
            <span className="toolbar-divider" />
            <IconButton label="Toggle inspector" pressed={!focusMode && inspectorVisible} onClick={() => { if (focusMode) setFocusMode(false); else setInspectorVisible(!inspectorVisible) }}><PanelRight size={17} /></IconButton>
          </div>
        </div>
        {findOpen && <div className="find-bar">
          <label className="scene-search"><Search size={15} /><input ref={findInput} aria-label="Find text in screenplay" placeholder="Find in screenplay…" value={findTerm} onChange={(event) => { setFindTerm(event.target.value); setMatchIndex(-1) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); moveMatch(event.shiftKey ? -1 : 1) } }} /></label>
          <span aria-live="polite">{findTerm && (matchIndex >= 0 && matches.length ? `${matchIndex + 1} / ${matches.length}` : `${matches.length} found`)}</span>
          <IconButton label="Previous match" disabled={!matches.length} onClick={() => moveMatch(-1)}><ArrowUp size={16} /></IconButton>
          <IconButton label="Next match" disabled={!matches.length} onClick={() => moveMatch(1)}><ArrowDown size={16} /></IconButton>
          <IconButton label="Close find" onClick={() => { setFindOpen(false); editor?.commands.focus() }}><X size={16} /></IconButton>
        </div>}
        <section className="canvas" aria-label="Screenplay document">
          <div className="paper-stage">
            <div className="paper" style={{ zoom: zoom / 100 }}>
              <EditorContent editor={editor} />
            </div>
          </div>
        </section>
      </main>
      {inspectorVisible && !focusMode && <aside className="inspector" aria-label="Screenplay inspector">
        <div className="panel-heading"><div><Crosshair size={17} /><h2>Inspector</h2></div><IconButton label="Hide inspector" onClick={() => setInspectorVisible(false)}><PanelRight size={16} /></IconButton></div>
        <div className="inspector-tabs" aria-label="Inspector views">
          {(['Scene', 'Characters', 'Notes'] as const).map((item) => <button type="button" key={item} aria-pressed={tab === item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}</button>)}
        </div>
        <div className="inspector-body">
          {tab === 'Scene' && (activeScene ? <>
            <div className="scene-detail-heading"><span className="inspector-eyebrow">Scene {twoDigits(activeNumber)}</span><h3>{activeScene.location || activeScene.text}</h3></div>
            <dl className="scene-facts">
              <div><dt>Setting</dt><dd>{activeScene.prefix?.toUpperCase().startsWith('INT') && !activeScene.prefix.includes('/') ? 'Interior' : activeScene.prefix?.toUpperCase().startsWith('EXT') && !activeScene.prefix.includes('/') ? 'Exterior' : activeScene.prefix || '—'}</dd></div>
              <div><dt>Time</dt><dd className="scene-time">{activeScene.time.toLowerCase() || '—'}</dd></div>
              <div><dt><label htmlFor="scene-status">Status</label></dt><dd><select id="scene-status" value={activeNote.status} onChange={(event) => changeNote({ status: event.target.value as SceneStatus })}>{sceneStatuses.map((status) => <option key={status}>{status}</option>)}</select></dd></div>
            </dl>
            <section className="inspector-section"><h4>In this scene</h4>
              {sceneCharacters.length ? <div className="characters">{sceneCharacters.map((name) => <span key={name}>{name}</span>)}</div> : <p className="panel-empty">No speaking characters.</p>}
            </section>
            <section className="inspector-section scene-notes"><h4><label htmlFor="scene-note">Scene notes</label></h4>
              <textarea id="scene-note" placeholder="Add a note for this scene…" value={activeNote.text} onChange={(event) => changeNote({ text: event.target.value })} />
            </section>
          </> : <p className="panel-empty">Add a scene heading to see its details here.</p>)}
          {tab === 'Characters' && <section className="inspector-section standalone"><h4>Speaking characters</h4>
            {characters.length ? <div className="character-directory">{characters.map((name) => <button type="button" key={name} onClick={() => jumpTo(project.blocks.findIndex((block) => block.kind === 'character' && characterName(block.text) === name))}><span>{name}</span><small>First cue</small></button>)}</div> : <p className="panel-empty">Character cues will appear here.</p>}
          </section>}
          {tab === 'Notes' && <section className="inspector-section scene-notes standalone"><h4><label htmlFor="project-notes">Project notes</label></h4><textarea id="project-notes" placeholder="Write down an idea…" value={project.notes} onChange={(event) => updateProject((previous) => ({ ...previous, notes: event.target.value }))} /></section>}
        </div>
      </aside>}
    </div>
    <footer className="statusbar">
      <div className={`save-status ${saveState}`} role="status">{saveState === 'saved' ? <Check size={14} /> : saveState === 'error' ? <CircleAlert size={14} /> : <span className="saving-dot" />}{saveState === 'saved' ? 'Saved locally' : saveState === 'error' ? 'Save failed' : 'Saving locally…'}</div>
      <div className="script-status"><span>{scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'}</span><span className="status-separator" /><span>{wordCount.toLocaleString()} {wordCount === 1 ? 'word' : 'words'}</span></div>
      <div className="status-actions">
        <span className="paper-size" title="Print paper size">US Letter</span>
        <span className="status-separator" />
        <IconButton label="Zoom out" disabled={zoom === 50} onClick={() => changeZoom(-10)}><Minus size={15} /></IconButton>
        <button className="zoom-label" type="button" title="Reset zoom to 100%" onClick={() => changeWorkspace((previous) => ({ ...previous, zoom: 100 }))}>{zoom}%</button>
        <IconButton label="Zoom in" disabled={zoom === 200} onClick={() => changeZoom(10)}><Plus size={15} /></IconButton>
        <span className="status-separator" />
        <IconButton label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => changeWorkspace((previous) => ({ ...previous, theme: dark ? 'light' : 'dark' }))}>{dark ? <Sun size={16} /> : <Moon size={15} />}</IconButton>
        <IconButton label="Keyboard shortcuts" onClick={() => setModal('shortcuts')}><Keyboard size={17} /></IconButton>
      </div>
    </footer>
    {notice && <div className={`toast ${notice.error ? 'toast-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{notice.error ? <CircleAlert size={18} /> : <Check size={18} />}<span>{notice.text}</span><IconButton label="Dismiss message" onClick={() => setNotice(null)}><X size={16} /></IconButton></div>}
    <input type="file" accept=".fountain,.txt,.filmby" ref={fileInput} hidden onChange={async (event) => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      try { addProject(projectFromFile(file.name, await file.text())) }
      catch (error) { setNotice({ text: `Could not open this screenplay. ${errorMessage(error)}`, error: true }) }
    }} />
    {modal === 'library' && <Modal title="Project library" className="library-modal" onClose={() => setModal(null)}>
      <p className="brand-tagline">Every film begins with a word.</p>
      <div className="library-actions"><button type="button" className="button primary" onClick={openNew}><Plus size={17} />New screenplay</button><button type="button" className="button bordered" onClick={() => void importProject()}><FolderOpen size={17} />Open file</button></div>
      <div className="project-list">
        {[...workspace.projects].sort((a, b) => b.updatedAt - a.updatedAt).map((item) => <button type="button" key={item.id} onClick={() => {
          changeWorkspace((previous) => ({ ...previous, activeId: item.id }))
          setModal(null)
        }}><span className="library-project-icon"><FileText size={21} /></span><span><strong>{item.title}</strong><small>{item.template}</small></span>{item.id === project.id && <Check className="open-project" aria-label="Current project" size={17} />}</button>)}
      </div>
    </Modal>}
    {(modal === 'new' || modal === 'rename') && <Modal title={modal === 'new' ? 'New screenplay' : 'Rename project'} onClose={() => setModal(null)}>
      <form className="project-form" onSubmit={(event) => {
        event.preventDefault()
        const title = draftTitle.trim()
        if (!title) return
        if (modal === 'new') addProject(makeProject(title, template))
        else updateProject((current) => ({ ...current, title }))
        setModal(null)
      }}>
        <label>Title<input autoFocus required maxLength={160} value={draftTitle} placeholder="Untitled Screenplay" onChange={(event) => setDraftTitle(event.target.value)} /></label>
        {modal === 'new' && <label>Template<select value={template} onChange={(event) => setTemplate(event.target.value as Template)}>{templates.map((item) => <option key={item}>{item}</option>)}</select></label>}
        <div className="form-actions"><button type="button" className="button bordered" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="button primary" disabled={!draftTitle.trim()}>{modal === 'new' ? 'Create screenplay' : 'Save title'}</button></div>
      </form>
    </Modal>}
    {modal === 'shortcuts' && <Modal title="Keyboard shortcuts" onClose={() => setModal(null)}>
      <div className="shortcut-list">{[
        ['New screenplay', 'Ctrl+N'], ['Open file', 'Ctrl+O'], ['Save locally', 'Ctrl+S'], ['Save project copy', 'Ctrl+Shift+S'], ['Find in screenplay', 'Ctrl+F'], ['Print / Save as PDF', 'Ctrl+P'],
        ['Advance to the next element', 'Enter'], ['Switch the current element', 'Tab'], ['Leave the editor or exit focus mode', 'Esc'],
        ...elements.filter((element) => element.shortcut).map((element) => [element.label, `Ctrl+${element.shortcut}`]),
      ].map(([label, keys]) => <div key={label}><span>{label}</span><kbd>{keys}</kbd></div>)}</div>
    </Modal>}
    {modal === 'about' && <Modal title="A FILM BY" className="about-modal" onClose={() => setModal(null)}>
      <p className="brand-tagline">Every film begins with a word.</p>
      <div className="about-description">
        <p>A FILM BY is a free, offline-first, professional screenwriting application built for filmmakers, screenwriters and independent storytellers.</p>
        <p>Write with structured screenplay formatting, organize your scenes, and save your work locally.</p>
        <p>No subscriptions. No mandatory accounts. No cloud dependency. Your stories remain yours.</p>
      </div>
    </Modal>}
  </div>
}
