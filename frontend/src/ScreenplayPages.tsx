import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { paginate, pageDimensions, screenplayFonts, type ScriptPage } from './pagination'
import { compareDraft, getStudio, titleField } from './studio'
import type { Project } from './screenplay'

export function usePages(project: Project) {
  const { layout, locks } = getStudio(project)
  const [fontLoad, setFontLoad] = useState(0)
  useEffect(() => {
    let live = true
    const refresh = () => { if (live) setFontLoad((version) => version + 1) }
    document.fonts.addEventListener('loadingdone', refresh)
    if (document.fonts.status === 'loading') void document.fonts.ready.then(refresh)
    return () => { live = false; document.fonts.removeEventListener('loadingdone', refresh) }
  }, [])
  return useMemo(() => {
    const context = document.createElement('canvas').getContext('2d')
    return paginate(project.blocks, layout, (text, kind) => {
      if (!context) return Array.from(text).length * (layout.fontSize * .8)
      context.font = `${kind === 'scene' || kind === 'shot' ? '700' : '400'} ${layout.fontSize}pt ${screenplayFonts}`
      return context.measureText(text).width
    }, locks)
  }, [project.blocks, layout, locks, fontLoad])
}

export function ScreenplayPages({ project, pages, visible, zoom }: { project: Project; pages: ScriptPage[]; visible: boolean; zoom: number }) {
  const { layout, drafts, revision } = getStudio(project)
  const dimensions = pageDimensions(layout)
  const baseline = drafts.find((draft) => draft.id === revision?.draftId)
  const marked = new Set(baseline ? compareDraft(baseline, project.blocks).flatMap(({ after }) => after ? [after.id] : []) : [])
  const author = titleField(project.titlePage, 'Author')
  const credit = titleField(project.titlePage, 'Credit') || (author ? 'Written by' : '')
  const style = {
    '--page-width': `${dimensions.width}px`, '--page-height': `${dimensions.height}px`,
    '--page-left': `${layout.left}in`, '--page-right': `${layout.right}in`, '--page-top': `${layout.top}in`,
    '--page-bottom': `${layout.bottom}in`, '--page-leading': `${dimensions.line}px`,
    '--page-font': `${layout.fontSize}pt`, '--body-width': `${dimensions.bodyWidth}px`, '--preview-zoom': zoom / 100,
  } as CSSProperties
  return <section className={`script-pages ${visible ? 'preview-visible' : ''}`} aria-label="Paginated screenplay preview" style={style}>
    <div className="print-stack">
      {layout.titlePage && <article className={`print-page paper-${layout.paper} print-title`} aria-label="Title page">
        <div className="print-title-main">
          <h2>{project.title}</h2>
          {credit && <p>{credit}</p>}
          {author && <p>{author}</p>}
          {titleField(project.titlePage, 'Source') && <p>{titleField(project.titlePage, 'Source')}</p>}
        </div>
        <div className="print-title-details">
          {['Draft Date', 'Contact', 'Copyright', 'Notes'].map((field) => {
            const value = titleField(project.titlePage, field)
            return value && <p key={field}>{value}</p>
          })}
        </div>
      </article>}
      {pages.map((page) => <article className={`print-page paper-${layout.paper}`} aria-label={`Page ${page.label}`} key={page.label}>
        {layout.pageNumbers && <span className="print-page-number">{page.label}.</span>}
        {page.omitted && <p className="print-omitted">OMITTED</p>}
        {page.lines.map((line, index) => <div className="print-line" key={index} data-kind={line.kind}
          style={{ marginLeft: line.left, width: line.width, '--line-left': `${line.left}px` } as CSSProperties}>
          {line.text}
          {marked.has(line.blockId) && <span className="revision-star" data-revision={revision?.color} aria-label={`${revision?.color} revision`}>*</span>}
        </div>)}
      </article>)}
    </div>
  </section>
}
