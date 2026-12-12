import { useCallback, useEffect, useRef, useState, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { filmCrafts } from './crafts'
import { budgetTotals, callSheetContent, castAndLocations, formatMoney,
  type PageSettings, type Production, type ProductionScene, type ShootDay,
} from './studio'

export type ReportSelection =
  | { kind: 'Cast & locations' | '24 Crafts' | 'Budget' }
  | { kind: 'Call sheet'; day: ShootDay }

type ProductionReport = ReportSelection & {
  projectTitle: string; paper: PageSettings['paper']; production: Production; scenes: ProductionScene[];
}

export function useProductionPrinting() {
  const [report, setReport] = useState<ProductionReport | null>(null)
  const reportRef = useRef<HTMLElement>(null)
  const session = useRef<{ report: ProductionReport; originalTitle: string } | null>(null)

  const finishReport = useCallback(() => {
    if (!session.current) return
    document.title = session.current.originalTitle
    session.current = null
    setReport(null)
  }, [])

  useEffect(() => {
    window.addEventListener('afterprint', finishReport)
    return () => {
      window.removeEventListener('afterprint', finishReport)
      if (session.current) document.title = session.current.originalTitle
      session.current = null
    }
  }, [finishReport])

  async function printReport(next: ProductionReport) {
    session.current = { report: next, originalTitle: session.current?.originalTitle ?? document.title }
    flushSync(() => setReport(next))
    document.title = [next.projectTitle, next.kind, ...(next.kind === 'Call sheet' ? [next.day.date, next.day.title] : [])].join(' - ')
    const text = reportRef.current?.textContent ?? ''
    const fonts = ['Inter Variable', 'Noto Sans Telugu', 'Noto Sans Devanagari']
    await Promise.allSettled(fonts.flatMap((font) => [400, 700].map((weight) =>
      document.fonts.load(`${weight} 11pt "${font}"`, text),
    )))
    if (session.current?.report !== next) return
    try {
      window.print()
    } catch (error) {
      finishReport()
      throw error
    }
  }

  function printScreenplay() {
    flushSync(finishReport)
    window.print()
  }

  return { report, reportRef, printReport, printScreenplay }
}

export function ProductionReportPage({ report, reportRef }: { report: ProductionReport; reportRef: Ref<HTMLElement> }) {
  return <article ref={reportRef} className={`production-report production-report-${report.paper}`} aria-label={report.kind}>
    <header className="report-heading">
      <p>{report.projectTitle}</p>
      <h1>{report.kind}</h1>
      {report.kind === 'Call sheet' && <p>{report.day.title} · {report.day.date}</p>}
    </header>
    {report.kind === 'Cast & locations' && <CastLocationReport {...report} />}
    {report.kind === '24 Crafts' && <CraftReport production={report.production} />}
    {report.kind === 'Budget' && <BudgetReport production={report.production} />}
    {report.kind === 'Call sheet' && <CallSheetReport {...report} />}
  </article>
}

function ReportTable({ columns, rows, empty, className }: { columns: string[]; rows: string[][]; empty?: string; className?: string }) {
  if (!rows.length) return <p>{empty}</p>
  return <table className={className}>
    <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map((cells, index) => <tr key={index}>{cells.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
  </table>
}

function CastLocationReport({ scenes, production }: Pick<ProductionReport, 'scenes' | 'production'>) {
  const { people, places } = castAndLocations(scenes)
  return <>
    <section className="report-section">
      <h2>Cast</h2>
      <ReportTable columns={['Character', 'Actor', 'Scenes']} className="report-scene-table"
        rows={Array.from(people, ([name, count]) => [name, production.cast[name] || 'Unassigned', String(count)])} empty="No speaking characters." />
    </section>
    <section className="report-section">
      <h2>Locations</h2>
      <ReportTable columns={['Scene location', 'Filming location', 'Scenes']} className="report-scene-table"
        rows={Array.from(places, ([name, count]) => [name, production.locations[name] || 'Unassigned', String(count)])} empty="No named scene locations." />
    </section>
  </>
}

function CraftReport({ production }: { production: Production }) {
  const rows = filmCrafts.flatMap((craft) => {
    const crew = (production.crafts ?? []).filter(({ craftId }) => craftId === craft.id)
    return crew.length
      ? crew.map(({ id, name, role, notes }) => ({ id, craft: craft.name, name, role, notes }))
      : [{ id: craft.id, craft: craft.name, name: 'Unassigned', role: '', notes: '' }]
  })
  return <table className="report-craft-table">
    <thead><tr><th scope="col">Craft</th><th scope="col">Crew member</th><th scope="col">Role</th></tr></thead>
    {rows.map(({ id, craft, name, role, notes }) => <tbody key={`${craft}-${id}`}>
      <tr className={notes ? 'report-craft-assignment' : undefined}><td>{craft}</td><td>{name}</td><td>{role}</td></tr>
      {notes && <tr className="report-craft-notes"><td aria-hidden="true" /><td colSpan={2}><strong>Notes</strong><p>{notes}</p></td></tr>}
    </tbody>)}
  </table>
}

function BudgetReport({ production }: { production: Production }) {
  const { planned, actual } = budgetTotals(production.budget)
  const money = (cents: number) => formatMoney(cents, production.currency)
  return <>
    <section className="report-section">
      <h2>Totals · {production.currency}</h2>
      <ReportTable columns={['Planned', 'Actual', 'Remaining']} rows={[[money(planned), money(actual), money(planned - actual)]]} className="report-money-table" />
    </section>
    <section className="report-section">
      <h2>Expenses</h2>
      <ReportTable columns={['Category', 'Expense', 'Planned', 'Actual']} className="report-expenses"
        rows={production.budget.map((item) => [item.category, item.description, money(item.planned), money(item.actual)])} empty="No expenses recorded." />
    </section>
  </>
}

function CallSheetReport({ day, scenes, production }: Pick<ProductionReport, 'scenes' | 'production'> & { day: ShootDay }) {
  const { details, sceneLines, cast } = callSheetContent(day, scenes, production)
  return <>
    <dl className="report-details">{details.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <section className="report-section">
      <h2>Scenes and shots</h2>
      {sceneLines.length ? <ul className="report-lines">{sceneLines.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>No scenes scheduled.</p>}
    </section>
    <section className="report-section">
      <h2>Cast</h2>
      {cast.length ? <ul className="report-lines">{cast.map((line) => <li key={line}>{line}</li>)}</ul> : <p>No speaking roles scheduled.</p>}
    </section>
    {day.notes && <section className="report-section"><h2>Notes</h2><p className="report-notes">{day.notes}</p></section>}
  </>
}
