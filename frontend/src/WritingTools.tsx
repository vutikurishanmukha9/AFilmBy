import { useEffect, useState, type FormEvent } from 'react'
import { compareDraft, getStudio, makeDraft, revisionColors, setTitleField, titleField, titlePageFields,
  type Draft, type PageLock, type PageSettings, type Revision, type Studio,
} from './studio'
import { untitledScreenplay, type Project } from './screenplay'

const tabs = ['Title page', 'Layout', 'Draft history', 'Revisions'] as const
type Update = (change: (project: Project) => Project) => void

export function WritingTools({ project, onUpdate, onRestore, onPreview, onLock }: {
  project: Project; onUpdate: Update; onRestore: (draft: Draft) => void;
  onPreview: () => void; onLock: () => PageLock[];
}) {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Title page')
  const [draftTitle, setDraftTitle] = useState(project.title)
  const studio = getStudio(project)
  const updateStudio = (edit: (current: Studio) => Studio) => onUpdate((current) => ({ ...current, studio: edit(getStudio(current)) }))
  const updateLayout = (edit: Partial<PageSettings>) => updateStudio((current) => ({ ...current, layout: { ...current.layout, ...edit } }))

  return <div className="studio-tools">
    <div className="studio-tabs" aria-label="Screenplay tools">
      {tabs.map((item) => <button type="button" key={item} aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}
    </div>
    {tab === 'Title page' && <div className="studio-grid">
      <label>Screenplay title<input value={draftTitle} maxLength={160} onChange={(event) => {
        const title = event.currentTarget.value
        setDraftTitle(title)
        onUpdate((current) => ({ ...current, title: title.trim() || untitledScreenplay }))
      }} onBlur={() => setDraftTitle(project.title)} /></label>
      {titlePageFields.map((field) => <label key={field}>{field}
        <textarea rows={2} value={titleField(project.titlePage, field)} onChange={(event) => {
          const value = event.currentTarget.value
          onUpdate((current) => ({ ...current, titlePage: setTitleField(current.titlePage, field, value) }))
        }} />
      </label>)}
      <label className="studio-check"><input type="checkbox" checked={studio.layout.titlePage} onChange={(event) => updateLayout({ titlePage: event.currentTarget.checked })} /> Include title page in preview and PDF</label>
      <div><button type="button" className="button bordered" onClick={onPreview}>Preview pages</button></div>
    </div>}
    {tab === 'Layout' && <fieldset className="studio-grid studio-fieldset">
      <legend>Screenplay page settings</legend>
      {studio.locks.length > 0 && <p className="studio-full">Page geometry is fixed while pages are locked. Unlock pages in Revisions to change it.</p>}
      <label>Paper size<select value={studio.layout.paper} disabled={!!studio.locks.length} onChange={(event) => updateLayout({ paper: event.currentTarget.value as PageSettings['paper'] })}><option value="letter">US Letter</option><option value="a4">A4</option></select></label>
      <label>Font size<select value={studio.layout.fontSize} disabled={!!studio.locks.length} onChange={(event) => updateLayout({ fontSize: Number(event.currentTarget.value) })}>{[10, 11, 12, 13, 14, 15, 16].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Line spacing<select value={studio.layout.lineSpacing} disabled={!!studio.locks.length} onChange={(event) => updateLayout({ lineSpacing: Number(event.currentTarget.value) })}>{[1, 1.1, 1.2, 1.35, 1.5, 1.6].map((value) => <option key={value}>{value}</option>)}</select></label>
      {(['left', 'right', 'top', 'bottom'] as const).map((side) => <label key={side}>{side[0].toUpperCase() + side.slice(1)} margin (in)
        <select value={studio.layout[side]} disabled={!!studio.locks.length} onChange={(event) => updateLayout({ [side]: Number(event.currentTarget.value) })}>
          {[.5, .75, 1, 1.25, 1.5, 1.75, 2].map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>)}
      <label className="studio-check"><input type="checkbox" checked={studio.layout.pageNumbers} onChange={(event) => updateLayout({ pageNumbers: event.currentTarget.checked })} /> Show page numbers</label>
      <div><button type="button" className="button bordered" onClick={onPreview}>Preview pages</button></div>
    </fieldset>}
    {tab === 'Draft history' && <DraftHistory project={project} onUpdate={onUpdate} onRestore={onRestore} />}
    {tab === 'Revisions' && <RevisionTools studio={studio} project={project} onUpdate={onUpdate} onLock={onLock} />}
  </div>
}

function DraftHistory({ project, onUpdate, onRestore }: { project: Project; onUpdate: Update; onRestore: (draft: Draft) => void }) {
  const [name, setName] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [restoring, setRestoring] = useState(false)
  const { drafts } = getStudio(project)
  const selected = drafts.find((draft) => draft.id === selectedId)
  const changes = selected ? compareDraft(selected, project.blocks) : []
  function save(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    const draft = makeDraft(project, name.trim())
    onUpdate((current) => {
      const studio = getStudio(current)
      return { ...current, studio: { ...studio, drafts: [draft, ...studio.drafts] } }
    })
    setName('')
    setSelectedId(draft.id)
    setRestoring(false)
  }
  return <div className="studio-form">
    <form className="studio-inline" onSubmit={save}>
      <label>Draft name<input value={name} maxLength={100} required onChange={(event) => setName(event.currentTarget.value)} placeholder="First draft" /></label>
      <button className="button primary" type="submit">Save draft</button>
    </form>
    {drafts.length > 0 && <label>Compare draft<select value={selectedId} onChange={(event) => { setSelectedId(event.currentTarget.value); setRestoring(false) }}>
      <option value="">Choose a draft</option>
      {drafts.map((draft) => <option key={draft.id} value={draft.id}>{draft.name} · {new Date(draft.savedAt).toLocaleString()}</option>)}
    </select></label>}
    {selected && <>
      <p>{changes.length ? `${changes.length} screenplay ${changes.length === 1 ? 'change' : 'changes'}` : 'The screenplay text matches this draft.'}</p>
      {changes.length > 0 && <ul className="draft-difference">{changes.map((change, index) => <li key={index}>
        <strong>{change.type}</strong>
        {change.before && <del>{change.before.text || change.before.kind}</del>}
        {change.after && <p>{change.after.text || change.after.kind}</p>}
      </li>)}</ul>}
      {restoring ? <div className="studio-inline">
        <p>The current draft will be saved before restoring.</p>
        <button type="button" className="button bordered" onClick={() => setRestoring(false)}>Cancel</button>
        <button type="button" className="button primary" onClick={() => onRestore(selected)}>Confirm restore</button>
      </div> : <div><button type="button" className="button bordered" onClick={() => setRestoring(true)}>Restore draft</button></div>}
    </>}
  </div>
}

function RevisionTools({ studio, project, onUpdate, onLock }: { studio: Studio; project: Project; onUpdate: Update; onLock: () => PageLock[] }) {
  const [color, setColor] = useState<Revision['color']>('Blue')
  const [name, setName] = useState('')
  const baseline = studio.drafts.find(({ id }) => id === studio.revision?.draftId)
  const changes = baseline ? compareDraft(baseline, project.blocks) : []
  function start(event: FormEvent) {
    event.preventDefault()
    onUpdate((current) => {
      const previous = getStudio(current)
      const draft = makeDraft(current, name.trim() || `${color} revision baseline`)
      return { ...current, studio: { ...previous, drafts: [draft, ...previous.drafts], revision: { draftId: draft.id, color } } }
    })
    setName('')
  }
  function toggleLocks() {
    const locks = studio.locks.length ? [] : onLock()
    onUpdate((current) => ({ ...current, studio: { ...getStudio(current), locks } }))
  }
  return <div className="studio-form">
    <form className="studio-inline" onSubmit={start}>
      <label>Revision name<input value={name} onChange={(event) => setName(event.currentTarget.value)} placeholder="Production draft" maxLength={100} /></label>
      <label>Revision color<select value={color} onChange={(event) => setColor(event.currentTarget.value as Revision['color'])}>
        {revisionColors.map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <button className="button primary" type="submit">Start revision</button>
    </form>
    {baseline && <div className="studio-inline">
      <p>{studio.revision?.color} revision · {baseline.name} · {changes.length} changes</p>
      <button type="button" className="button bordered" onClick={() => onUpdate((current) => ({
        ...current, studio: { ...getStudio(current), revision: undefined },
      }))}>End revision marking</button>
    </div>}
    <p>Revision marks appear on added or edited text in page preview and PDF. Draft history includes removed text.</p>
    <div className="studio-inline">
      <button className="button bordered" type="button" onClick={toggleLocks}>{studio.locks.length ? 'Unlock pages' : 'Lock pages'}</button>
      <span>{studio.locks.length ? `${studio.locks.length} original page ${studio.locks.length === 1 ? 'number' : 'numbers'} locked` : 'Lock the current page numbers before issuing a production draft.'}</span>
    </div>
  </div>
}

export function Sprint({ open, wordCount, close }: { open: boolean; wordCount: number; close: () => void }) {
  const [minutes, setMinutes] = useState(15)
  const [remaining, setRemaining] = useState(minutes * 60)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [baseline, setBaseline] = useState<number | null>(null)
  useEffect(() => {
    if (deadline === null) return
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setRemaining(seconds)
      if (!seconds) setDeadline(null)
    }, 250)
    return () => window.clearInterval(timer)
  }, [deadline])
  function toggle() {
    if (deadline !== null) {
      setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
      setDeadline(null)
      return
    }
    const seconds = remaining || minutes * 60
    if (baseline === null || !remaining) setBaseline(wordCount)
    setRemaining(seconds)
    setDeadline(Date.now() + seconds * 1000)
  }
  return <div className="sprint-bar" hidden={!open}>
    <label>Sprint <select value={minutes} disabled={deadline !== null} onChange={(event) => {
      const next = Number(event.currentTarget.value)
      setMinutes(next)
      setRemaining(next * 60)
      setBaseline(null)
    }}>{[5, 10, 15, 20, 25, 30, 45, 60].map((value) => <option key={value} value={value}>{value} min</option>)}</select></label>
    <span className="sprint-clock">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
    {baseline !== null && <output aria-live="off">{wordCount - baseline >= 0 ? '+' : ''}{wordCount - baseline} words</output>}
    {remaining === 0 && <span role="status">Sprint complete</span>}
    <button type="button" className="button bordered" onClick={toggle}>{deadline !== null ? 'Pause' : baseline !== null && remaining ? 'Resume' : 'Start sprint'}</button>
    <button type="button" className="button subtle" onClick={() => { setDeadline(null); setRemaining(minutes * 60); setBaseline(null) }}>Reset</button>
    <button type="button" className="button subtle" onClick={close}>Hide timer</button>
  </div>
}
