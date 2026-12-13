import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react'
import {
  ArrowDown, ArrowUp, CalendarDays, ChevronRight, Clapperboard, ClipboardList, Download, FileText,
  FolderOpen, MapPin, Pencil, Plus, Printer, Search, SearchX, Trash2, Users, Video, Wallet, Wrench, X, type LucideIcon,
} from 'lucide-react'
import { filmCrafts, type CraftAssignment, type CraftId } from './crafts'
import type { ReportSelection } from './ProductionReport'
import {
  budgetTotals, callSheet, callSheetContent, castAndLocations, currencies, formatMoney, maxBudgetAmount, moneyFromInput,
  type BudgetItem, type Currency, type Production, type ProductionScene, type ShootDay, type Shot,
} from './studio'

type ChangeProduction = (change: (production: Production) => Production) => void
type RequestRemoval = (name: string, remove: () => void) => void
type PlannerData = { production: Production; update: ChangeProduction; scenes: ProductionScene[] }
type StoryActions = { title: string; chooseStory: () => void; newStory: () => void }

const sections = {
  'Shot list': { icon: Video, description: 'Plan coverage by scene, from the wide shot to the final detail.' },
  'Schedule': { icon: CalendarDays, description: 'Set up shoot days and put scenes in shooting order.' },
  'Cast & locations': { icon: Users, description: 'Assign actors and filming locations to entries from your screenplay.' },
  '24 Crafts': { icon: Wrench, description: 'Organize crew roles and notes by department.' },
  'Budget': { icon: Wallet, description: 'Track planned costs, actual spending, and the balance.' },
  'Call sheets': { icon: ClipboardList, description: 'Review and export the call sheet for each shoot day.' },
}

export type ProductionTab = keyof typeof sections

function upsert<T extends { id: string }>(rows: T[], row: T) {
  return rows.some((item) => item.id === row.id) ? rows.map((item) => item.id === row.id ? row : item) : [...rows, row]
}

const byShootDate = (a: ShootDay, b: ShootDay) => a.date.localeCompare(b.date)
const quantity = (count: number, singular: string, plural = singular + 's') => `${count} ${count === 1 ? singular : plural}`
const includesQuery = (query: string, ...fields: string[]) => fields.some((field) => field.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
const monthDate = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' })
const calendarDate = (value: string) => new Date(`${value}T00:00:00Z`)
function displayDate(value: string) {
  const date = calendarDate(value)
  return Number.isNaN(date.getTime()) ? value : longDate.format(date)
}

export function ProductionTools({ production, update, scenes, title, exportSheet, printReport, tab, onTabChange, chooseStory, newStory, headingRef }: PlannerData & StoryActions & {
  tab: ProductionTab; onTabChange: (tab: ProductionTab) => void; exportSheet: (name: string, contents: string) => void;
  printReport: (report: ReportSelection) => void; headingRef: Ref<HTMLHeadingElement>;
}) {
  const [pendingRemoval, setPendingRemoval] = useState<{ name: string; remove: () => void } | null>(null)
  const requestRemoval: RequestRemoval = (name, remove) => setPendingRemoval({ name, remove })
  const props = { production, update, scenes, requestRemoval }

  return <div className="production-content">
    <aside className="planner-rail">
      <div className="planner-rail-content">
        <div className="planner-identity">
          <span className="icon-tile planner-identity-icon"><Clapperboard size={19} aria-hidden="true" /></span>
          <div><h1 id="production-title" ref={headingRef} tabIndex={-1}>Production planner</h1><p title={title}>{title}</p></div>
        </div>
        <nav className="planner-nav" aria-label="Production planner sections">
          {(Object.keys(sections) as ProductionTab[]).map((name) => {
            const Icon = sections[name].icon
            return <button key={name} type="button" aria-current={name === tab ? 'page' : undefined} onClick={() => onTabChange(name)}>
              <span className="icon-tile"><Icon size={16} aria-hidden="true" /></span><span>{name}</span><ChevronRight className="planner-nav-arrow" size={15} aria-hidden="true" />
            </button>
          })}
        </nav>
      </div>
    </aside>
    <div className="planner-body" key={tab} role="region" aria-labelledby="planner-section-title">
      {tab === 'Shot list' && <ShotList {...props} />}
      {tab === 'Schedule' && <Schedule {...props} />}
      {tab === 'Cast & locations' && <CastAndLocations {...props} onExport={() => printReport({ kind: 'Cast & locations' })} />}
      {tab === '24 Crafts' && <CraftRoster {...props} chooseStory={chooseStory} newStory={newStory} onExport={() => printReport({ kind: '24 Crafts' })} />}
      {tab === 'Budget' && <Budget {...props} onExport={() => printReport({ kind: 'Budget' })} />}
      {tab === 'Call sheets' && <CallSheets {...props} title={title} openSchedule={() => onTabChange('Schedule')} exportSheet={exportSheet} printReport={printReport} />}
    </div>
    {pendingRemoval && <PlannerDialog title="Remove item" onClose={() => setPendingRemoval(null)} submitLabel="Remove" destructive onSubmit={() => {
      pendingRemoval.remove()
      setPendingRemoval(null)
    }}>
      <p>Remove <strong>{pendingRemoval.name}</strong> from this project?</p>
    </PlannerDialog>}
  </div>
}

function SectionHeader({ title, children }: { title: ProductionTab; children?: ReactNode }) {
  const { icon: Icon, description } = sections[title]
  return <header className="planner-section-header">
    <div className="planner-section-name">
      <span className="icon-tile"><Icon size={23} aria-hidden="true" /></span>
      <div><h2 id="planner-section-title">{title}</h2><p>{description}</p></div>
    </div>
    {children && <div className="planner-actions">{children}</div>}
  </header>
}

function PdfExport({ onClick }: { onClick: () => void }) {
  return <button type="button" className="planner-button-secondary" title="Print or save as PDF" onClick={onClick}><Printer size={16} aria-hidden="true" />Export PDF</button>
}

function AddButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" className="planner-button-primary" onClick={onClick} disabled={disabled}><Plus size={17} aria-hidden="true" />{label}</button>
}

function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <div className="planner-search">
    <Search size={16} aria-hidden="true" /><input type="search" aria-label={label} placeholder={label + '…'} value={value} onChange={(event) => onChange(event.currentTarget.value)} />
  </div>
}

function EmptyState({ title, detail, icon: Icon, children }: { title: string; detail: string; icon: LucideIcon; children?: ReactNode }) {
  return <div className="planner-empty">
    <span className="icon-tile"><Icon size={21} aria-hidden="true" /></span><strong>{title}</strong><p>{detail}</p>{children}
  </div>
}

function RowActions({ name, edit, remove }: { name: string; edit: () => void; remove: () => void }) {
  return <div className="planner-row-actions">
    <button type="button" className="planner-icon-button" aria-label={`Edit ${name}`} title="Edit" onClick={edit}><Pencil size={15} aria-hidden="true" /></button>
    <button type="button" className="planner-icon-button" aria-label={`Remove ${name}`} title="Remove" onClick={remove}><Trash2 size={16} aria-hidden="true" /></button>
  </div>
}

function PlannerDialog({ title, onClose, children, onSubmit, submitLabel, destructive = false }: {
  title: string; onClose: () => void; children: ReactNode; onSubmit: () => void; submitLabel: string; destructive?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }
  return <dialog ref={ref} className="planner-dialog" aria-label={title} onKeyDown={(event) => event.stopPropagation()} onCancel={(event) => {
    event.preventDefault()
    onClose()
  }}>
    <form onSubmit={submit}>
      <div className="planner-dialog-heading">
        <h2>{title}</h2>
        <button type="button" className="planner-icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} aria-hidden="true" /></button>
      </div>
      <div className="planner-dialog-body">{children}</div>
      <div className="planner-dialog-actions">
        <button type="button" className="planner-button-secondary" autoFocus={destructive} onClick={onClose}>Cancel</button>
        <button type="submit" className={destructive ? 'planner-button-danger' : 'planner-button-primary'}>{submitLabel}</button>
      </div>
    </form>
  </dialog>
}

const framingOptions = ['Wide', 'Medium', 'Close-up', 'Extreme close-up', 'POV', 'Insert', 'Other']

function ShotList({ production, update, scenes, requestRemoval }: PlannerData & { requestRemoval: RequestRemoval }) {
  const [sceneFilter, setSceneFilter] = useState('')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState<Shot | null>(null)
  const sceneMap = new Map(scenes.map((scene) => [scene.id, scene]))
  const shots = production.shots.filter((shot) => (!sceneFilter || shot.sceneId === sceneFilter) &&
    includesQuery(search, shot.number, shot.framing, shot.description, sceneMap.get(shot.sceneId)?.heading ?? 'Removed screenplay scene'))
  const add = () => setDraft({ id: '', sceneId: sceneFilter || scenes[0]?.id || '', number: '', framing: 'Wide', description: '' })
  return <>
    <SectionHeader title="Shot list"><AddButton label="Add shot" onClick={add} disabled={!scenes.length} /></SectionHeader>
    <section className="planner-card">
      <div className="planner-card-toolbar">
        <div className="planner-card-title"><h3>Shots</h3><span>{quantity(production.shots.length, 'shot')}</span></div>
        {production.shots.length > 0 && <div className="planner-actions">
          <SearchField label="Search shots" value={search} onChange={setSearch} />
          <select aria-label="Filter shots by scene" value={sceneFilter} onChange={(event) => setSceneFilter(event.currentTarget.value)}>
            <option value="">All scenes</option>
            {scenes.map((scene) => <option key={scene.id} value={scene.id}>{scene.number}. {scene.heading}</option>)}
          </select>
        </div>}
      </div>
      {shots.length > 0 ? <div className="planner-table-wrap"><table className="planner-table planner-shots" aria-label="Shot list">
        <thead><tr><th scope="col">Shot</th><th scope="col">Scene</th><th scope="col">Framing</th><th scope="col">Description</th><th scope="col"><span className="planner-sr">Actions</span></th></tr></thead>
        <tbody>{shots.map((shot) => <tr key={shot.id}>
          <td data-label="Shot"><span className="planner-number">{shot.number}</span></td>
          <td data-label="Scene">{sceneMap.get(shot.sceneId)?.heading ?? 'Removed screenplay scene'}</td>
          <td data-label="Framing"><span className="planner-tag">{shot.framing}</span></td>
          <td data-label="Description">{shot.description}</td>
          <td className="planner-table-actions"><RowActions name={`shot ${shot.number}`} edit={() => setDraft(shot)} remove={() => requestRemoval(`shot ${shot.number}`, () =>
            update((current) => ({ ...current, shots: current.shots.filter(({ id }) => id !== shot.id) }))
          )} /></td>
        </tr>)}</tbody>
      </table></div> : production.shots.length ? <EmptyState icon={SearchX} title="No matching shots" detail="Try another search or scene." />
        : <EmptyState icon={Video} title="No shots yet" detail={scenes.length ? 'Add a shot to start planning coverage for a scene.' : 'Add a scene heading in your screenplay before creating shots.'} />}
    </section>
    {draft && <ShotDialog initial={draft} scenes={scenes} onClose={() => setDraft(null)} save={(shot) => {
      update((current) => ({ ...current, shots: upsert(current.shots, shot) }))
      setDraft(null)
    }} />}
  </>
}

function ShotDialog({ initial, scenes, onClose, save }: { initial: Shot; scenes: ProductionScene[]; onClose: () => void; save: (shot: Shot) => void }) {
  const [shot, setShot] = useState(initial)
  const sceneId = scenes.some(({ id }) => id === shot.sceneId) ? shot.sceneId : ''
  return <PlannerDialog title={shot.id ? 'Edit shot' : 'Add shot'} onClose={onClose} submitLabel={shot.id ? 'Save shot' : 'Add shot'} onSubmit={() => {
    if (!sceneId || !shot.number.trim() || !shot.description.trim()) return
    save({ ...shot, sceneId, id: shot.id || crypto.randomUUID(), number: shot.number.trim(), description: shot.description.trim() })
  }}>
    <div className="planner-form-grid">
      <label className="planner-form-wide">Scene<select required aria-label="Scene" value={sceneId} onChange={(event) => setShot({ ...shot, sceneId: event.currentTarget.value })}>
        <option value="">{shot.sceneId && !sceneId ? 'Scene removed — choose another' : 'Choose a scene'}</option>
        {scenes.map((scene) => <option key={scene.id} value={scene.id}>{scene.number}. {scene.heading}</option>)}
      </select></label>
      <label>Shot number<input required maxLength={20} value={shot.number} onChange={(event) => setShot({ ...shot, number: event.currentTarget.value })} placeholder="12A" /></label>
      <label>Framing<select aria-label="Framing" value={shot.framing} onChange={(event) => setShot({ ...shot, framing: event.currentTarget.value })}>
        {[...new Set([shot.framing, ...framingOptions])].map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <label className="planner-form-wide">Shot description<textarea aria-label="Shot description" rows={3} required value={shot.description} onChange={(event) => setShot({ ...shot, description: event.currentTarget.value })} /></label>
    </div>
  </PlannerDialog>
}

const blankDay: ShootDay = { id: '', title: '', date: '', callTime: '', location: '', contact: '', notes: '', sceneIds: [] }

function Schedule({ production, update, scenes, requestRemoval }: PlannerData & { requestRemoval: RequestRemoval }) {
  const [draft, setDraft] = useState<ShootDay | null>(null)
  const days = [...production.days].sort(byShootDate)
  const sceneMap = new Map(scenes.map((scene) => [scene.id, scene.heading]))
  return <>
    <SectionHeader title="Schedule"><AddButton label="Add shoot day" onClick={() => setDraft(blankDay)} /></SectionHeader>
    {days.length ? <div className="planner-schedule-grid">
      {days.map((day) => {
        const date = calendarDate(day.date)
        const valid = !Number.isNaN(date.getTime())
        return <article className="planner-card planner-day" key={day.id}>
          <header>
            <div className="planner-date-tile" title={displayDate(day.date)}><span>{valid ? monthDate.format(date) : 'Date'}</span><strong>{valid ? date.getUTCDate() : '—'}</strong></div>
            <div className="planner-day-title"><h3>{day.title}</h3><p>{displayDate(day.date)} · {quantity(day.sceneIds.length, 'scene')}</p></div>
            <RowActions name={day.title} edit={() => setDraft(day)} remove={() => requestRemoval(day.title, () =>
              update((current) => ({ ...current, days: current.days.filter(({ id }) => id !== day.id) }))
            )} />
          </header>
          <dl className="planner-day-details">
            <div><dt>Crew call</dt><dd>{day.callTime || 'To be confirmed'}</dd></div>
            <div><dt>Meeting location</dt><dd>{day.location || 'To be confirmed'}</dd></div>
          </dl>
          {day.sceneIds.length > 0 && <ol className="planner-scene-summary" aria-label="Shooting order">
            {day.sceneIds.map((id, index) => <li key={id}><span>{index + 1}</span>{sceneMap.get(id) ?? 'Removed screenplay scene'}</li>)}
          </ol>}
        </article>
      })}
    </div> : <section className="planner-card"><EmptyState icon={CalendarDays} title="No shoot days scheduled" detail="Create a shoot day to set a call time and assign scenes." /></section>}
    {draft && <ScheduleDialog initial={draft} scenes={scenes} onClose={() => setDraft(null)} save={(day) => {
      update((current) => ({ ...current, days: upsert(current.days, day) }))
      setDraft(null)
    }} />}
  </>
}

function ScheduleDialog({ initial, scenes, onClose, save }: { initial: ShootDay; scenes: ProductionScene[]; onClose: () => void; save: (day: ShootDay) => void }) {
  const [day, setDay] = useState(initial)
  const available = scenes.filter(({ id }) => !day.sceneIds.includes(id))
  const sceneMap = new Map(scenes.map((scene) => [scene.id, scene.heading]))
  const change = (fields: Partial<ShootDay>) => setDay((current) => ({ ...current, ...fields }))
  function moveScene(from: number, to: number) {
    const sceneIds = [...day.sceneIds]
    const current = sceneIds[from]
    sceneIds[from] = sceneIds[to]
    sceneIds[to] = current
    change({ sceneIds })
  }
  return <PlannerDialog title={day.id ? 'Edit shoot day' : 'Add shoot day'} onClose={onClose} submitLabel={day.id ? 'Save shoot day' : 'Add shoot day'} onSubmit={() => {
    if (!day.title.trim() || !day.date) return
    save({ ...day, id: day.id || crypto.randomUUID(), title: day.title.trim() })
  }}>
    <div className="planner-form-grid">
      <label className="planner-form-wide">Shoot day name<input required value={day.title} onChange={(event) => change({ title: event.currentTarget.value })} placeholder="Day 1" /></label>
      <label>Shoot date<input required type="date" value={day.date} onChange={(event) => change({ date: event.currentTarget.value })} /></label>
      <label>Crew call<input type="time" value={day.callTime} onChange={(event) => change({ callTime: event.currentTarget.value })} /></label>
      <label>Meeting location<input value={day.location} onChange={(event) => change({ location: event.currentTarget.value })} /></label>
      <label>Production contact<input value={day.contact} onChange={(event) => change({ contact: event.currentTarget.value })} /></label>
      <label className="planner-form-wide">Day notes<textarea aria-label="Day notes" rows={2} value={day.notes} onChange={(event) => change({ notes: event.currentTarget.value })} /></label>
    </div>
    <fieldset className="planner-shoot-order">
      <legend>Shooting order</legend>
      <label>Add a scene<select value="" aria-label="Add a scene" disabled={!available.length} onChange={(event) => {
        if (event.currentTarget.value) change({ sceneIds: [...day.sceneIds, event.currentTarget.value] })
      }}>
        <option value="">{available.length ? 'Choose a scene' : 'No additional scenes available'}</option>
        {available.map((scene) => <option key={scene.id} value={scene.id}>{scene.number}. {scene.heading}</option>)}
      </select></label>
      {day.sceneIds.length > 0 && <ol className="planner-order-list" aria-label="Scene order">
        {day.sceneIds.map((id, index) => <li key={id}>
          <span className="planner-number">{index + 1}</span><span>{sceneMap.get(id) ?? 'Removed screenplay scene'}</span>
          <div className="planner-row-actions">
            <button type="button" className="planner-icon-button" aria-label={`Move scene ${index + 1} earlier`} disabled={index === 0} onClick={() => moveScene(index, index - 1)}><ArrowUp size={16} aria-hidden="true" /></button>
            <button type="button" className="planner-icon-button" aria-label={`Move scene ${index + 1} later`} disabled={index === day.sceneIds.length - 1} onClick={() => moveScene(index, index + 1)}><ArrowDown size={16} aria-hidden="true" /></button>
            <button type="button" className="planner-icon-button" aria-label={`Remove scene ${index + 1} from shoot day`} onClick={() => change({ sceneIds: day.sceneIds.filter((sceneId) => sceneId !== id) })}><X size={16} aria-hidden="true" /></button>
          </div>
        </li>)}
      </ol>}
    </fieldset>
  </PlannerDialog>
}

function CastAndLocations({ production, update, scenes, onExport }: PlannerData & { onExport: () => void }) {
  const [search, setSearch] = useState('')
  const { people, places } = castAndLocations(scenes)
  const groups = [
    { title: 'Cast', names: people, values: production.cast, field: 'cast', placeholder: 'Actor name', empty: 'Character cues from the screenplay will appear here.', icon: Users },
    { title: 'Locations', names: places, values: production.locations, field: 'locations', placeholder: 'Filming location', empty: 'Named scene locations from the screenplay will appear here.', icon: MapPin },
  ] as const
  return <>
    <SectionHeader title="Cast & locations"><PdfExport onClick={onExport} /></SectionHeader>
    <div className="planner-filter-bar"><SearchField label="Search cast and locations" value={search} onChange={setSearch} /></div>
    <div className="planner-assignment-grid">
      {groups.map(({ title, names, values, field, placeholder, empty, icon: Icon }) => {
        const results = Array.from(names).filter(([name]) => includesQuery(search, name, values[name] ?? ''))
        const count = Array.from(names.keys()).filter((name) => values[name]?.trim()).length
        return <section className="planner-card" key={field}>
          <div className="planner-card-toolbar">
            <div className="planner-card-title"><Icon size={18} aria-hidden="true" /><h3>{title}</h3></div>
            <span className="planner-muted">{count} of {names.size} assigned</span>
          </div>
          {results.length ? <ul className="planner-assignment-list">
            {results.map(([name, sceneCount]) => <li key={name}>
              <label>
                <span className="planner-assignment-name"><strong>{name}</strong><small>{quantity(sceneCount, 'scene')}</small></span>
                <input value={values[name] ?? ''} placeholder={placeholder} aria-label={`${placeholder} for ${name}`} onChange={(event) => {
                  const value = event.currentTarget.value
                  update((current) => ({ ...current, [field]: { ...current[field], [name]: value } }))
                }} />
              </label>
            </li>)}
          </ul> : <EmptyState icon={names.size ? SearchX : Icon} title={names.size ? 'No matches' : 'No entries yet'} detail={names.size ? 'Try another search.' : empty} />}
        </section>
      })}
    </div>
  </>
}

function CraftRoster({ production, update, chooseStory, newStory, requestRemoval, onExport }: Pick<PlannerData, 'production' | 'update'> & Omit<StoryActions, 'title'> & {
  requestRemoval: RequestRemoval; onExport: () => void;
}) {
  const [craftId, setCraftId] = useState<CraftId>(filmCrafts[0].id)
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState<CraftAssignment | null>(null)
  const found = filmCrafts.find(({ id }) => id === craftId) ?? filmCrafts[0]
  const crews = new Map<CraftId, CraftAssignment[]>()
  for (const entry of production.crafts ?? []) {
    const crew = crews.get(entry.craftId)
    if (crew) crew.push(entry)
    else crews.set(entry.craftId, [entry])
  }
  const members = crews.get(craftId) ?? []
  const visibleCrafts = filmCrafts.filter(({ name, roles, id }) => includesQuery(search, name, roles, ...(crews.get(id) ?? []).map(({ name }) => name)))
  return <>
    <SectionHeader title="24 Crafts">
      <button type="button" className="planner-button-secondary" onClick={chooseStory}><FolderOpen size={16} aria-hidden="true" />Choose story</button>
      <button type="button" className="planner-button-secondary" onClick={newStory}><Plus size={16} aria-hidden="true" />New story</button>
      <PdfExport onClick={onExport} />
    </SectionHeader>
    <div className="planner-split planner-craft-split">
      <section className="planner-card planner-departments">
        <div className="planner-directory-heading">
          <div className="planner-card-title"><h3>Departments</h3><span>{crews.size} of 24 staffed</span></div>
          <div className="planner-directory-search"><SearchField label="Search departments" value={search} onChange={setSearch} /></div>
          <label className="planner-craft-picker">Department<select aria-label="Department" value={craftId} onChange={(event) => setCraftId(event.currentTarget.value as CraftId)}>
            {filmCrafts.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
          </select></label>
        </div>
        <div className="planner-directory-list" aria-label="Departments">
          {visibleCrafts.map(({ id, name }) => <button type="button" key={id} aria-pressed={craftId === id} onClick={() => setCraftId(id)}>
            <span>{name}</span><small>{crews.get(id)?.length ?? 0}</small>
          </button>)}
          {!visibleCrafts.length && <p>No matching departments.</p>}
        </div>
      </section>
      <section className="planner-card">
        <div className="planner-card-toolbar">
          <div className="planner-card-title planner-title-stack"><h3>{found.name}</h3><span>{found.roles}</span></div>
          <AddButton label="Add crew member" onClick={() => setDraft({ id: '', craftId, name: '', role: '', notes: '' })} />
        </div>
        {members.length ? <ul className="planner-crew-list" aria-label={`${found.name} crew`}>
          {members.map((entry) => <li key={entry.id}>
            <span className="planner-crew-mark"><Users size={17} aria-hidden="true" /></span>
            <div><strong>{entry.name}</strong>{entry.role && <p className="planner-muted">{entry.role}</p>}{entry.notes && <p className="planner-crew-notes">{entry.notes}</p>}</div>
            <RowActions name={entry.name} edit={() => setDraft(entry)} remove={() => requestRemoval(entry.name, () =>
              update((current) => ({ ...current, crafts: (current.crafts ?? []).filter(({ id }) => id !== entry.id) }))
            )} />
          </li>)}
        </ul> : <EmptyState icon={Users} title="No crew assigned" detail="Add a person and their role for this department." />}
      </section>
    </div>
    {draft && <CrewDialog initial={draft} onClose={() => setDraft(null)} save={(entry) => {
      update((current) => ({ ...current, crafts: upsert(current.crafts ?? [], entry) }))
      setDraft(null)
    }} />}
  </>
}

function CrewDialog({ initial, onClose, save }: { initial: CraftAssignment; onClose: () => void; save: (entry: CraftAssignment) => void }) {
  const [member, setMember] = useState(initial)
  return <PlannerDialog title={member.id ? 'Edit crew member' : 'Add crew member'} onClose={onClose} submitLabel={member.id ? 'Save crew member' : 'Add crew member'} onSubmit={() => {
    if (!member.name.trim()) return
    save({ ...member, id: member.id || crypto.randomUUID(), name: member.name.trim(), role: member.role.trim(), notes: member.notes.trim() })
  }}>
    <div className="planner-form-grid">
      <label>Name<input required maxLength={160} value={member.name} onChange={(event) => setMember({ ...member, name: event.currentTarget.value })} /></label>
      <label>Role<input maxLength={160} value={member.role} onChange={(event) => setMember({ ...member, role: event.currentTarget.value })} /></label>
      <label className="planner-form-wide">Notes<textarea aria-label="Notes" rows={3} maxLength={2000} value={member.notes} onChange={(event) => setMember({ ...member, notes: event.currentTarget.value })} /></label>
    </div>
  </PlannerDialog>
}

const blankExpense = { id: '', category: '', description: '', planned: 0, actual: 0 }

function Budget({ production, update, requestRemoval, onExport }: Pick<PlannerData, 'production' | 'update'> & {
  requestRemoval: RequestRemoval; onExport: () => void;
}) {
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState<BudgetItem | null>(null)
  const { planned, actual } = budgetTotals(production.budget)
  const remaining = planned - actual
  const money = (value: number) => formatMoney(value, production.currency)
  const expenses = production.budget.filter(({ category, description: name }) => includesQuery(search, category, name))
  return <>
    <SectionHeader title="Budget">
      <PdfExport onClick={onExport} /><AddButton label="Add expense" onClick={() => setDraft(blankExpense)} />
    </SectionHeader>
    <dl className="planner-budget-summary">
      <div className="planner-card"><dt>Planned</dt><dd>{money(planned)}</dd></div>
      <div className="planner-card"><dt>Actual</dt><dd>{money(actual)}</dd></div>
      <div className={`planner-card planner-budget-balance ${remaining < 0 ? 'is-over' : ''}`}><dt>{remaining < 0 ? 'Over budget' : 'Remaining'}</dt><dd>{money(Math.abs(remaining))}</dd></div>
    </dl>
    <section className="planner-card">
      <div className="planner-card-toolbar">
        <div className="planner-card-title"><h3>Expenses</h3><span>{quantity(production.budget.length, 'expense')}</span></div>
        <div className="planner-actions">
          {production.budget.length > 0 && <SearchField label="Search expenses" value={search} onChange={setSearch} />}
          <label className="planner-currency">Currency<select aria-label="Currency" value={production.currency} onChange={(event) => {
            const currency = event.currentTarget.value as Currency
            update((current) => ({ ...current, currency }))
          }}>{currencies.map((currency) => <option key={currency}>{currency}</option>)}</select></label>
        </div>
      </div>
      {expenses.length ? <div className="planner-table-wrap"><table className="planner-table planner-expenses" aria-label="Expenses">
        <thead><tr><th scope="col">Expense</th><th scope="col">Category</th><th scope="col">Planned</th><th scope="col">Actual</th><th scope="col"><span className="planner-sr">Actions</span></th></tr></thead>
        <tbody>{expenses.map((item) => <tr key={item.id}>
          <td data-label="Expense"><strong>{item.description}</strong></td><td data-label="Category"><span className="planner-tag">{item.category}</span></td>
          <td data-label="Planned">{money(item.planned)}</td><td data-label="Actual">{money(item.actual)}</td>
          <td className="planner-table-actions"><RowActions name={item.description} edit={() => setDraft(item)} remove={() => requestRemoval(item.description, () =>
            update((current) => ({ ...current, budget: current.budget.filter(({ id }) => id !== item.id) }))
          )} /></td>
        </tr>)}</tbody>
      </table></div> : production.budget.length ? <EmptyState icon={SearchX} title="No matching expenses" detail="Try another category or expense name." />
        : <EmptyState icon={Wallet} title="No expenses yet" detail="Add your first planned or actual cost." />}
    </section>
    {draft && <ExpenseDialog initial={draft} currency={production.currency} onClose={() => setDraft(null)} save={(item) => {
      update((current) => ({ ...current, budget: upsert(current.budget, item) }))
      setDraft(null)
    }} />}
  </>
}

function ExpenseDialog({ initial, currency, onClose, save }: { initial: BudgetItem; currency: Currency; onClose: () => void; save: (item: BudgetItem) => void }) {
  const [item, setItem] = useState({ ...initial, planned: String(initial.planned / 100), actual: String(initial.actual / 100) })
  return <PlannerDialog title={item.id ? 'Edit expense' : 'Add expense'} onClose={onClose} submitLabel={item.id ? 'Save expense' : 'Add expense'} onSubmit={() => {
    const planned = moneyFromInput(item.planned)
    const actual = moneyFromInput(item.actual)
    if (!item.category.trim() || !item.description.trim() || planned === null || actual === null) return
    save({ id: item.id || crypto.randomUUID(), category: item.category.trim(), description: item.description.trim(), planned, actual })
  }}>
    <div className="planner-form-grid">
      <label className="planner-form-wide">Expense description<input required value={item.description} onChange={(event) => setItem({ ...item, description: event.currentTarget.value })} /></label>
      <label className="planner-form-wide">Category<input required value={item.category} onChange={(event) => setItem({ ...item, category: event.currentTarget.value })} placeholder="Locations" /></label>
      <label>Planned amount ({currency})<input aria-label="Planned amount" required type="number" min={0} max={maxBudgetAmount} step="0.01" value={item.planned} onChange={(event) => setItem({ ...item, planned: event.currentTarget.value })} /></label>
      <label>Actual amount ({currency})<input aria-label="Actual amount" required type="number" min={0} max={maxBudgetAmount} step="0.01" value={item.actual} onChange={(event) => setItem({ ...item, actual: event.currentTarget.value })} /></label>
    </div>
  </PlannerDialog>
}

function CallSheets({ production, scenes, title, openSchedule, exportSheet, printReport }: Pick<PlannerData, 'production' | 'scenes'> & {
  title: string; openSchedule: () => void; exportSheet: (name: string, contents: string) => void; printReport: (report: ReportSelection) => void;
}) {
  const [chosen, setChosen] = useState('')
  const days = [...production.days].sort(byShootDate)
  const day = days.find(({ id }) => id === chosen) ?? days[0]
  const content = day ? callSheetContent(day, scenes, production) : null
  return <>
    <SectionHeader title="Call sheets">
      {day && <>
        <button type="button" className="planner-button-secondary" onClick={() => exportSheet(`${title} - ${day.date} - ${day.title} - Call Sheet`, callSheet(title, day, scenes, production))}><Download size={16} aria-hidden="true" />Export TXT</button>
        <PdfExport onClick={() => printReport({ kind: 'Call sheet', day })} />
      </>}
    </SectionHeader>
    {day && content ? <div className="planner-split planner-call-split">
      <section className="planner-card planner-call-days">
        <div className="planner-card-toolbar"><div className="planner-card-title"><h3>Shoot days</h3><span>{days.length}</span></div></div>
        <div className="planner-directory-list" aria-label="Shoot days">
          {days.map((item) => <button type="button" key={item.id} aria-pressed={item.id === day.id} onClick={() => setChosen(item.id)}>
            <span><strong>{item.title}</strong><small>{displayDate(item.date)}{item.callTime ? ` · ${item.callTime}` : ''}</small></span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>)}
        </div>
      </section>
      <article className="planner-sheet" aria-label="Call sheet preview">
        <header className="planner-sheet-header"><p><FileText size={15} aria-hidden="true" />{title}</p><h3>{day.title}</h3><time dateTime={day.date}>{displayDate(day.date)}</time></header>
        <dl className="planner-sheet-details">{content.details.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <section>
          <h4>Scenes and shots</h4>
          {content.sceneLines.length ? <ul className="planner-sheet-scenes">{content.sceneLines.map((line, index) => <li key={index} className={line.startsWith('   ') ? 'is-shot' : ''}>{line.trimStart()}</li>)}</ul> : <p>No scenes scheduled.</p>}
        </section>
        <section>
          <h4>Cast</h4>
          {content.cast.length ? <ul className="planner-sheet-cast">{content.cast.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>No speaking roles scheduled.</p>}
        </section>
        {day.notes && <section><h4>Notes</h4><p className="planner-sheet-notes">{day.notes}</p></section>}
      </article>
    </div> : <section className="planner-card">
      <EmptyState icon={ClipboardList} title="No call sheets yet" detail="Add a shoot day in Schedule to generate its call sheet.">
        <button type="button" className="planner-button-secondary" onClick={openSchedule}><CalendarDays size={16} aria-hidden="true" />Open schedule</button>
      </EmptyState>
    </section>}
  </>
}
