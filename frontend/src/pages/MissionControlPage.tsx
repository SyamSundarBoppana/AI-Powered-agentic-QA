import { Link } from 'react-router-dom'
import { FolderKanban, Radar, Radio, RefreshCcw, TriangleAlert } from 'lucide-react'
import { useDemoMode } from '@/app/demo-mode'
import { PROJECTS, projectPath, runPath } from '@/app/paths'
import { useRun } from '@/app/run-context'
import { useRuns } from '@/data/queries'
import { isRegression } from '@/data/pipeline'
import { buttonClass } from '@/components/Button'
import { EmptyState, ErrorState } from '@/components/States'
import { PageHeader } from '@/components/PageHeader'
import { Panel, PanelHeader } from '@/components/Panel'
import { RunStatusChip } from '@/components/RunStatusChip'
import { ActivityFeed } from '@/features/mission/ActivityFeed'
import { AgentPipeline } from '@/features/mission/AgentPipeline'
import { Approvals } from '@/features/mission/Approvals'
import { HeadlineCounters } from '@/features/mission/HeadlineCounters'
import { formatDateTime } from '@/utils/format'

export default function MissionControlPage() {
  const { demo } = useDemoMode()
  const runs = useRuns()
  const { run, runId, project, events, pipeline, streamError } = useRun()
  const live = run?.status === 'running' || pipeline.some((a) => a.state === 'running')
  const waiting = pipeline.some((a) => a.state === 'waiting')
  const regression = isRegression(run)

  if (!runId && !runs.isLoading)
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="Mission control" title="Investigation" description="Watch the agents read the requirements, explore the app, write and run tests, and reach a verdict on every failure." />
        {runs.isError ? (
          <Panel>
            <ErrorState error={runs.error} onRetry={() => void runs.refetch()} />
          </Panel>
        ) : (
          <Panel>
            <EmptyState
              icon={<Radar />}
              title="No investigation yet"
              action={
                <Link to={project ? projectPath(project.id) : PROJECTS} className={buttonClass('primary')}>
                  <FolderKanban /> {project ? 'Start one from the project' : 'Choose a project'}
                </Link>
              }
            >
              Investigations start from a project, which holds the app URL, test logins and requirements.
            </EmptyState>
          </Panel>
        )}
      </div>
    )

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Mission control${runId ? ` · ${runId}` : ''}`}
        title={regression ? 'Regression run' : 'Investigation'}
        description={
          regression
            ? `Reruns the saved suite from ${run?.from} without exploring or generating again, then compares the results.`
            : 'The agents read the requirements, explore the app, write and run tests, and reach a verdict on every failure.'
        }
        actions={
          project && (
            <Link to={projectPath(project.id)} className={buttonClass('secondary')}>
              <FolderKanban /> {project.name}
            </Link>
          )
        }
      />

      {run && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.9rem] text-muted" data-testid="run-meta">
          <RunStatusChip status={waiting ? 'running' : run.status} />
          <span className="flex items-center gap-1.5">
            {regression ? <RefreshCcw className="size-4" aria-hidden /> : <Radar className="size-4" aria-hidden />}
            {regression ? (
              <>
                Regression vs{' '}
                <Link to={runPath(run.from!)} className="font-mono text-fg underline underline-offset-2">
                  {run.from}
                </Link>
              </>
            ) : (
              'Exploration'
            )}
          </span>
          <span>{run.auto ? 'Autopilot' : 'Approval mode'}</span>
          <span>Started {formatDateTime(run.startedAt)}</span>
          {project && <span className="font-mono">{project.appUrl}</span>}
          {regression && run.status === 'completed' && (
            <Link to={runPath(run.id, 'results')} className="font-medium text-fg underline underline-offset-2">
              Compare results with {run.from} →
            </Link>
          )}
        </div>
      )}

      {runs.isError && (
        <Panel>
          <ErrorState error={runs.error} onRetry={() => void runs.refetch()} />
        </Panel>
      )}

      <Approvals runId={runId} waitingAgent={waiting} />

      <HeadlineCounters run={run} />

      <Panel>
        <PanelHeader
          eyebrow="Watch the agents"
          title="Live agent pipeline"
          actions={
            streamError ? (
              <span className="flex items-center gap-1.5 text-[0.85rem] text-v-backend" role="status">
                <TriangleAlert className="size-4" /> {streamError.message}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 font-mono text-[0.78rem] text-dim">
                <Radio className={live ? 'size-4 text-signal' : 'size-4'} aria-hidden />
                {demo ? 'Scripted replay' : 'Server-sent events'}
              </span>
            )
          }
        />
        <div className="grid grid-cols-1 gap-5 p-5 min-[1700px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <AgentPipeline agents={pipeline} runId={runId} />
          <ActivityFeed events={events} live={live} />
        </div>
      </Panel>
    </div>
  )
}
