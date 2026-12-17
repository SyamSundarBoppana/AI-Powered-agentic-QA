import { Navigate, useLocation } from 'react-router-dom'
import { Radar } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PROJECTS, runPath, type Section } from '@/app/paths'
import { useRuns } from '@/data/queries'
import { buttonClass } from '@/components/Button'
import { EmptyState, QueryState, SkeletonPanel } from '@/components/States'

/** /map, /scenarios, … → the same screen for the latest run. */
export function LatestRunRedirect({ section }: { section: Section }) {
  const runs = useRuns()
  const { hash } = useLocation()
  return (
    <QueryState
      query={runs}
      loading={<SkeletonPanel rows={6} />}
      isEmpty={(r) => r.length === 0}
      empty={
        <div className="panel">
          <EmptyState icon={<Radar />} title="No investigation yet" action={<Link to={PROJECTS} className={buttonClass('primary')}>Choose a project</Link>}>
            Start an investigation from a project. This screen fills in as the agents work.
          </EmptyState>
        </div>
      }
    >
      {(r) => <Navigate replace to={runPath(r[0].id, section) + hash} />}
    </QueryState>
  )
}
