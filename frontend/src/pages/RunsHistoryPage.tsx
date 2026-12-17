import { useParams } from 'react-router-dom'
import { History } from 'lucide-react'
import { useProjects, useRuns } from '@/data/queries'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { EmptyState, QueryState, SkeletonPanel } from '@/components/States'
import { RunsTable } from '@/features/runs/RunsTable'

/** /projects/:projectId/runs (one project) or /runs (every project). */
export default function RunsHistoryPage() {
  const { projectId } = useParams()
  const runs = useRuns()
  const projects = useProjects()
  const summaryOnly = new Set((projects.data ?? []).filter((p) => p.summaryOnly).map((p) => p.id))
  return (
    <div>
      <PageHeader
        eyebrow={projectId ? `Runs history · ${projectId}` : 'Runs history · all projects'}
        title={projectId ? 'Past runs' : 'All runs'}
        description="Every exploration and regression run, newest first, with pass rate, flaky tests, defects and the LLM tokens each run used. Regression runs reuse the saved suite, so they cost far less."
      />
      <QueryState
        query={runs}
        loading={<SkeletonPanel rows={6} />}
        isEmpty={(r) => r.filter((x) => !projectId || x.projectId === projectId).length === 0}
        empty={
          <Panel>
            <EmptyState icon={<History />} title="No runs yet">
              Start an investigation from the project overview.
            </EmptyState>
          </Panel>
        }
      >
        {(list) => (
          <Panel className="overflow-x-auto">
            <RunsTable runs={list.filter((x) => !projectId || x.projectId === projectId)} showProject={!projectId} canOpen={(r) => !r.projectId || !summaryOnly.has(r.projectId)} />
          </Panel>
        )}
      </QueryState>
    </div>
  )
}
