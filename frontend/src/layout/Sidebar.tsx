import { NavLink, useLocation } from 'react-router-dom'
import { NAV, NEW_PROJECT, PROJECTS, PROJECTS_NAV, navHref, projectPath } from '@/app/paths'
import { useRun } from '@/app/run-context'
import { cn } from '@/lib/cn'
import { Logo } from './Logo'

const itemCls = (active: boolean, disabled = false) =>
  cn(
    'group relative flex items-center gap-3 rounded-[10px] px-3 py-2 text-[0.93rem] transition-colors',
    active ? 'bg-raised font-medium text-fg' : disabled ? 'cursor-not-allowed text-dim/70' : 'text-muted hover:bg-raised hover:text-fg',
  )

export function Sidebar() {
  const { projectId, project, runId } = useRun()
  const { pathname } = useLocation()
  const ProjectsIcon = PROJECTS_NAV.icon
  const onProjects = pathname === PROJECTS || pathname === '/' || pathname === NEW_PROJECT

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex h-16 items-center px-5">
        <Logo />
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label="Main navigation">
        <NavLink to={PROJECTS} title={PROJECTS_NAV.hint} className={itemCls(onProjects)} aria-current={onProjects ? 'page' : undefined}>
          {onProjects && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r bg-fg" aria-hidden />}
          <ProjectsIcon className={cn('size-[1.1rem]', onProjects ? 'text-fg' : 'text-dim group-hover:text-muted')} aria-hidden />
          {PROJECTS_NAV.label}
        </NavLink>

        <div>
          <p className="truncate px-3 pb-1.5 font-mono text-[0.66rem] tracking-[0.16em] text-dim uppercase" title={project?.name}>
            {project ? project.name : 'No project selected'}
          </p>
          <div className="space-y-0.5">
            {NAV.map((item) => {
              const href = navHref(item, projectId, runId)
              const Icon = item.icon
              const t = item.target
              const active =
                t.kind === 'project'
                  ? !!projectId && pathname === projectPath(projectId, t.sub)
                  : t.section
                    ? pathname.startsWith('/runs/') && pathname.includes(`/${t.section}`)
                    : /^\/runs\/[^/]+$/.test(pathname)
              if (!href)
                return (
                  <span
                    key={item.label}
                    className={itemCls(false, true)}
                    title={projectId ? 'No run to show yet: start an investigation from the project Overview' : 'Pick or add a project first'}
                    aria-disabled="true"
                    data-testid={`nav-disabled-${item.label}`}
                  >
                    <Icon className="size-[1.1rem] text-dim/60" aria-hidden />
                    {item.label}
                  </span>
                )
              return (
                <NavLink key={item.label} to={href} title={item.hint} className={itemCls(active)} aria-current={active ? 'page' : undefined}>
                  {active && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r bg-fg" aria-hidden />}
                  <Icon className={cn('size-[1.1rem]', active ? 'text-fg' : 'text-dim group-hover:text-muted')} aria-hidden />
                  {item.label}
                </NavLink>
              )
            })}
          </div>
        </div>
      </nav>
      <div className="space-y-1.5 border-t border-line px-5 py-4 text-[0.78rem] text-dim">
        <p>
          <kbd className="rounded border border-line-strong bg-raised px-1.5 font-mono">Ctrl K</kbd> jump anywhere
        </p>
        <p>
          <kbd className="rounded border border-line-strong bg-raised px-1.5 font-mono">P</kbd> present
        </p>
      </div>
    </aside>
  )
}
