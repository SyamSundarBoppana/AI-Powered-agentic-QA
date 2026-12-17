import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, FileSearch, Ticket as TicketIcon, WandSparkles, Wrench } from 'lucide-react'
import { casePath, runPath } from '@/app/paths'
import { useAnalysis, useHealProposals, useResults, useScenarios, useTickets } from '@/data/queries'
import { Button, buttonClass } from '@/components/Button'
import { Label, Panel, PanelHeader } from '@/components/Panel'
import { EmptyState, QueryState, SkeletonPanel } from '@/components/States'
import { ConfidenceMeter, VerdictBadge, VerdictStamp, verdictAction } from '@/components/Verdict'
import { EvidenceTabs } from '@/features/cases/EvidenceTabs'
import { EvidenceTimeline } from '@/features/cases/EvidenceTimeline'
import { SelfHealDialog } from '@/features/cases/SelfHealDialog'
import { TicketPreview } from '@/features/cases/TicketPreview'
import { byId, outcomes, type ScenarioOutcome } from '@/utils/verdict'
import { cn } from '@/lib/cn'

function CaseList({ runId, cases, current }: { runId: string; cases: ScenarioOutcome[]; current?: string }) {
  return (
    <nav className="panel overflow-hidden" aria-label="Cases in this run">
      <p className="border-b border-line px-4 py-3 font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase">Cases · {cases.length}</p>
      <ul className="p-2">
        {cases.map((c) => (
          <li key={c.scenarioId}>
            <Link
              to={casePath(runId, c.scenarioId)}
              aria-current={c.scenarioId === current ? 'page' : undefined}
              className={cn(
                'flex flex-col gap-1.5 rounded-[10px] px-3 py-2.5 transition-colors',
                c.scenarioId === current ? 'bg-raised' : 'hover:bg-raised/60',
              )}
            >
              <span className="font-mono text-[0.9rem]">Case {c.scenarioId}</span>
              {c.verdict === 'pending' ? (
                <span className="text-[0.8rem] text-dim">Awaiting verdict</span>
              ) : (
                <VerdictBadge verdict={c.needsReview ? 'needs_review' : c.verdict} size="sm" />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default function CaseFilePage() {
  const { runId, scenarioId } = useParams()
  const [search, setSearch] = useSearchParams()
  const results = useResults(runId)
  const analysis = useAnalysis(runId)
  const scenarios = useScenarios(runId)
  const tickets = useTickets(runId)
  const heal = useHealProposals(runId)
  // Both dialogs are driven by the URL (?ticket=1, ?heal=1) so Presentation mode can deep-link them.
  const toggle = (key: 'ticket' | 'heal') => (v: boolean) => {
    const next = new URLSearchParams(search)
    if (v) next.set(key, '1')
    else next.delete(key)
    setSearch(next, { replace: true })
  }
  const ticketOpen = search.get('ticket') === '1'
  const healOpen = search.get('heal') === '1'
  const setTicketOpen = toggle('ticket')
  const setHealOpen = toggle('heal')

  return (
    <QueryState
      query={results}
      loading={<SkeletonPanel rows={8} />}
      isEmpty={(r) => !r.some((x) => x.status === 'failed')}
      empty={
        <Panel>
          <EmptyState icon={<FileSearch />} title="No cases opened">
            Every test passed, or the Executor hasn't reported results yet. Failures become case files here.
          </EmptyState>
        </Panel>
      }
    >
      {(res) => {
        const cases = outcomes(res, analysis.data)
          .filter((o) => o.failed)
          .sort(byId)
        const hero = cases.find((c) => c.verdict === 'backend_defect') ?? cases[0]
        if (!scenarioId) return <Navigate replace to={casePath(runId, hero.scenarioId)} />
        const c = cases.find((x) => x.scenarioId === scenarioId)
        if (!c)
          return (
            <Panel>
              <EmptyState icon={<FileSearch />} title={`No case for ${scenarioId}`} action={<Link className={buttonClass()} to={casePath(runId, hero.scenarioId)}>Open case {hero.scenarioId}</Link>}>
                This scenario has no failure in {runId}.
              </EmptyState>
            </Panel>
          )
        const scenario = scenarios.data?.find((s) => s.id === c.scenarioId)
        const ticket = tickets.data?.find((t) => t.scenarioId === c.scenarioId)
        const a = c.analysis
        const isScript = a?.category === 'script_issue'
        const fixes = heal.data?.filter((h) => h.scenarioId === c.scenarioId) ?? []
        const next = a && verdictAction[a.category]

        return (
          <div className="grid grid-cols-[14rem_minmax(0,1fr)] items-start gap-6 min-[1600px]:grid-cols-[16rem_minmax(0,1fr)]">
            <CaseList runId={runId!} cases={cases} current={c.scenarioId} />

            <article className="min-w-0 space-y-5" data-testid="case-file">
              <header className={cn('panel p-6', c.needsReview && 'border-signal border-dashed')}>
                <div className="flex flex-wrap items-start gap-6">
                  <div className="min-w-[min(100%,30rem)] flex-1">
                    <p className="mb-2 font-mono text-[0.75rem] tracking-[0.16em] text-dim uppercase">
                      Case file · {c.scenarioId} · {runId}
                    </p>
                    <h1 className="text-[1.9rem] leading-tight font-semibold">{scenario?.title ?? `Scenario ${c.scenarioId}`}</h1>
                    {scenario && (
                      <p className="mt-1 text-muted">
                        Covers <span className="font-mono">{scenario.requirementId}</span>
                        {scenario.requirementTitle && ` · ${scenario.requirementTitle}`}
                      </p>
                    )}
                  </div>
                  {a ? (
                    <div className="flex flex-wrap items-center gap-8">
                      <VerdictStamp key={c.scenarioId} category={a.category} needsReview={c.needsReview} />
                      <ConfidenceMeter value={a.confidence} />
                    </div>
                  ) : (
                    <p className="rounded-lg border border-line-strong px-4 py-3 text-muted">The Analyst hasn't reached a verdict yet.</p>
                  )}
                </div>

                {a && (
                  <div className="mt-6 border-t border-line pt-5">
                    <Label className="mb-2">The agent's explanation</Label>
                    <p className="max-w-5xl text-[1.4rem] leading-relaxed text-fg" data-testid="explanation">
                      {a.explanation}
                    </p>
                  </div>
                )}

                {next && (
                  <p className="mt-5 flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-raised px-4 py-3 text-[1rem]" data-testid="next-action">
                    <ArrowRight className="size-4.5 text-dim" aria-hidden />
                    <span className="font-mono text-[0.72rem] tracking-[0.14em] text-dim uppercase">What happens next</span>
                    <span className="font-medium">{c.needsReview ? `Needs review first (confidence below 60%). Suggested: ${next.action.charAt(0).toLowerCase()}${next.action.slice(1)}` : next.action}</span>
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5" role="toolbar" aria-label="Case actions">
                  {!isScript && (
                    <Button variant="primary" size="lg" onClick={() => setTicketOpen(true)} data-testid="open-ticket">
                      <TicketIcon /> {ticket?.jiraKey ? `View ticket ${ticket.jiraKey}` : ticket?.draft ? 'Review Jira draft' : 'Raise Jira ticket'}
                    </Button>
                  )}
                  {isScript && (
                    <Button variant="primary" size="lg" onClick={() => setHealOpen(true)} className="bg-v-script text-white hover:bg-v-script/90" data-testid="open-heal">
                      <WandSparkles /> Self-heal
                    </Button>
                  )}
                  {!isScript && fixes.some((f) => f.kind === 'app') && (
                    <Button variant="secondary" size="lg" onClick={() => setHealOpen(true)} data-testid="open-fix">
                      <Wrench /> Proposed code fix
                    </Button>
                  )}
                  {isScript && (
                    <Button variant="secondary" size="lg" onClick={() => setTicketOpen(true)}>
                      <TicketIcon /> Raise Jira ticket
                    </Button>
                  )}
                  <Link to={runPath(runId, 'results')} className={buttonClass('ghost', 'lg', 'ml-auto')}>
                    <ArrowLeft /> All results
                  </Link>
                </div>
              </header>

              <div className="grid grid-cols-1 gap-5 min-[1500px]:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
                <Panel>
                  <PanelHeader eyebrow="Matched by correlation id" title="Evidence timeline" />
                  <div className="p-5">
                    <EvidenceTimeline ui={c.ui} api={c.api} analysis={a} />
                  </div>
                </Panel>
                <Panel className="self-start">
                  <PanelHeader eyebrow="Exhibits" title="Evidence" />
                  <EvidenceTabs ui={c.ui} api={c.api} />
                </Panel>
              </div>
            </article>

            <TicketPreview open={ticketOpen} onOpenChange={setTicketOpen} ticket={ticket} scenarioId={c.scenarioId} runId={runId} />
            <SelfHealDialog open={healOpen} onOpenChange={setHealOpen} runId={runId} scenarioId={c.scenarioId} />
          </div>
        )
      }}
    </QueryState>
  )
}
