import { useState, type FormEvent } from 'react'
import { Printer } from 'lucide-react'
import { filmCrafts, type CraftAssignment, type CraftId } from './crafts'
import type { ReportSelection } from './ProductionReport'
import { budgetTotals, callSheet, castAndLocations, currencies, formatMoney, maxBudgetAmount, moneyFromInput, type BudgetItem, type Currency, type Production, type ProductionScene, type ShootDay, type Shot } from './studio'

type ChangeProduction = (change: (production: Production) => Production) => void
type Lists = { production: Production; update: ChangeProduction; scenes: ProductionScene[] }
const tabs = ['Shot list', 'Schedule', 'Cast & locations', '24 Crafts', 'Budget', 'Call sheets'] as const
export type ProductionTab = (typeof tabs)[number]

function upsert<T extends { id: string }>(rows: T[], row: T) {
  return rows.some((item) => item.id === row.id) ? rows.map((item) => item.id === row.id ? row : item) : [...rows, row]
}

type StoryActions = { title: string; chooseStory: () => void; newStory: () => void }

export function ProductionTools({ production, update, scenes, title, exportSheet, printReport, tab, onTabChange, chooseStory, newStory }: Lists & StoryActions & {
  tab: ProductionTab; onTabChange: (tab: ProductionTab) => void; exportSheet: (name: string, contents: string) => void;
  printReport: (report: ReportSelection) => void;
}) {
  const props = { production, update, scenes }
  const report = tab === 'Cast & locations' || tab === '24 Crafts' || tab === 'Budget' ? { kind: tab } : null
  return <div className="studio-tools">
    <div className="studio-tabs" aria-label="Production planning">
      {tabs.map((item) => <button key={item} type="button" aria-pressed={item === tab} onClick={() => onTabChange(item)}>{item}</button>)}
    </div>
    {report && <div className="report-actions"><PdfExport onClick={() => printReport(report)} /></div>}
    {tab === 'Shot list' && <ShotList {...props} />}
    {tab === 'Schedule' && <Schedule {...props} />}
    {tab === 'Cast & locations' && <CastAndLocations {...props} />}
    {tab === '24 Crafts' && <CraftRoster production={production} update={update} title={title} chooseStory={chooseStory} newStory={newStory} />}
    {tab === 'Budget' && <Budget production={production} update={update} />}
    {tab === 'Call sheets' && <CallSheets {...props} title={title} exportSheet={exportSheet} printReport={printReport} />}
  </div>
}

function PdfExport({ onClick }: { onClick: () => void }) {
  return <button type="button" className="button bordered" title="Print or save as PDF" onClick={onClick}><Printer size={15} />Export PDF</button>
}

const blankCrewMember = { id: '', name: '', role: '', notes: '' }

function CraftRoster({ production, update, title, chooseStory, newStory }: Pick<Lists, 'production' | 'update'> & StoryActions) {
  const [craft, setCraft] = useState<(typeof filmCrafts)[number]>(filmCrafts[0])
  const [member, setMember] = useState(blankCrewMember)
  const assignments = production.crafts ?? []
  const members = assignments.filter((assignment) => assignment.craftId === craft.id)
  const counts = new Map<CraftId, number>()
  for (const assignment of assignments) counts.set(assignment.craftId, (counts.get(assignment.craftId) ?? 0) + 1)

  function save(event: FormEvent) {
    event.preventDefault()
    if (!member.name.trim()) return
    const entry: CraftAssignment = {
      id: member.id || crypto.randomUUID(), craftId: craft.id, name: member.name.trim(), role: member.role.trim(), notes: member.notes.trim(),
    }
    update((current) => ({ ...current, crafts: upsert(current.crafts ?? [], entry) }))
    setMember(blankCrewMember)
  }

  return <section className="studio-form" aria-labelledby="craft-roster-title">
    <div className="craft-story">
      <h2 id="craft-roster-title">Crew for {title}</h2>
      <div className="studio-inline">
        <button type="button" className="button bordered" onClick={chooseStory}>Choose story</button>
        <button type="button" className="button bordered" onClick={newStory}>New story</button>
      </div>
    </div>
    <label className="craft-select"><span id="craft-label">Craft</span>
      <select value={craft.id} aria-labelledby="craft-label" aria-describedby="craft-roles" onChange={(event) => {
        const next = filmCrafts.find(({ id }) => id === event.currentTarget.value)
        if (!next) return
        setCraft(next)
        setMember(blankCrewMember)
      }}>
        {filmCrafts.map(({ id, name }) => <option key={id} value={id}>{name}{counts.has(id) ? ` (${counts.get(id)})` : ''}</option>)}
      </select>
      <small id="craft-roles">{craft.roles}</small>
    </label>
    <form className="studio-grid" onSubmit={save}>
      <label>Name<input required maxLength={160} value={member.name} onChange={(event) => setMember({ ...member, name: event.currentTarget.value })} /></label>
      <label>Role<input maxLength={160} value={member.role} onChange={(event) => setMember({ ...member, role: event.currentTarget.value })} /></label>
      <label className="studio-full"><span id="craft-notes-label">Notes</span>
        <textarea aria-labelledby="craft-notes-label" rows={2} maxLength={2000} value={member.notes} onChange={(event) => setMember({ ...member, notes: event.currentTarget.value })} />
      </label>
      <div className="studio-inline studio-full">
        <button type="submit" className="button primary" disabled={!member.name.trim()}>{member.id ? 'Save crew member' : 'Add crew member'}</button>
        {member.id && <button type="button" className="button bordered" onClick={() => setMember(blankCrewMember)}>Cancel edit</button>}
      </div>
    </form>
    {members.length ? <ul className="studio-list" aria-label={`${craft.name} crew`}>
      {members.map((entry) => <li key={entry.id}>
        <div>
          <strong>{entry.name}</strong>
          {entry.role && <small>{entry.role}</small>}
          {entry.notes && <p className="craft-notes">{entry.notes}</p>}
        </div>
        <div className="studio-inline">
          <button type="button" className="button bordered" aria-label={`Edit ${entry.name}`} onClick={() => setMember(entry)}>Edit</button>
          <button type="button" className="button subtle" aria-label={`Remove ${entry.name}`} onClick={() => {
            update((current) => ({ ...current, crafts: (current.crafts ?? []).filter(({ id }) => id !== entry.id) }))
            if (member.id === entry.id) setMember(blankCrewMember)
          }}>Remove</button>
        </div>
      </li>)}
    </ul> : <p className="panel-empty">No crew assigned for this craft.</p>}
  </section>
}

function CastAndLocations({ production, update, scenes }: Lists) {
  const { people, places } = castAndLocations(scenes)
  return <div className="studio-grid">
    <section>
      <h3>Cast</h3>
      {!people.size && <p className="panel-empty">Character cues will appear here.</p>}
      {Array.from(people, ([name, count]) => <label className="studio-record" key={name}>{name}
        <input value={production.cast[name] ?? ''} placeholder="Actor name" onChange={(event) => {
          const actor = event.currentTarget.value
          update((current) => ({ ...current, cast: { ...current.cast, [name]: actor } }))
        }} />
        <small>{count} {count === 1 ? 'scene' : 'scenes'}</small>
      </label>)}
    </section>
    <section>
      <h3>Locations</h3>
      {!places.size && <p className="panel-empty">Named scene locations will appear here.</p>}
      {Array.from(places, ([place, count]) => <label className="studio-record" key={place}>{place}
        <input value={production.locations[place] ?? ''} placeholder="Shooting location" onChange={(event) => {
          const address = event.currentTarget.value
          update((current) => ({ ...current, locations: { ...current.locations, [place]: address } }))
        }} />
        <small>{count} {count === 1 ? 'scene' : 'scenes'}</small>
      </label>)}
    </section>
  </div>
}

function ShotList({ production, update, scenes }: Lists) {
  const empty = { id: '', sceneId: scenes[0]?.id ?? '', number: '', framing: 'Wide', description: '' }
  const [shot, setShot] = useState<Shot>(empty)
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!shot.number.trim() || !shot.description.trim() || !shot.sceneId) return
    const next = { ...shot, id: shot.id || crypto.randomUUID(), number: shot.number.trim(), description: shot.description.trim() }
    update((current) => ({ ...current, shots: upsert(current.shots, next) }))
    setShot({ ...empty, sceneId: shot.sceneId })
  }
  return <div className="studio-form">
    {scenes.length > 0 || shot.id ? <form className="studio-grid" onSubmit={submit}>
      <label>Scene<select required value={shot.sceneId} onChange={(event) => setShot({ ...shot, sceneId: event.currentTarget.value })}>
        <option value="">Choose a scene</option>
        {scenes.map((scene) => <option key={scene.id} value={scene.id}>{scene.number}. {scene.heading}</option>)}
      </select></label>
      <label>Shot number<input required maxLength={20} value={shot.number} onChange={(event) => setShot({ ...shot, number: event.currentTarget.value })} placeholder="12A" /></label>
      <label>Framing<select value={shot.framing} onChange={(event) => setShot({ ...shot, framing: event.currentTarget.value })}>
        {['Wide', 'Medium', 'Close-up', 'Extreme close-up', 'POV', 'Insert', 'Other'].map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <label className="studio-full">Shot description<textarea rows={2} required value={shot.description} onChange={(event) => setShot({ ...shot, description: event.currentTarget.value })} /></label>
      <div className="studio-inline studio-full">
        <button type="submit" className="button primary">{shot.id ? 'Save shot' : 'Add shot'}</button>
        {shot.id && <button type="button" className="button bordered" onClick={() => setShot(empty)}>Cancel edit</button>}
      </div>
    </form> : <p className="panel-empty">Add a scene heading to start a shot list.</p>}
    <ul className="studio-list">
      {production.shots.map((item) => <li key={item.id}>
        <div><strong>Shot {item.number} · {item.framing}</strong><p>{scenes.find(({ id }) => id === item.sceneId)?.heading ?? 'Removed screenplay scene'}</p><p>{item.description}</p></div>
        <div className="studio-inline"><button type="button" className="button bordered" onClick={() => setShot(item)}>Edit</button>
          <button type="button" className="button subtle" aria-label={`Remove shot ${item.number}`} onClick={() => {
            update((current) => ({ ...current, shots: current.shots.filter(({ id }) => id !== item.id) }))
            if (shot.id === item.id) setShot(empty)
          }}>Remove</button></div>
      </li>)}
    </ul>
  </div>
}

const blankDay: ShootDay = { id: '', title: '', date: '', callTime: '', location: '', contact: '', notes: '', sceneIds: [] }

function Schedule({ production, update, scenes }: Lists) {
  const [day, setDay] = useState<ShootDay>(blankDay)
  const toggleScene = (id: string) => setDay((current) => ({
    ...current, sceneIds: current.sceneIds.includes(id) ? current.sceneIds.filter((scene) => scene !== id) : [...current.sceneIds, id],
  }))
  function moveScene(from: number, to: number) {
    setDay((current) => {
      const sceneIds = [...current.sceneIds]
      const [id] = sceneIds.splice(from, 1)
      sceneIds.splice(to, 0, id)
      return { ...current, sceneIds }
    })
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!day.title.trim() || !day.date) return
    const next = { ...day, id: day.id || crypto.randomUUID(), title: day.title.trim() }
    update((current) => ({ ...current, days: upsert(current.days, next) }))
    setDay(blankDay)
  }
  return <div className="studio-form">
    <form className="studio-grid" onSubmit={submit}>
      <label>Shoot day name<input required value={day.title} placeholder="Day 1" onChange={(event) => setDay({ ...day, title: event.currentTarget.value })} /></label>
      <label>Shoot date<input required type="date" value={day.date} onChange={(event) => setDay({ ...day, date: event.currentTarget.value })} /></label>
      <label>Crew call<input type="time" value={day.callTime} onChange={(event) => setDay({ ...day, callTime: event.currentTarget.value })} /></label>
      <label>Meeting location<input value={day.location} onChange={(event) => setDay({ ...day, location: event.currentTarget.value })} /></label>
      <label>Production contact<input value={day.contact} onChange={(event) => setDay({ ...day, contact: event.currentTarget.value })} /></label>
      <label className="studio-full">Day notes<textarea rows={2} value={day.notes} onChange={(event) => setDay({ ...day, notes: event.currentTarget.value })} /></label>
      <fieldset className="studio-fieldset studio-full">
        <legend>Assign scenes</legend>
        {scenes.length === 0 && <p className="panel-empty">Screenplay scenes will appear here.</p>}
        {scenes.map((scene) => <label key={scene.id} className="studio-check"><input type="checkbox" checked={day.sceneIds.includes(scene.id)} onChange={() => toggleScene(scene.id)} /> {scene.number}. {scene.heading}</label>)}
        {day.sceneIds.length > 0 && <ol className="schedule-order" aria-label="Shooting order">
          {day.sceneIds.map((id, index) => <li key={id}>
            <span>{scenes.find((scene) => scene.id === id)?.heading ?? 'Removed screenplay scene'}</span>
            <button type="button" className="button bordered" aria-label={`Move scene ${index + 1} earlier`} disabled={!index} onClick={() => moveScene(index, index - 1)}>Earlier</button>
            <button type="button" className="button bordered" aria-label={`Move scene ${index + 1} later`} disabled={index === day.sceneIds.length - 1} onClick={() => moveScene(index, index + 1)}>Later</button>
            {!scenes.some((scene) => scene.id === id) && <button type="button" className="button subtle" onClick={() => toggleScene(id)}>Remove</button>}
          </li>)}
        </ol>}
      </fieldset>
      <div className="studio-inline studio-full">
        <button type="submit" className="button primary">{day.id ? 'Save shoot day' : 'Add shoot day'}</button>
        {day.id && <button type="button" className="button bordered" onClick={() => setDay(blankDay)}>Cancel edit</button>}
      </div>
    </form>
    <ul className="studio-list">
      {[...production.days].sort((a, b) => a.date.localeCompare(b.date)).map((item) => <li key={item.id}>
        <div><strong>{item.title} · {item.date}</strong><p>{item.callTime || 'Call time pending'} · {item.sceneIds.length} scenes</p></div>
        <div className="studio-inline"><button type="button" className="button bordered" onClick={() => setDay(item)}>Edit</button>
          <button type="button" className="button subtle" aria-label={`Remove ${item.title}`} onClick={() => {
            update((current) => ({ ...current, days: current.days.filter(({ id }) => id !== item.id) }))
            if (day.id === item.id) setDay(blankDay)
          }}>Remove</button></div>
      </li>)}
    </ul>
  </div>
}

const blankItem = { id: '', category: '', description: '', planned: '0', actual: '0' }

function Budget({ production, update }: Pick<Lists, 'production' | 'update'>) {
  const [item, setItem] = useState(blankItem)
  const totals = budgetTotals(production.budget)
  const money = (value: number) => formatMoney(value, production.currency)
  function submit(event: FormEvent) {
    event.preventDefault()
    const planned = moneyFromInput(item.planned)
    const actual = moneyFromInput(item.actual)
    if (!item.category.trim() || !item.description.trim() || planned === null || actual === null) return
    const next: BudgetItem = { ...item, id: item.id || crypto.randomUUID(), category: item.category.trim(), description: item.description.trim(),
      planned, actual }
    update((current) => ({ ...current, budget: upsert(current.budget, next) }))
    setItem(blankItem)
  }
  return <div className="studio-form">
    <div className="studio-inline">
      <label>Currency<select value={production.currency} onChange={(event) => {
        const currency = event.currentTarget.value as Currency
        update((current) => ({ ...current, currency }))
      }}>{currencies.map((currency) => <option key={currency}>{currency}</option>)}</select></label>
      <dl className="budget-totals"><div><dt>Planned</dt><dd>{money(totals.planned)}</dd></div><div><dt>Actual</dt><dd>{money(totals.actual)}</dd></div><div><dt>Remaining</dt><dd>{money(totals.planned - totals.actual)}</dd></div></dl>
    </div>
    <form className="studio-grid" onSubmit={submit}>
      <label>Category<input required value={item.category} onChange={(event) => setItem({ ...item, category: event.currentTarget.value })} placeholder="Locations" /></label>
      <label>Expense description<input required value={item.description} onChange={(event) => setItem({ ...item, description: event.currentTarget.value })} /></label>
      <label>Planned amount<input required type="number" min={0} max={maxBudgetAmount} step="0.01" value={item.planned} onChange={(event) => setItem({ ...item, planned: event.currentTarget.value })} /></label>
      <label>Actual amount<input required type="number" min={0} max={maxBudgetAmount} step="0.01" value={item.actual} onChange={(event) => setItem({ ...item, actual: event.currentTarget.value })} /></label>
      <div className="studio-inline studio-full">
        <button type="submit" className="button primary">{item.id ? 'Save expense' : 'Add expense'}</button>
        {item.id && <button type="button" className="button bordered" onClick={() => setItem(blankItem)}>Cancel edit</button>}
      </div>
    </form>
    <ul className="studio-list">
      {production.budget.map((row) => <li key={row.id}>
        <div><strong>{row.description}</strong><p>{row.category} · {money(row.planned)} planned · {money(row.actual)} actual</p></div>
        <div className="studio-inline"><button type="button" className="button bordered" onClick={() => setItem({ ...row, planned: (row.planned / 100).toString(), actual: (row.actual / 100).toString() })}>Edit</button>
          <button type="button" className="button subtle" aria-label={`Remove ${row.description}`} onClick={() => {
            update((current) => ({ ...current, budget: current.budget.filter(({ id }) => id !== row.id) }))
            if (item.id === row.id) setItem(blankItem)
          }}>Remove</button></div>
      </li>)}
    </ul>
  </div>
}

function CallSheets({ production, scenes, title, exportSheet, printReport }: Lists & {
  title: string; exportSheet: (name: string, contents: string) => void; printReport: (report: ReportSelection) => void;
}) {
  const [chosen, setChosen] = useState('')
  const days = [...production.days].sort((a, b) => a.date.localeCompare(b.date))
  const day = days.find(({ id }) => id === chosen) ?? days[0]
  if (!day) return <p className="panel-empty">Add a shoot day in Schedule to generate a call sheet.</p>
  const contents = callSheet(title, day, scenes, production)
  return <div className="studio-form">
    <div className="studio-inline">
      <label><span id="call-sheet-day-label">Shoot day</span><select aria-labelledby="call-sheet-day-label" value={day.id} onChange={(event) => setChosen(event.currentTarget.value)}>
        {days.map((item) => <option value={item.id} key={item.id}>{item.date} · {item.title}</option>)}
      </select></label>
      <PdfExport onClick={() => printReport({ kind: 'Call sheet', day })} />
      <button type="button" className="button bordered" onClick={() => exportSheet(`${title} - ${day.date} - ${day.title} - Call Sheet`, contents)}>Export TXT</button>
    </div>
    <pre className="call-sheet" aria-label="Call sheet preview">{contents}</pre>
  </div>
}
