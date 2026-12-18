import { useCallback, useEffect, useEffectEvent, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import { History } from '@tiptap/extension-history'
import type { Editor } from '@tiptap/core'
import { NodeSelection } from '@tiptap/pm/state'
import { message } from '@tauri-apps/plugin-dialog'
import {
  AlignLeft, ArrowDown, ArrowDownToLine, ArrowRight, ArrowUp, AudioLines, BookOpen, Check, ChevronDown, CircleAlert, Clapperboard,
  Copy, Crosshair, FileDown, FilePlus2, FileText, FolderOpen, House, Info, Keyboard, List, Maximize, MessageSquare, Mic, Minimize,
  Minus, Moon, NotebookPen, PanelLeft, PanelRight, Parentheses, PenLine, Plus, Printer, Redo2, Search, SeparatorHorizontal, Sun,
  Timer, Trash2, Undo2, UserRound, Users, Video, X, type LucideIcon,
} from 'lucide-react'
import { DictationPanel, useDictation } from './DictationPanel'
import { editorContent, PageBreak, readBlocks, remapPageLocks, Screenplay, ScreenplayText, ScriptBlock, setKind } from './editor'
import { toFdx } from './fdx'
import { findMatches, FindHighlight, showFindMatch } from './find'
import { HomePage } from './HomePage'
import { lockPages } from './pagination'
import { ProductionReportPage, useProductionPrinting } from './ProductionReport'
import { ProductionTools, type ProductionTab } from './ProductionTools'
import { ScreenplayPages, usePages } from './ScreenplayPages'
import {
  characterName, defaultSceneNote, elements, makeProject, newWorkspace, sceneLabel, sceneStatuses, speakingCharacters, templates, toFountain, toPlainText, words,
  type ElementKind, type Project, type SceneNote, type SceneStatus, type Template, type Workspace,
} from './screenplay'
import { desktop, exportFile, loadWorkspace, openBrowserProject, openDesktopProject, saveWorkspace } from './storage'
import { getStudio, restoreDraft } from './studio'
import { Sprint, WritingTools } from './WritingTools'

const twoDigits = (index: number) => String(index).padStart(2, '0')
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error)
type SaveState = 'saved' | 'pending' | 'error'
type ModalName = 'library' | 'new' | 'rename' | 'delete' | 'shortcuts' | 'about' | 'writingTools'
const inspectorTabs = { Scene: Clapperboard, Characters: Users, Notes: NotebookPen }
type InspectorTab = keyof typeof inspectorTabs
type WriterPanel = 'navigator' | 'inspector'
const compactWriterQuery = '(max-width: 1400px)'
const elementIcons = {
  scene: Clapperboard,
  action: AlignLeft,
  character: UserRound,
  dialogue: MessageSquare,
  parenthetical: Parentheses,
  transition: ArrowRight,
  shot: Video,
  pageBreak: SeparatorHorizontal,
} satisfies Record<ElementKind, LucideIcon>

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
    const close = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setExpanded(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
    }
  }, [expanded])

  return <div
    className={`dropdown ${className}`}
    ref={root}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && expanded) {
        event.preventDefault()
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
  const startedOnBackdrop = useRef(false)
  function isBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
  }
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => { if (element?.open) element.close() }
  }, [])
  return <dialog ref={dialog} className={`modal ${className}`} aria-label={title}
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onPointerDown={(event) => { startedOnBackdrop.current = event.button === 0 && isBackdrop(event) }}
    onClick={(event) => {
      const dismiss = startedOnBackdrop.current && isBackdrop(event)
      startedOnBackdrop.current = false
      if (dismiss) onClose()
    }}>
    <div className="modal-heading"><h2>{title}</h2><IconButton label="Close dialog" onClick={onClose}><X size={18} /></IconButton></div>
    {children}
  </dialog>
}

export function App() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('pending')
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const [recoveryBlocked, setRecoveryBlocked] = useState(false)
  const [homeOpen, setHomeOpen] = useState(true)
  const [plannerOpen, setPlannerOpen] = useState(false)
  const [productionTab, setProductionTab] = useState<ProductionTab>('Shot list')
  const [modal, setModal] = useState<ModalName | null>(null)
  const [closeWithoutSaving, setCloseWithoutSaving] = useState<(() => Promise<void>) | null>(null)
  const latest = useRef<Workspace | null>(null)
  const saved = useRef<Workspace | null>(null)
  const firstEdit = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!notice || notice.error) return
    const timeout = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(timeout)
  }, [notice])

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
          if (latest.current === saved.current) return
          const discard = 'Discard changes'
          const choice = await message('The latest changes could not be saved locally. Close and discard them?', {
            title: 'Unsaved changes', kind: 'warning', buttons: { ok: discard, cancel: 'Keep editing' },
          })
          if (choice !== discard) event.preventDefault()
        } catch {
          event.preventDefault()
          setCloseWithoutSaving(() => () => current.destroy())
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
    homeOpen={homeOpen}
    setHomeOpen={setHomeOpen}
    plannerOpen={plannerOpen}
    setPlannerOpen={setPlannerOpen}
    productionTab={productionTab}
    setProductionTab={setProductionTab}
    modal={modal}
    setModal={setModal}
    closeWithoutSaving={closeWithoutSaving}
    dismissClosePrompt={() => setCloseWithoutSaving(null)}
    key={workspace.activeId}
  />
}

function Writer({ project, workspace, changeWorkspace, saveState, persist, notice, setNotice,
  homeOpen, setHomeOpen, plannerOpen, setPlannerOpen, productionTab, setProductionTab, modal, setModal,
  closeWithoutSaving, dismissClosePrompt }: {
  project: Project
  workspace: Workspace
  changeWorkspace: (update: (previous: Workspace) => Workspace) => void
  saveState: SaveState
  persist: () => Promise<void>
  notice: { text: string; error?: boolean } | null
  setNotice: (value: { text: string; error?: boolean } | null) => void
  homeOpen: boolean
  setHomeOpen: (open: boolean) => void
  plannerOpen: boolean
  setPlannerOpen: (open: boolean) => void
  productionTab: ProductionTab
  setProductionTab: (tab: ProductionTab) => void
  modal: ModalName | null
  setModal: (modal: ModalName | null) => void
  closeWithoutSaving: (() => Promise<void>) | null
  dismissClosePrompt: () => void
}) {
  const [position, setPosition] = useState(0)
  const [kind, setCurrentKind] = useState<ElementKind>('scene')
  const [draftTitle, setDraftTitle] = useState('')
  const [template, setTemplate] = useState<Template>('Feature film')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [focusMode, setFocusMode] = useState(false)
  const [compactWriter, setCompactWriter] = useState(() => window.matchMedia(compactWriterQuery).matches)
  const [dockedPanels, setDockedPanels] = useState({ navigator: true, inspector: true })
  const [overlayPanel, setOverlayPanel] = useState<WriterPanel | null>(null)
  const [tab, setTab] = useState<InspectorTab>('Scene')
  const [sceneFilter, setSceneFilter] = useState('')
  const [findOpen, setFindOpen] = useState(false)
  const [findTerm, setFindTerm] = useState('')
  const [matchIndex, setMatchIndex] = useState(-1)
  const [dictationOpen, setDictationOpen] = useState(false)
  const [preview, setPreview] = useState(false)
  const [sprintOpen, setSprintOpen] = useState(false)
  const [editorGeneration, setEditorGeneration] = useState(0)
  const studio = getStudio(project)
  const pages = usePages(project)
  const { report, reportRef, printReport, printScreenplay } = useProductionPrinting()
  const dictationTrigger = useRef<HTMLButtonElement>(null)
  const plannerButton = useRef<HTMLButtonElement>(null)
  const plannerHeading = useRef<HTMLHeadingElement>(null)
  const plannerWorkspace = useRef<HTMLElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const findInput = useRef<HTMLInputElement>(null)
  const navVisible = !focusMode && (compactWriter ? overlayPanel === 'navigator' : dockedPanels.navigator)
  const inspectorVisible = !focusMode && (compactWriter ? overlayPanel === 'inspector' : dockedPanels.inspector)

  useEffect(() => {
    if (!homeOpen && plannerOpen) plannerHeading.current?.focus()
  }, [homeOpen, plannerOpen])

  useEffect(() => {
    plannerWorkspace.current?.scrollTo(0, 0)
  }, [productionTab])

  useEffect(() => {
    const query = window.matchMedia(compactWriterQuery)
    const resize = (event: MediaQueryListEvent) => setCompactWriter(event.matches)
    query.addEventListener('change', resize)
    setCompactWriter(query.matches)
    return () => query.removeEventListener('change', resize)
  }, [])

  const updateProject = (update: (current: Project) => Project) => changeWorkspace((previous) => ({
    ...previous,
    projects: previous.projects.map((existing) => existing.id === project.id ? { ...update(existing), updatedAt: Date.now() } : existing),
  }))

  const syncSelection = ({ editor }: { editor: Editor }) => {
    const selection = editor.state.selection
    const { $from } = selection
    setPosition($from.index(0))
    setCurrentKind(selection instanceof NodeSelection && selection.node.type.name === 'pageBreak' ? 'pageBreak' : $from.parent.attrs.kind ?? 'action')
  }

  const editor = useEditor({
    extensions: [Screenplay, ScreenplayText, ScriptBlock, PageBreak, History, FindHighlight],
    content: editorContent(project.blocks),
    injectCSS: false,
    autofocus: !homeOpen && !plannerOpen && project.blocks.length === 1 && !project.blocks[0].text ? 'start' : false,
    editorProps: { attributes: { 'aria-label': 'Screenplay editor', 'aria-multiline': 'true', role: 'textbox', spellcheck: 'true' } },
    onUpdate: ({ editor: current, transaction, appendedTransactions }) => {
      setMatchIndex(-1)
      syncSelection({ editor: current })
      updateProject((previous) => {
        const updated = { ...previous, blocks: readBlocks(current) }
        if (previous.studio?.locks.length) {
          updated.studio = { ...previous.studio, locks: remapPageLocks(previous.studio.locks, transaction, appendedTransactions, current) }
        }
        return updated
      })
    },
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
  }, [editorGeneration])
  const dictation = useDictation(editor)
  const closeDictationSession = dictation.close
  useEffect(() => {
    if ((modal || homeOpen || plannerOpen) && dictationOpen) {
      closeDictationSession()
      setDictationOpen(false)
    }
  }, [modal, homeOpen, plannerOpen, dictationOpen, closeDictationSession])

  const scenes = project.blocks.flatMap((block, index) => {
    if (block.kind !== 'scene') return []
    const label = sceneLabel(block.text)
    return [{ ...block, index, ...label, title: label.location.toUpperCase() || 'Untitled scene' }]
  })
  const sceneIndex = scenes.findLastIndex((scene) => scene.index <= position)
  const activeScene = scenes[sceneIndex]
  const activeNumber = sceneIndex + 1
  const activeNote = activeScene?.id ? Object.hasOwn(project.sceneNotes, activeScene.id) ? project.sceneNotes[activeScene.id] : defaultSceneNote : defaultSceneNote
  const productionScenes = scenes.flatMap((scene, index) => scene.id ? [{
    id: scene.id, number: index + 1, heading: scene.text.trim() || scene.title, location: scene.location.toUpperCase(),
    characters: speakingCharacters(project.blocks.slice(scene.index + 1, scenes[index + 1]?.index)),
  }] : [])
  const characters = speakingCharacters(project.blocks)
  const sceneCharacters = productionScenes[sceneIndex]?.characters ?? []
  const wordCount = project.blocks.reduce((count, block) => count + words(block.text), 0)
  const matches = findOpen && editor ? findMatches(editor.state.doc, findTerm) : []
  const currentMatch = matchIndex < matches.length ? matchIndex : -1
  const deleteProject = workspace.projects.find(({ id }) => id === deleteId)

  function jumpTo(index: number) {
    if (!editor) return
    const selectScene = () => editor.state.doc.forEach((_node, offset, nodeIndex) => {
      if (index === nodeIndex) editor.chain().focus().setTextSelection(offset + 1).scrollIntoView().run()
    })
    if (preview) {
      setPreview(false)
      window.requestAnimationFrame(selectScene)
    } else selectScene()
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
    updateProject((current) => {
      const note = Object.hasOwn(current.sceneNotes, id) ? current.sceneNotes[id] : defaultSceneNote
      return { ...current, sceneNotes: { ...current.sceneNotes, [id]: { ...note, ...update } } }
    })
  }

  function addProject(next: Project) {
    if (homeOpen) setPlannerOpen(false)
    changeWorkspace((previous) => ({ ...previous, activeId: next.id, projects: [next, ...previous.projects] }))
    setHomeOpen(false)
    setModal(null)
  }

  function openProject(id: string) {
    if (id !== project.id) {
      changeWorkspace((previous) => ({ ...previous, activeId: id }))
    } else if (homeOpen) {
      window.requestAnimationFrame(() => editor?.commands.focus())
    }
    if (homeOpen) {
      setPlannerOpen(false)
      setPreview(false)
    }
    setHomeOpen(false)
    setModal(null)
  }

  function goHome() {
    setHomeOpen(true)
    window.requestAnimationFrame(() => document.getElementById('home-title')?.focus())
  }

  function removeProject(id: string) {
    changeWorkspace((previous) => {
      const remaining = previous.projects.filter((item) => item.id !== id)
      if (!remaining.length) remaining.push(makeProject('Untitled Screenplay'))
      const mostRecent = remaining.reduce((latest, item) => item.updatedAt > latest.updatedAt ? item : latest)
      return { ...previous, projects: remaining, activeId: previous.activeId === id ? mostRecent.id : previous.activeId }
    })
    setDeleteId(null)
    setModal('library')
  }

  function togglePanel(panel: WriterPanel) {
    if (focusMode) setFocusMode(false)
    if (compactWriter) setOverlayPanel((previous) => !focusMode && previous === panel ? null : panel)
    else setDockedPanels((previous) => ({ ...previous, [panel]: focusMode || !previous[panel] }))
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

  async function download(title: string, format: 'fountain' | 'txt' | 'filmby' | 'fdx', contents: string) {
    try {
      const filename = await exportFile(title, format, contents)
      if (filename) setNotice({ text: `Exported ${filename}` })
    } catch (error) {
      setNotice({ text: `Export failed. ${errorMessage(error)}`, error: true })
    }
  }

  function handleExport(format: 'fountain' | 'txt' | 'filmby' | 'fdx') {
    const render = { fountain: toFountain, txt: toPlainText, fdx: toFdx, filmby: (value: Project) => JSON.stringify(value, null, 2) }
    return download(project.title, format, render[format](project))
  }

  function changeZoom(delta: number) {
    changeWorkspace((previous) => ({ ...previous, zoom: Math.max(50, Math.min(200, previous.zoom + delta)) }))
  }

  function openFinder() {
    setPreview(false)
    setFindOpen(true)
    window.requestAnimationFrame(() => {
      findInput.current?.focus()
      findInput.current?.select()
    })
  }

  function moveMatch(direction: number) {
    if (!editor || !matches.length) return
    const next = currentMatch < 0 ? (direction > 0 ? 0 : matches.length - 1) : (currentMatch + direction + matches.length) % matches.length
    setMatchIndex(next)
    showFindMatch(editor, matches[next])
  }

  function closeFinder() {
    setFindOpen(false)
    setMatchIndex(-1)
    if (editor) showFindMatch(editor, null)
  }

  function closeDictation() {
    closeDictationSession()
    setDictationOpen(false)
    dictationTrigger.current?.focus()
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.isComposing || event.defaultPrevented || modal || document.querySelector('dialog[open]')) return
    if (!homeOpen && !plannerOpen && !preview && event.key === 'F8' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      event.preventDefault()
      if (!event.repeat) {
        setDictationOpen(true)
        dictation.toggle()
      }
      return
    }
    if (event.key === 'Escape' && !homeOpen) {
      if (plannerOpen) {
        setPlannerOpen(false)
        plannerButton.current?.focus()
      } else if (dictationOpen) closeDictation()
      else if (findOpen) { closeFinder(); editor?.commands.focus() }
      else if (preview) setPreview(false)
      else if (focusMode) setFocusMode(false)
      else if (compactWriter && overlayPanel) setOverlayPanel(null)
      return
    }
    if ((!event.ctrlKey && !event.metaKey) || event.altKey) return
    const key = event.key.toLowerCase()
    if ((event.shiftKey && key !== 's') || ((homeOpen || plannerOpen) && key === 'f')) return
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
  })
  useEffect(() => {
    const handleKeys = (event: KeyboardEvent) => onKeyDown(event)
    window.addEventListener('keydown', handleKeys)
    return () => window.removeEventListener('keydown', handleKeys)
  }, [])

  const visibleScenes = scenes.map((scene, index) => ({ ...scene, number: index + 1 })).filter((scene) => (scene.text.trim() || scene.title).toLowerCase().includes(sceneFilter.trim().toLowerCase()))
  const activeElement = elements.find((element) => element.kind === kind) ?? elements[1]
  const ActiveElementIcon = elementIcons[activeElement.kind]
  const zoom = workspace.zoom
  const dark = workspace.theme === 'dark'
  const planningCrew = !homeOpen && plannerOpen && productionTab === '24 Crafts'
  const newProjectLabel = planningCrew ? 'New story' : 'New screenplay'

  const toggleTheme = () => changeWorkspace((previous) => ({ ...previous, theme: previous.theme === 'dark' ? 'light' : 'dark' }))

  return <div className={`app ${dark ? 'dark' : 'light'} ${homeOpen ? 'home-view' : ''} ${focusMode ? 'focus-mode' : ''}`} data-production-report={report ? '' : undefined}>
    {homeOpen && <HomePage projects={workspace.projects} dark={dark} openProject={openProject} resume={() => openProject(project.id)}
      newScreenplay={openNew} openFile={() => void importProject()} openLibrary={() => setModal('library')} toggleTheme={toggleTheme} />}
    <header className="app-header">
      <button type="button" className="brand" onClick={goHome} aria-label="A FILM BY home" title="Home">
        <span className="wordmark">A FILM BY</span><span className="wordmark-compact" aria-hidden="true">AFB</span>
      </button>
      <div className="header-project">
        <Dropdown label="Project actions" className="project-menu" items={[
          { label: 'Home', icon: <House size={15} />, action: goHome },
          { label: 'Project library', icon: <FolderOpen size={15} />, action: () => setModal('library') },
          { label: 'New screenplay', icon: <FilePlus2 size={15} />, hint: 'Ctrl+N', action: openNew },
          { label: 'Open file', icon: <FolderOpen size={15} />, hint: 'Ctrl+O', action: () => void importProject() },
          { label: 'Rename project', icon: <PenLine size={15} />, action: () => { setDraftTitle(project.title); setModal('rename') } },
          { label: 'Duplicate project', icon: <Copy size={15} />, action: () => addProject({ ...project, title: `${project.title} (copy)`, id: crypto.randomUUID(), updatedAt: Date.now() }) },
          { label: 'Screenplay tools', icon: <BookOpen size={15} />, action: () => { setPlannerOpen(false); setModal('writingTools') } },
          { label: 'Writing sprint', icon: <Timer size={15} />, action: () => { setPlannerOpen(false); setSprintOpen(true) } },
          { label: 'Save locally', icon: <Check size={15} />, hint: 'Ctrl+S', action: () => void persist() },
          { label: 'About A FILM BY', icon: <Info size={15} />, action: () => setModal('about') },
        ]}>
          <span className="project-icon"><FileText size={16} /></span><span className="project-title">{project.title}</span>
        </Dropdown>
        <span className="project-template">{project.template}</span>
      </div>
      <div className="header-actions">
        <button ref={plannerButton} type="button" className="button bordered planner-button" aria-controls="production-workspace"
          aria-label={plannerOpen ? 'Back to writing' : 'Production planner'} title={plannerOpen ? 'Back to writing' : 'Production planner'}
          onClick={() => { setPlannerOpen(!plannerOpen); if (plannerOpen) plannerButton.current?.focus() }}>
          {plannerOpen ? <PenLine size={16} /> : <Clapperboard size={16} />}<span>{plannerOpen ? 'Back to writing' : 'Production planner'}</span>
        </button>
        <button type="button" className="button subtle focus-button" data-unavailable={plannerOpen || undefined} aria-label={focusMode ? 'Exit focus mode' : 'Enter focus mode'} aria-pressed={focusMode} title={focusMode ? 'Exit focus mode' : 'Enter focus mode'} disabled={plannerOpen} onClick={() => setFocusMode(!focusMode)}>
          {focusMode ? <Minimize size={16} /> : <Maximize size={16} />}<span>{focusMode ? 'Exit focus' : 'Focus'}</span>
        </button>
        <Dropdown label="Export screenplay" align="right" className="export-menu" items={[
          { label: 'Fountain (.fountain)', icon: <FileText size={15} />, action: () => void handleExport('fountain') },
          { label: 'Final Draft (.fdx)', icon: <FileText size={15} />, action: () => void handleExport('fdx') },
          { label: 'Plain text (.txt)', icon: <FileText size={15} />, action: () => void handleExport('txt') },
          { label: 'Project copy (.filmby)', icon: <FileDown size={15} />, action: () => void handleExport('filmby') },
          { label: 'Print / Save as PDF', icon: <Printer size={15} />, action: printScreenplay },
        ]}>
          <ArrowDownToLine size={16} /><span>Export</span>
        </Dropdown>
      </div>
    </header>
    <div hidden={plannerOpen} className={`workspace ${navVisible ? '' : 'hide-nav'} ${inspectorVisible ? '' : 'hide-inspector'}`}>
      {navVisible && <aside className="navigator" aria-label="Scene navigator">
        <div className="panel-heading"><div><span className="icon-tile"><List size={16} aria-hidden="true" /></span><h2>Scenes</h2><span className="scene-count">{scenes.length}</span></div><IconButton label="Add scene" onClick={addScene}><Plus size={18} /></IconButton></div>
        <label className="scene-search"><Search size={15} /><input type="search" aria-label="Search scenes" placeholder="Search scenes…" value={sceneFilter} onChange={(event) => setSceneFilter(event.target.value)} /></label>
        <div className="scene-list">
          {visibleScenes.map((scene) => <button type="button" key={scene.id ?? scene.index} className={`scene-link ${scene.index === activeScene?.index ? 'selected' : ''}`} aria-current={scene.index === activeScene?.index ? 'location' : undefined} onClick={() => { jumpTo(scene.index); if (compactWriter) setOverlayPanel(null) }}>
            <span className="scene-index">{twoDigits(scene.number)}</span>
            <span className="scene-link-text"><strong>{scene.title}</strong><small>{[scene.prefix?.replace(/\.$/u, ''), scene.time].filter(Boolean).join(' · ') || 'Scene heading'}</small></span>
          </button>)}
          {!visibleScenes.length && <p className="panel-empty">{sceneFilter ? 'No matching scenes.' : 'Scene headings will appear here.'}</p>}
        </div>
        <button className="sidebar-bottom" type="button" onClick={() => setModal('library')}><FolderOpen size={17} /><span>Project library</span></button>
      </aside>}
      <main className="writing-area">
        {preview ? <div className="toolbar preview-toolbar">
          <button type="button" className="button bordered" onClick={() => setPreview(false)}><PenLine size={16} />Back to writing</button>
          <button type="button" className="button subtle" onClick={printScreenplay}><Printer size={16} />Print / Save as PDF</button>
        </div> : <div className="toolbar" aria-label="Writing toolbar">
          <div className="toolbar-group">
            <IconButton label="Toggle scene navigator" pressed={navVisible} onClick={() => togglePanel('navigator')}><PanelLeft size={17} /></IconButton>
            <span className="toolbar-divider" />
            <IconButton label="Undo" disabled={!editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()}><Undo2 size={17} /></IconButton>
            <IconButton label="Redo" disabled={!editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()}><Redo2 size={17} /></IconButton>
            <span className="toolbar-divider" />
            <Dropdown label="Screenplay element" className="element-menu" toolbar items={elements.map((element) => {
              const ElementIcon = elementIcons[element.kind]
              return {
                label: element.label, icon: <ElementIcon size={16} aria-hidden="true" />,
                hint: element.shortcut ? `Ctrl+${element.shortcut}` : undefined, selected: kind === element.kind,
                action: () => { if (editor) setKind(editor, element.kind) },
              }
            })}><ActiveElementIcon size={16} aria-hidden="true" /><span>{activeElement.label}</span></Dropdown>
          </div>
          <div className="toolbar-group toolbar-right">
            <button ref={dictationTrigger} type="button" className="icon-button dictation-trigger" aria-label="Dictation controls" aria-expanded={dictationOpen} aria-controls={dictationOpen ? 'dictation-panel' : undefined} title="Dictation controls (F8)" onClick={() => dictationOpen ? closeDictation() : setDictationOpen(true)}>
              {dictation.status.phase === 'listening' ? <AudioLines size={17} /> : <Mic size={17} />}
            </button>
            <IconButton label="Find in screenplay" pressed={findOpen} onClick={() => findOpen ? closeFinder() : openFinder()}><Search size={17} /></IconButton>
            <span className="toolbar-divider" />
            <IconButton label="Toggle inspector" pressed={inspectorVisible} onClick={() => togglePanel('inspector')}><PanelRight size={17} /></IconButton>
          </div>
        </div>}
        <Sprint open={sprintOpen} wordCount={wordCount} close={() => setSprintOpen(false)} />
        {dictationOpen && <DictationPanel dictation={dictation} onClose={closeDictation} />}
        {findOpen && <div className="find-bar">
          <label className="scene-search"><Search size={15} /><input ref={findInput} aria-label="Find text in screenplay" placeholder="Find in screenplay…" value={findTerm} onChange={(event) => {
            setFindTerm(event.target.value)
            setMatchIndex(-1)
            if (editor) showFindMatch(editor, null)
          }} onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              moveMatch(event.shiftKey ? -1 : 1)
            }
          }} /></label>
          <span aria-live="polite">{findTerm && (currentMatch >= 0 ? `${currentMatch + 1} / ${matches.length}` : `${matches.length} found`)}</span>
          <IconButton label="Previous match" disabled={!matches.length} onClick={() => moveMatch(-1)}><ArrowUp size={16} /></IconButton>
          <IconButton label="Next match" disabled={!matches.length} onClick={() => moveMatch(1)}><ArrowDown size={16} /></IconButton>
          <IconButton label="Close find" onClick={() => { closeFinder(); editor?.commands.focus() }}><X size={16} /></IconButton>
        </div>}
        <section className="canvas" aria-label="Screenplay document">
          <div className="paper-stage" hidden={preview}>
            <div className="paper" style={{ zoom: zoom / 100 }}>
              <EditorContent editor={editor} />
            </div>
          </div>
          <ScreenplayPages project={project} pages={pages} visible={preview} zoom={zoom} />
        </section>
      </main>
      {inspectorVisible && <aside className="inspector" aria-label="Screenplay inspector">
        <div className="panel-heading"><div><span className="icon-tile"><Crosshair size={16} aria-hidden="true" /></span><h2>Inspector</h2></div><IconButton label="Hide inspector" onClick={() => togglePanel('inspector')}><PanelRight size={16} /></IconButton></div>
        <div className="inspector-tabs" aria-label="Inspector views">
          {(Object.keys(inspectorTabs) as InspectorTab[]).map((item) => {
            const TabIcon = inspectorTabs[item]
            return <button type="button" key={item} aria-pressed={tab === item} onClick={() => setTab(item)}><TabIcon size={14} aria-hidden="true" />{item}</button>
          })}
        </div>
        <div className="inspector-body">
          {tab === 'Scene' && (activeScene ? <>
            <div className="scene-detail-heading"><span className="inspector-eyebrow">Scene {twoDigits(activeNumber)}</span><h3>{activeScene.title}</h3></div>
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
          </> : <p className="panel-empty">Select a scene to see its details here.</p>)}
          {tab === 'Characters' && <section className="inspector-section standalone"><h4>Speaking characters</h4>
            {characters.length ? <div className="character-directory">{characters.map((name) => <button type="button" key={name} onClick={() => jumpTo(project.blocks.findIndex((block) => block.kind === 'character' && characterName(block.text) === name))}><span>{name}</span><small>First cue</small></button>)}</div> : <p className="panel-empty">Character cues will appear here.</p>}
          </section>}
          {tab === 'Notes' && <section className="inspector-section scene-notes standalone"><h4><label htmlFor="project-notes">Project notes</label></h4><textarea id="project-notes" placeholder="Write down an idea…" value={project.notes} onChange={(event) => updateProject((previous) => ({ ...previous, notes: event.target.value }))} /></section>}
        </div>
      </aside>}
    </div>
    <main id="production-workspace" ref={plannerWorkspace} className="production-workspace" hidden={!plannerOpen} aria-labelledby="production-title">
      <ProductionTools production={studio.production} scenes={productionScenes} title={project.title} headingRef={plannerHeading}
        tab={productionTab} onTabChange={setProductionTab} chooseStory={() => setModal('library')} newStory={openNew}
        printReport={(selection) => {
          void printReport({ ...selection, projectTitle: project.title, paper: studio.layout.paper, production: studio.production, scenes: productionScenes })
            .catch((error) => setNotice({ text: `Could not print this report. ${errorMessage(error)}`, error: true }))
        }}
        update={(change) => updateProject((current) => {
          const currentStudio = getStudio(current)
          return { ...current, studio: { ...currentStudio, production: change(currentStudio.production) } }
        })}
        exportSheet={(name, contents) => { void download(name, 'txt', contents) }} />
    </main>
    {report && <ProductionReportPage report={report} reportRef={reportRef} />}
    <footer className="statusbar">
      <div className={`save-status ${saveState}`} role="status">{saveState === 'saved' ? <Check size={14} /> : saveState === 'error' ? <CircleAlert size={14} /> : <span className="saving-dot" />}<span className="save-status-text">{saveState === 'saved' ? 'Saved locally' : saveState === 'error' ? 'Save failed' : 'Saving locally…'}</span></div>
      {!plannerOpen && <div className="script-status"><span>{scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'}</span><span className="status-separator" /><span>{wordCount.toLocaleString()} {wordCount === 1 ? 'word' : 'words'}</span></div>}
      <div className="status-actions">
        {!plannerOpen && <>
          <button className="page-toggle" aria-label="Toggle page preview" aria-pressed={preview} type="button" title={studio.layout.paper === 'letter' ? 'Preview US Letter pages' : 'Preview A4 pages'} onClick={() => {
            if (!preview) {
              if (dictationOpen) closeDictation()
              if (findOpen) closeFinder()
            }
            setPreview(!preview)
          }}><BookOpen size={14} /><span>{pages.length} {pages.length === 1 ? 'page' : 'pages'}</span></button>
          <span className="status-separator" />
          <div className="zoom-controls" role="group" aria-label="Zoom controls">
            <IconButton label="Zoom out" disabled={zoom === 50} onClick={() => changeZoom(-10)}><Minus size={15} /></IconButton>
            <button className="zoom-label" type="button" title="Reset zoom to 100%" onClick={() => changeWorkspace((previous) => ({ ...previous, zoom: 100 }))}>{zoom}%</button>
            <IconButton label="Zoom in" disabled={zoom === 200} onClick={() => changeZoom(10)}><Plus size={15} /></IconButton>
          </div>
          <span className="status-separator" />
        </>}
        <IconButton label={dark ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>{dark ? <Sun size={16} /> : <Moon size={15} />}</IconButton>
        <IconButton label="Keyboard shortcuts" onClick={() => setModal('shortcuts')}><Keyboard size={17} /></IconButton>
      </div>
    </footer>
    {notice && <div className={`toast ${notice.error ? 'toast-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{notice.error ? <CircleAlert size={18} /> : <Check size={18} />}<span>{notice.text}</span><IconButton label="Dismiss message" onClick={() => setNotice(null)}><X size={16} /></IconButton></div>}
    <input type="file" accept=".fountain,.txt,.filmby,.fdx,.pdf" ref={fileInput} hidden onChange={async (event) => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      try { addProject(await openBrowserProject(file)) }
      catch (error) { setNotice({ text: `Could not open this screenplay. ${errorMessage(error)}`, error: true }) }
    }} />
    {modal === 'writingTools' && <Modal title="Screenplay tools" className="studio-modal" onClose={() => setModal(null)}>
      <WritingTools project={project} onUpdate={updateProject}
        onPreview={() => { closeFinder(); setPreview(true); setModal(null) }}
        onLock={() => lockPages(pages, project.blocks)}
        onRestore={(draft) => {
          updateProject((current) => restoreDraft(current, draft))
          setEditorGeneration((generation) => generation + 1)
          setModal(null)
        }} />
    </Modal>}
    {modal === 'library' && <Modal title="Project library" className="library-modal" onClose={() => setModal(null)}>
      <p className="brand-tagline">Every film begins with a word.</p>
      <div className="library-actions"><button type="button" className="button primary" onClick={openNew}><Plus size={17} />New screenplay</button><button type="button" className="button bordered" onClick={() => void importProject()}><FolderOpen size={17} />Open file</button></div>
      <div className="project-list">
        {[...workspace.projects].sort((a, b) => b.updatedAt - a.updatedAt).map((item) => <div className="project-row" key={item.id}>
          <button type="button" className="project-open" onClick={() => openProject(item.id)}><span className="icon-tile"><FileText size={18} aria-hidden="true" /></span><span><strong>{item.title}</strong><small>{item.template}</small></span>{item.id === project.id && <Check className="open-project" aria-label="Current project" size={17} />}</button>
          <IconButton label={`Delete ${item.title}`} onClick={() => { setDeleteId(item.id); setModal('delete') }}><Trash2 size={16} /></IconButton>
        </div>)}
      </div>
    </Modal>}
    {closeWithoutSaving && <Modal title="Unsaved changes" onClose={dismissClosePrompt}>
      <p className="delete-description">The latest changes could not be saved locally. Close and discard them?</p>
      <div className="form-actions">
        <button autoFocus type="button" className="button bordered" onClick={dismissClosePrompt}>Keep editing</button>
        <button type="button" className="button primary" onClick={() => void closeWithoutSaving().catch((error: unknown) => {
          dismissClosePrompt()
          setNotice({ text: `Could not close the window. ${errorMessage(error)}`, error: true })
        })}>Discard changes</button>
      </div>
    </Modal>}
    {modal === 'delete' && deleteProject && <Modal title="Delete screenplay" onClose={() => setModal('library')}>
      <p className="delete-description">Delete <strong>{deleteProject.title}</strong>, its notes, and its production records from the project library?</p>
      <div className="form-actions">
        <button type="button" autoFocus className="button bordered" onClick={() => setModal('library')}>Cancel</button>
        <button type="button" className="button primary" onClick={() => removeProject(deleteProject.id)}>Delete screenplay</button>
      </div>
    </Modal>}
    {(modal === 'new' || modal === 'rename') && <Modal title={modal === 'new' ? newProjectLabel : 'Rename project'} onClose={() => setModal(null)}>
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
        <div className="form-actions"><button type="button" className="button bordered" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="button primary" disabled={!draftTitle.trim()}>{modal === 'new' ? (planningCrew ? 'Create story' : 'Create screenplay') : 'Save title'}</button></div>
      </form>
    </Modal>}
    {modal === 'shortcuts' && <Modal title="Keyboard shortcuts" onClose={() => setModal(null)}>
      <div className="shortcut-list">{[
        ['New screenplay', 'Ctrl+N'], ['Open file', 'Ctrl+O'], ['Save locally', 'Ctrl+S'], ['Save project copy', 'Ctrl+Shift+S'], ['Find in screenplay', 'Ctrl+F'], ['Print / Save as PDF', 'Ctrl+P'],
        ['Undo', 'Ctrl+Z'], ['Redo', 'Ctrl+Y'], ['Start or stop dictation', 'F8'],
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
