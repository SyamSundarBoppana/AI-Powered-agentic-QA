import { useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowRight, Radar, Settings } from 'lucide-react'
import { projectPath, runPath } from '@/app/paths'
import { useRun } from '@/app/run-context'
import { useProject } from '@/data/queries'
import { buttonClass } from '@/components/Button'
import { PageHeader } from '@/components/PageHeader'
import { Panel, PanelHeader } from '@/components/Panel'
import { RunStatusChip } from '@/components/RunStatusChip'
import { QueryState, SkeletonPanel } from '@/components/States'
import { Approvals } from '@/features/mission/Approvals'
import { HeadlineCounters } from '@/features/mission/HeadlineCounters'
import { ProjectSummary } from '@/features/projects/ProjectSummary'
import { StartRunPanel } from '@/features/projects/StartRunPanel'
import { RunsTable } from '@/features/runs/RunsTable'
import { formatRelative } from '@/utils/format'

export default function ProjectOverviewPage() {
  const { projectId } = useParams()
  const project = useProject(projectId)
  const { projectRuns } = useRun()
  const { hash } = useLocation()
  const latest = projectRuns[0]

  useEffect(() => {
    if (hash === '#regression' && project.data) document.getElementById('regression')?.scrollIntoView({ block: 'center' })
  }, [hash, project.data])

  return (
    <QueryState query={project} loading={<SkeletonPanel rows={8} />}>
      {(p) => (
        <div className="space-y-5">
          <PageHeader
            eyebrow={`Project · ${p.id}`}
            title={p.name}
            description={
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-mono">{p.appUrl}</span>
                <span className="rounded-full border border-line-strong px-2 py-0.5 text-[0.78rem] capitalize">{p.environment}</span>
              </span>
            }
            actions={
              <Link to={projectPath(p.id, 'settings')} className={buttonClass('secondary')}>
                <Settings /> Settings
              </Link>
            }
          />

          {latest && !p.summaryOnly && <Approvals runId={latest.id} />}

          <StartRunPanel project={p} runs={projectRuns} />

          <div className="grid grid-cols-1 items-start gap-5 min-[1500px]:grid-cols-[minmax(0,1.5fr)_minmax(24rem,1fr)]">
            <div className="space-y-5">
              {latest ? (
                <Panel>
                  <PanelHeader
                    eyebrow="Latest run"
                    title={
                      <span className="flex items-center gap-2.5">
                        <span className="font-mono">{latest.id}</span>
                        <RunStatusChip status={latest.status} />
                        <span className="text-[0.85rem] font-normal text-dim">
                          {latest.from ? `regression vs ${latest.from}` : 'exploration'} · {formatRelative(latest.startedAt)}
                        </span>
                      </span>
                    }
                    actions={
                      !p.summaryOnly && (
                        <Link to={runPath(latest.id)} className={buttonClass('secondary', 'sm')}>
                          <Radar /> Mission Control <ArrowRight />
                        </Link>
                      )
                    }
                  />
                  <div className="p-4">
                    <HeadlineCounters run={latest} compact />
                  </div>
                </Panel>
              ) : (
                <Panel className="px-5 py-6 text-muted">No runs yet. Start the first investigation above.</Panel>
              )}
              {projectRuns.length > 0 && (
                <Panel className="overflow-x-auto">
                  <PanelHeader
                    eyebrow="History"
                    title="Recent runs"
                    actions={
                      <Link to={projectPath(p.id, 'runs')} className={buttonClass('ghost', 'sm')}>
                        All runs <ArrowRight />
                      </Link>
                    }
                  />
                  <RunsTable runs={projectRuns.slice(0, 5)} canOpen={() => !p.summaryOnly} />
                </Panel>
              )}
            </div>
            <ProjectSummary project={p} />
          </div>
        </div>
      )}
    </QueryState>
  )
}
