import { useEffect } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { ArrowRight, CheckCheck, Hand, ListChecks, Route } from 'lucide-react'
import type { Scenario } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { useRun } from '@/app/run-context'
import { useAppMap, useCheckpoints, useScenarios } from '@/data/queries'
import { useAction } from '@/data/useAction'
import { Button } from '@/components/Button'
import { PageHeader } from '@/components/PageHeader'
import { Panel, PanelHeader } from '@/components/Panel'
import { EmptyState, QueryState, SkeletonPanel } from '@/components/States'
import { CheckpointActions } from '@/features/mission/Approvals'
import { CoverageMatrix } from '@/features/scenarios/CoverageMatrix'
import { ScenarioCard } from '@/features/scenarios/ScenarioCard'

export default function ScenariosPage() {
  const { runId } = useParams()
  const { hash } = useLocation()
  const { run } = useRun()
  const { source } = useDemoMode()
  const scenarios = useScenarios(runId)
  const map = useAppMap(runId)
  const checkpoints = useCheckpoints(runId)
  const gate = checkpoints.data?.find((c) => c.kind === 'scenarios')
  const { run: runAction, pending } = useAction()
  // Once generation has started, approvals no longer change this run's tests.
  const generated = run?.from
    ? `Regression run: it re-uses the scenarios approved in ${run.from}.`
    : gate && gate.status !== 'waiting'
      ? 'Script generation has started with the scenarios approved at the checkpoint. Changes apply to the next run.'
      : run?.status === 'completed'
        ? 'This run has finished. Changes apply to the next run.'
        : undefined

  useEffect(() => {
    if (hash && scenarios.data) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [hash, scenarios.data])

  // Approve all = every scenario not reviewed yet; it never overrides a rejection.
  const pendingIds = scenarios.data?.filter((s) => s.approved === null).map((s) => s.id) ?? []
  const approveAll = () =>
    runAction({
      action: async () => {
        for (const id of pendingIds) await source.approveScenario(id, true, undefined, runId)
      },
      success: `Approved ${pendingIds.length} scenarios`,
      invalidate: ['scenarios'],
    })

  return (
    <div>
      <PageHeader
        eyebrow={`Scenarios · ${runId}`}
        title="Scenarios and coverage"
        description="The Planner turned requirements into scenarios. Approve what should be tested, reject what shouldn't, and check every requirement is covered."
        actions={
          !generated && (
            <Button variant={gate?.status === 'waiting' ? 'secondary' : 'primary'} onClick={approveAll} disabled={!pendingIds.length} loading={pending} data-testid="approve-all">
              <CheckCheck /> Approve all{pendingIds.length ? ` (${pendingIds.length})` : ''}
            </Button>
          )
        }
      />
      {gate?.status === 'waiting' && runId && (
        <div className="panel mb-5 flex flex-wrap items-center gap-4 border-signal/60 px-5 py-4 ring-1 ring-signal/20" data-testid="scenarios-checkpoint">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-signal/50 bg-signal-soft text-signal">
            <Hand className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">The Planner is waiting for your review</p>
            <p className="text-[0.9rem] text-muted">Approve, edit or reject each scenario, then continue. Only approved scenarios move to script generation.</p>
          </div>
          <CheckpointActions runId={runId} checkpoint={gate} size="md" />
        </div>
      )}
      {generated && (
        <p className="mb-5 flex items-center gap-2 text-[0.9rem] text-muted" data-testid="scenarios-locked">
          <ArrowRight className="size-4" aria-hidden /> {generated}
        </p>
      )}
      <QueryState
        query={scenarios}
        loading={<SkeletonPanel rows={6} />}
        isEmpty={(s) => s.length === 0}
        empty={
          <Panel>
            <EmptyState icon={<ListChecks />} title={run?.status === 'running' ? 'The Planner is drafting scenarios' : 'No scenarios yet'}>
              Scenarios appear once the Planner has mapped the requirements onto the app.
            </EmptyState>
          </Panel>
        }
      >
        {(list) => {
          // Group only once the map has loaded: regrouping later would remount the cards (and close an open dialog).
          if (map.isPending) return <SkeletonPanel rows={6} />
          const journeys = map.data?.journeys ?? []
          const groups = new Map<string, Scenario[]>()
          for (const s of list) {
            const key = s.journeyId && journeys.some((j) => j.id === s.journeyId) ? s.journeyId : '_other'
            groups.set(key, [...(groups.get(key) ?? []), s])
          }
          return (
            <div className="grid grid-cols-1 items-start gap-6 min-[1500px]:grid-cols-[minmax(0,1fr)_30rem]">
              <div className="space-y-6">
                {[...groups.entries()].map(([key, items]) => {
                  const j = journeys.find((x) => x.id === key)
                  return (
                    <section key={key} aria-labelledby={`group-${key}`}>
                      <h2 id={`group-${key}`} className="mb-3 flex items-center gap-2 text-[1.2rem] font-semibold">
                        <Route className="size-5 text-dim" aria-hidden />
                        {j ? `${j.name} journey` : 'Other scenarios'}
                        <span className="tnum font-mono text-[0.85rem] font-normal text-dim">{items.length}</span>
                      </h2>
                      <div className="grid grid-cols-1 gap-4 min-[1100px]:grid-cols-2">
                        {items.map((s) => (
                          <ScenarioCard key={s.id} s={s} runId={runId} locked={generated} />
                        ))}
                      </div>
                    </section>
                  )
                })}
              </div>
              <Panel className="overflow-hidden min-[1500px]:sticky min-[1500px]:top-32">
                <PanelHeader eyebrow="Coverage" title="Requirements × scenario types" />
                <CoverageMatrix scenarios={list} notFound={map.data?.notFound ?? []} />
              </Panel>
            </div>
          )
        }}
      </QueryState>
    </div>
  )
}
