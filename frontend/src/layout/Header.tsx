import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Popover as P } from 'radix-ui'
import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronsUpDown, FolderPlus, LogOut, Presentation, Search } from 'lucide-react'
import { useSession } from '@/app/auth'
import { useDemoMode } from '@/app/demo-mode'
import { usePresentMode } from '@/app/present-mode'
import { NEW_PROJECT, PROJECTS, projectPath, runPath } from '@/app/paths'
import { useRun } from '@/app/run-context'
import { useProjects } from '@/data/queries'
import { logout } from '@/services/auth.service'
import { Button } from '@/components/Button'
import { Switch } from '@/components/Overlay'
import { RunStatusChip } from '@/components/RunStatusChip'
import { cn } from '@/lib/cn'
import { Logo } from './Logo'

/** Project switcher: every project the user can open, plus "Add project". */
function ProjectSwitcher() {
  const { project, projectId, run, runsLoading } = useRun()
  const projects = useProjects()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const label = project?.name ?? run?.project ?? (runsLoading && projectId ? '…' : 'All projects')

  return (
    <P.Root open={open} onOpenChange={setOpen}>
      <P.Trigger asChild>
        <button
          type="button"
          className="flex min-w-0 items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left hover:bg-raised"
          aria-label="Switch project"
          data-testid="project-switcher"
        >
          <span className="min-w-0">
            <span className="block font-mono text-[0.66rem] tracking-[0.16em] text-dim uppercase">Project</span>
            <span className="block truncate font-display text-[1.05rem] font-semibold" data-testid="project-name">
              {label}
            </span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-dim" aria-hidden />
        </button>
      </P.Trigger>
      <P.Portal>
        <P.Content align="start" sideOffset={6} className="z-[60] w-80 rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-pop)]" data-testid="project-menu">
          <p className="px-2.5 pt-1.5 pb-1 font-mono text-[0.66rem] tracking-[0.16em] text-dim uppercase">Switch project</p>
          {projects.isError && <p className="px-2.5 py-2 text-[0.85rem] text-muted">Projects aren't available from the backend yet.</p>}
          <ul role="menu">
            {(projects.data ?? []).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-raised"
                  onClick={() => {
                    setOpen(false)
                    navigate(projectPath(p.id))
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block truncate font-mono text-[0.75rem] text-dim">{p.appUrl}</span>
                  </span>
                  {p.id === projectId && <Check className="size-4 text-fg" aria-label="Current project" />}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 grid grid-cols-2 gap-1 border-t border-line pt-1.5">
            <Link to={PROJECTS} onClick={() => setOpen(false)} className="rounded-lg px-2.5 py-2 text-[0.88rem] text-muted hover:bg-raised hover:text-fg">
              All projects
            </Link>
            <Link to={NEW_PROJECT} onClick={() => setOpen(false)} className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[0.88rem] font-medium hover:bg-raised">
              <FolderPlus className="size-4" aria-hidden /> Add project
            </Link>
          </div>
        </P.Content>
      </P.Portal>
    </P.Root>
  )
}

export function Header({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { demo, setDemo } = useDemoMode()
  const { present, togglePresent } = usePresentMode()
  const { run, runId } = useRun()
  const session = useSession()
  const qc = useQueryClient()
  const signOut = async () => {
    await logout()
    // Keep the session entry itself: removing it would detach RequireAuth, and the login page would not appear.
    qc.setQueryData(['live', 'session'], null)
    qc.removeQueries({ queryKey: ['live'], predicate: (q) => q.queryKey[1] !== 'session' })
  }

  return (
    <header className="flex h-16 items-center gap-4 border-b border-line bg-surface/90 px-6 backdrop-blur">
      {present && <Logo compact />}
      <div className="min-w-0 flex-1">
        <ProjectSwitcher />
      </div>

      {runId && run && (
        <Link to={runPath(runId)} className="hidden items-center gap-2.5 rounded-[10px] px-2 py-1 hover:bg-raised md:flex" data-testid="header-run" title="Open Mission Control for this run">
          <span className="font-mono text-[0.85rem] text-muted">{runId}</span>
          {run.from && <span className="rounded border border-line-strong px-1.5 text-[0.72rem] text-muted">regression</span>}
          <RunStatusChip testId="run-status" status={run.status} />
        </Link>
      )}

      <Button variant="secondary" size="sm" onClick={onOpenPalette} aria-label="Open command palette" className="gap-2 text-muted">
        <Search /> <span className="hidden lg:inline">Jump to…</span>
        <kbd className="rounded border border-line px-1.5 font-mono text-[0.72rem]">Ctrl K</kbd>
      </Button>

      <Button variant={present ? 'primary' : 'secondary'} size="sm" onClick={togglePresent} aria-pressed={present} title="Presentation mode (P)">
        <Presentation /> Present
      </Button>

      <div className={cn('rounded-[10px] border px-2.5 py-1.5', demo ? 'border-signal/50 bg-signal-soft' : 'border-line-strong')}>
        <Switch id="demo-toggle" checked={demo} onCheckedChange={setDemo} label="Demo mode" />
      </div>

      {session.needed && session.query.data && (
        <Button variant="ghost" size="sm" onClick={() => void signOut()} aria-label="Sign out" title={`Sign out ${session.query.data.email}`}>
          <LogOut />
        </Button>
      )}
    </header>
  )
}
