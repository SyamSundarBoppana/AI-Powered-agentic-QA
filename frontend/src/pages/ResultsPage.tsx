import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { FlaskConical, Monitor, Repeat, Server } from 'lucide-react'
import { useRun } from '@/app/run-context'
import { useAnalysis, useResults, useScenarios } from '@/data/queries'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { EmptyState, QueryState, SkeletonPanel } from '@/components/States'
import { verdictMeta, type VerdictKey } from '@/components/Verdict'
import { RESULT_COLS, ResultRow } from '@/features/results/ResultRow'
import { RunCompare } from '@/features/results/RunCompare'
import { byId, outcomes, type ScenarioOutcome } from '@/utils/verdict'
import { cn } from '@/lib/cn'

type Filter = 'all' | 'failed' | 'flaky' | VerdictKey

const FILTERS: Filter[] = ['all', 'failed', 'backend_defect', 'frontend_defect', 'script_issue', 'environment', 'test_data', 'needs_review', 'passed', 'flaky']

const matches = (o: ScenarioOutcome, f: Filter) =>
  f === 'all' ||
  (f === 'failed' && o.failed) ||
  (f === 'flaky' && o.flaky) ||
  (f === 'needs_review' && o.needsReview) ||
  (f !== 'needs_review' && o.verdict === f)

function FilterChip({ f, count, active, onClick }: { f: Filter; count: number; active: boolean; onClick: () => void }) {
  const meta = f in verdictMeta ? verdictMeta[f as VerdictKey] : undefined
  const Icon = meta?.icon ?? (f === 'flaky' ? Repeat : undefined)
  const label = meta?.label ?? (f === 'all' ? 'All' : f === 'failed' ? 'Failed' : 'Flaky')
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      disabled={count === 0 && f !== 'all'}
      className={cn(
        'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.88rem] transition-colors disabled:opacity-35',
        active ? 'border-fg bg-fg text-white [&_svg]:!text-white [&_span]:text-white/75' : 'border-line-strong bg-surface text-muted hover:border-fg/40 hover:text-fg',
      )}
      data-testid={`filter-${f}`}
    >
      {Icon && <Icon className="size-4" style={{ color: meta?.color ?? 'var(--color-muted)' }} aria-hidden />}
      {label}
      <span className="tnum font-mono text-[0.8rem] text-dim">{count}</span>
    </button>
  )
}

export default function ResultsPage() {
  const { runId } = useParams()
  const { run, projectRuns } = useRun()
  const results = useResults(runId)
  const analysis = useAnalysis(runId)
  const scenarios = useScenarios(runId)
  const [filter, setFilter] = useState<Filter>('all')

  // A regression run compares with the run it re-ran; otherwise the previous run of the same project.
  const idx = projectRuns.findIndex((r) => r.id === runId)
  const previousId = run?.from ?? (idx >= 0 ? projectRuns[idx + 1]?.id : undefined)
  const previous = useResults(previousId)

  return (
    <div>
      <PageHeader
        eyebrow={`Run results · ${runId}`}
        title="UI and API, side by side"
        description="Each scenario runs twice: through the browser and straight against the API. If the API fails too, the problem starts in the backend."
      />
      <QueryState
        query={results}
        loading={<SkeletonPanel rows={7} />}
        isEmpty={(r) => r.length === 0}
        empty={
          <Panel>
            <EmptyState icon={<FlaskConical />} title={run?.status === 'running' ? 'Tests are queued' : 'No results yet'}>
              {run?.status === 'running' ? 'Results stream in as the Executor finishes each scenario.' : 'This run has no test results.'}
            </EmptyState>
          </Panel>
        }
      >
        {(res) => {
          const all = outcomes(res, analysis.data).sort(byId)
          const shown = all.filter((o) => matches(o, filter))
          const uiFails = res.filter((r) => r.layer === 'ui' && r.status === 'failed').length
          const apiFails = res.filter((r) => r.layer === 'api' && r.status === 'failed').length
          return (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-5 min-[1500px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                <Panel className="flex items-center gap-8 px-6 py-5">
                  <div>
                    <p className="font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase">Scenarios</p>
                    <p className="tnum font-display text-[2.8rem] leading-none font-semibold">
                      <span className="text-v-pass">{all.filter((o) => !o.failed).length}</span>
                      <span className="text-[1.6rem] text-dim"> / {all.length}</span>
                    </p>
                    <p className="mt-1 text-[0.85rem] text-muted">passing</p>
                  </div>
                  <div className="h-14 w-px bg-line" aria-hidden />
                  <div className="space-y-2">
                    <p className="flex items-center gap-2">
                      <Monitor className="size-4 text-dim" aria-hidden /> <span className="tnum font-semibold">{uiFails}</span> UI failures
                    </p>
                    <p className="flex items-center gap-2">
                      <Server className="size-4 text-dim" aria-hidden /> <span className="tnum font-semibold">{apiFails}</span> API failures
                    </p>
                  </div>
                  <div className="h-14 w-px bg-line" aria-hidden />
                  <p className="flex items-center gap-2">
                    <Repeat className="size-4 text-dim" aria-hidden /> <span className="tnum font-semibold">{all.filter((o) => o.flaky).length}</span> flaky
                  </p>
                </Panel>
                <RunCompare current={res} previous={previous.data} previousId={previousId} loading={!!previousId && previous.isPending} regression={!!run?.from} />
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by verdict">
                {FILTERS.map((f) => (
                  <FilterChip key={f} f={f} count={all.filter((o) => matches(o, f)).length} active={filter === f} onClick={() => setFilter(f)} />
                ))}
              </div>

              <Panel className="overflow-hidden">
                <div className={cn('grid gap-3 border-b border-line px-5 py-2.5 font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase', RESULT_COLS)}>
                  <span>Scenario</span>
                  <span>UI result</span>
                  <span className="text-center">Origin</span>
                  <span>API result</span>
                  <span className="text-right">Verdict</span>
                </div>
                {shown.length === 0 ? (
                  <EmptyState title="No scenarios match this filter" />
                ) : (
                  <ul className="divide-y divide-line" data-testid="results-list">
                    {shown.map((o) => (
                      <ResultRow key={o.scenarioId} o={o} runId={runId!} scenario={scenarios.data?.find((s) => s.id === o.scenarioId)} />
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          )
        }}
      </QueryState>
    </div>
  )
}
