import { CircleCheck, CircleX, GitCompare, Repeat, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { TestResult } from '@/types'
import { runPath } from '@/app/paths'
import { Panel, PanelHeader } from '@/components/Panel'
import { Skeleton } from '@/components/States'
import { cn } from '@/lib/cn'

const failedIds = (results: TestResult[]) => new Set(results.filter((r) => r.status === 'failed').map((r) => r.scenarioId))
const flakyIds = (results: TestResult[]) => new Set(results.filter((r) => r.status === 'passed' && (r.evidence.retries ?? 0) > 0).map((r) => r.scenarioId))
const passing = (results: TestResult[]) => {
  const ids = new Set(results.map((r) => r.scenarioId))
  const failed = failedIds(results)
  return { pass: [...ids].filter((id) => !failed.has(id)).length, total: ids.size }
}

/** US-09: new failures, fixed, still failing and flaky compared with the run this one came from (or the previous run). */
export function RunCompare({ current, previous, previousId, loading, regression }: { current: TestResult[]; previous?: TestResult[]; previousId?: string; loading: boolean; regression?: boolean }) {
  if (!previousId)
    return (
      <Panel data-testid="run-compare">
        <PanelHeader eyebrow="Compare" title="Against the previous run" />
        <p className="px-5 py-4 text-muted">This is the first run. Nothing to compare yet.</p>
      </Panel>
    )
  const now = failedIds(current)
  const before = failedIds(previous ?? [])
  const groups = [
    { key: 'new', label: 'New failures', ids: [...now].filter((id) => !before.has(id)), icon: TriangleAlert, cls: 'text-v-backend border-v-backend/40' },
    { key: 'fixed', label: 'Fixed', ids: [...before].filter((id) => !now.has(id)), icon: CircleCheck, cls: 'text-v-pass border-v-pass/40' },
    { key: 'still', label: 'Still failing', ids: [...now].filter((id) => before.has(id)), icon: CircleX, cls: 'text-v-frontend border-v-frontend/40' },
    { key: 'flaky', label: 'Flaky', ids: [...flakyIds(current)], icon: Repeat, cls: 'text-muted border-line-strong' },
  ]
  const a = passing(previous ?? [])
  const b = passing(current)
  return (
    <Panel data-testid="run-compare">
      <PanelHeader
        eyebrow="Compare"
        title={
          <span className="flex items-center gap-2">
            <GitCompare className="size-4.5 text-dim" aria-hidden /> {regression ? 'Regression' : 'Previous run'} vs{' '}
            <Link to={runPath(previousId, 'results')} className="font-mono underline-offset-4 hover:underline">
              {previousId}
            </Link>
          </span>
        }
        actions={
          previous &&
          previous.length > 0 && (
            <span className="tnum text-[0.88rem] text-muted" data-testid="compare-passing">
              Passing {a.pass}/{a.total} → <b className="text-fg">{b.pass}/{b.total}</b>
            </span>
          )
        }
      />
      {loading ? (
        <div className="space-y-2 p-5">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : previous && previous.length === 0 ? (
        <p className="px-5 py-4 text-muted">No results recorded for {previousId}.</p>
      ) : (
        <div className="grid grid-cols-4 gap-3 p-4">
          {groups.map((g) => (
            <div key={g.key} className={cn('rounded-[12px] border bg-surface p-3.5', g.cls)} data-testid={`compare-${g.key}`}>
              <p className="flex items-center gap-1.5 text-[0.82rem] font-medium">
                <g.icon className="size-4" aria-hidden /> {g.label}
              </p>
              <p className="tnum mt-1 font-display text-[2rem] leading-none font-semibold">{g.ids.length}</p>
              <p className="mt-1.5 min-h-5 font-mono text-[0.8rem] text-muted">{g.ids.sort().join(' · ') || '—'}</p>
            </div>
          ))}
        </div>
      )}
    </Panel>
  )
}
