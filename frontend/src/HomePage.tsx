import { ArrowRight, FilePlus2, FileText, FolderOpen, History, Library, Moon, Sun } from 'lucide-react'
import homeWriter from './assets/home-writer.webp'
import type { Project } from './screenplay'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function HomePage({ projects, dark, openProject, resume, newScreenplay, openFile, openLibrary, toggleTheme }: {
  projects: Project[]
  dark: boolean
  openProject: (id: string) => void
  resume: () => void
  newScreenplay: () => void
  openFile: () => void
  openLibrary: () => void
  toggleTheme: () => void
}) {
  const recent = [...projects].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3)

  return <div className="homepage">
    <header className="home-header">
      <div className="home-width home-header-inner">
        <span className="home-wordmark">A FILM BY</span>
        <div className="home-header-actions">
          <button type="button" className="icon-button" onClick={toggleTheme}
            aria-label={dark ? 'Use light theme' : 'Use dark theme'} title={dark ? 'Use light theme' : 'Use dark theme'}>
            {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>
          <button type="button" className="button bordered home-resume" onClick={resume}>Resume writing <ArrowRight size={15} aria-hidden="true" /></button>
        </div>
      </div>
    </header>
    <main className="home-width home-main">
      <section className="home-hero" aria-labelledby="home-title">
        <img src={homeWriter} width={1672} height={941} alt="" fetchPriority="high" className="home-hero-image" />
        <div className="home-hero-content">
          <p className="home-description-label">Screenwriting software</p>
          <h1 id="home-title" tabIndex={-1}>Every film<br /> begins with<br /> a word.</h1>
          <p className="home-description">Write, revise, and plan your film.<br className="home-description-break" /> Your stories stay on this device.</p>
          <div className="home-hero-actions">
            <button type="button" className="button home-primary" onClick={newScreenplay}><FilePlus2 size={17} aria-hidden="true" />New screenplay</button>
            <button type="button" className="button home-secondary" onClick={openFile}><FolderOpen size={17} aria-hidden="true" />Open local file</button>
          </div>
        </div>
      </section>
      <section className="home-projects" aria-labelledby="home-projects-title">
        <div className="home-projects-header">
          <h2 id="home-projects-title"><span className="icon-tile"><History size={17} aria-hidden="true" /></span>Recent projects</h2>
          <button type="button" className="button bordered" onClick={openLibrary}><Library size={16} aria-hidden="true" />Project library</button>
        </div>
        <ul className="home-project-list">
          {recent.map((project) => {
            const date = new Date(project.updatedAt)
            return <li key={project.id}>
              <button type="button" className="home-project" onClick={() => openProject(project.id)}>
                <span className="icon-tile"><FileText size={18} aria-hidden="true" /></span>
                <span className="home-project-details"><strong>{project.title}</strong><small>{project.template}</small></span>
                {!Number.isNaN(date.getTime()) && <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>}
                <ArrowRight className="home-project-arrow" size={17} aria-hidden="true" />
              </button>
            </li>
          })}
        </ul>
      </section>
    </main>
  </div>
}
