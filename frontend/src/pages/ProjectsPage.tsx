import { Link } from 'react-router-dom'
import { ArrowRight, Bug, FlaskConical, FolderKanban, FolderPlus, History, RotateCcw, Settings } from 'lucide-react'
import type { Project, Run } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { NEW_PROJECT, projectPath } from '@/app/paths'
import { useProjects, useRuns } from '@/data/queries'
import { Button, buttonClass } from '@/components/Button'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { RunStatusChip } from '@/components/RunStatusChip'
import { EmptyState, QueryState, SkeletonPanel } from '@/components/States'
import { Sparkline, passRate } from '@/features/runs/RunsTable'
import { formatRelative } from '@/utils/format'

function ProjectCard({ p, runs }: { p: Project; runs: Run[] }) {
  const last = runs[0]
  const rate = last ? passRate(last) : undefined
  const trend = [...runs].reverse().map(passRate).filter((v): v is number => v != null).slice(-8)
  return (
    <li className="panel flex flex-col transition-shadow hover:shadow-[var(--shadow-pop)]" data-testid={`project-card-${p.id}`}>
      <Link to={projectPath(p.id)} className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-fg font-display text-[1.05rem] font-bold text-white" aria-hidden>
            {p.name.trim()[0]?.toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[1.15rem] font-semibold">{p.name}</h2>
            <p className="truncate font-mono text-[0.82rem] text-muted">{p.appUrl}</p>
          </div>
          <span className="rounded-full border border-line-strong px-2 py-0.5 text-[0.75rem] text-muted capitalize">{p.environment}</span>
        </div>
        <dl className="grid grid-cols-3 gap-3">
          <div>
            <dt className="font-mono text-[0.66rem] tracking-[0.14em] text-dim uppercase">Pass rate</dt>
            <dd className="tnum font-display text-[1.7rem] leading-tight font-semibold">{rate == null ? '—' : `${Math.round(rate * 100)}%`}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 font-mono text-[0.66rem] tracking-[0.14em] text-dim uppercase">
              <Bug className="size-3" aria-hidden /> Defects
            </dt>
            <dd className="tnum font-display text-[1.7rem] leading-tight font-semibold">{last?.summary.defects ?? '—'}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 font-mono text-[0.66rem] tracking-[0.14em] text-dim uppercase">
              <History className="size-3" aria-hidden /> Runs
            </dt>
            <dd className="tnum font-display text-[1.7rem] leading-tight font-semibold">{runs.length}</dd>
          </div>
        </dl>
        <div className="mt-auto flex items-center gap-3 border-t border-line pt-3 text-[0.85rem] text-muted">
          {last ? (
            <>
              <span className="font-mono">{last.id}</span>
              <RunStatusChip status={last.status} />
              <span className="text-dim">{formatRelative(last.startedAt)}</span>
              <span className="ml-auto">
                <Sparkline values={trend} />
              </span>
            </>
          ) : (
            <span className="flex items-center gap-1.5">
              <FlaskConical className="size-4" aria-hidden /> No runs yet
            </span>
          )}
        </div>
      </Link>
      <div className="flex items-center gap-2 border-t border-line px-5 py-2.5">
        {p.summaryOnly && <span className="text-[0.78rem] text-dim">Sample: run summaries only</span>}
        <Link to={projectPath(p.id, 'settings')} className={buttonClass('ghost', 'sm', 'ml-auto')} aria-label={`Settings for ${p.name}`}>
          <Settings /> Settings
        </Link>
        <Link to={projectPath(p.id)} className={buttonClass('secondary', 'sm')}>
          Open <ArrowRight />
        </Link>
      </div>
    </li>
  )
}

/** Demo only: restart the story from "Add project", or jump to the finished sample. */
function DemoStory() {
  const { controls } = useDemoMode()
  if (!controls) return null
  return (
    <Panel className="flex flex-wrap items-center gap-3 border-signal/40 bg-signal-soft/60 px-5 py-3" data-testid="demo-story">
      <p className="min-w-0 flex-1 text-[0.9rem]">
        <span className="font-semibold">Demo story.</span> Start from scratch to show “Create a project” first, or load the finished sample to browse every screen.
      </p>
      <Button size="sm" onClick={() => controls.reset('fresh')} data-testid="demo-reset-fresh">
        <RotateCcw /> Start from scratch
      </Button>
      <Button size="sm" onClick={() => controls.reset('finished')} data-testid="demo-reset-finished">
        Load finished sample
      </Button>
    </Panel>
  )
}

export default function ProjectsPage() {
  const projects = useProjects()
  const runs = useRuns()
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workspace"
        title="Projects"
        description="Each project is one application the agent tests, set up once by configuration: URL, test logins, requirements, scope and integrations."
        actions={
          <Link to={NEW_PROJECT} className={buttonClass('primary')} data-testid="add-project">
            <FolderPlus /> Add project
          </Link>
        }
      />
      <DemoStory />
      <QueryState
        query={projects}
        loading={<SkeletonPanel rows={4} />}
        isEmpty={(p) => p.length === 0}
        empty={
          <Panel>
            <EmptyState
              icon={<FolderKanban />}
              title="Add your first project"
              action={
                <Link to={NEW_PROJECT} className={buttonClass('primary')}>
                  <FolderPlus /> Add project
                </Link>
              }
            >
              Give the agent the app URL, test logins and requirements. It checks the URL and logins before anything is saved.
            </EmptyState>
          </Panel>
        }
      >
        {(list) => (
          <ul className="grid grid-cols-1 gap-5 min-[1100px]:grid-cols-2 min-[1700px]:grid-cols-3" data-testid="project-list">
            {list.map((p) => (
              <ProjectCard key={p.id} p={p} runs={(runs.data ?? []).filter((r) => r.projectId === p.id)} />
            ))}
          </ul>
        )}
      </QueryState>
    </div>
  )
}
