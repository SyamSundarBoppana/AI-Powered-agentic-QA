import { TriangleAlert } from 'lucide-react'
import type { NotFoundRequirement, Scenario, ScenarioType } from '@/types'
import { cn } from '@/lib/cn'

const TYPES: ScenarioType[] = ['positive', 'negative', 'edge']

interface Row {
  id: string
  title?: string
  /** approved scenarios: these get tests */
  counts: Record<ScenarioType, string[]>
  /** not reviewed yet */
  pending: Record<ScenarioType, string[]>
  notFound?: NotFoundRequirement
}

/**
 * Requirements (rows) × scenario types (columns), US-03 AC4. Only approved scenarios count
 * as covered (they are the ones that get tests); unreviewed ones are shown as pending and
 * rejected ones don't count. Uncovered requirements are flagged.
 */
export function CoverageMatrix({ scenarios, notFound }: { scenarios: Scenario[]; notFound: NotFoundRequirement[] }) {
  const rows = new Map<string, Row>()
  const row = (id: string) => {
    if (!rows.has(id)) rows.set(id, { id, counts: { positive: [], negative: [], edge: [] }, pending: { positive: [], negative: [], edge: [] } })
    return rows.get(id)!
  }
  for (const s of scenarios) {
    const r = row(s.requirementId)
    r.title ??= s.requirementTitle
    if (s.approved === true) r.counts[s.type].push(s.id)
    else if (s.approved === null) r.pending[s.type].push(s.id)
  }
  for (const n of notFound) {
    const r = row(n.requirementId)
    r.title ??= n.title
    r.notFound = n
  }
  const list = [...rows.values()].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
  const isEmpty = (r: Row) => TYPES.every((t) => r.counts[t].length === 0 && r.pending[t].length === 0)
  const uncovered = list.filter(isEmpty)
  const covered = list.filter((r) => TYPES.some((t) => r.counts[t].length > 0)).length
  const pendingTotal = scenarios.filter((x) => x.approved === null).length

  return (
    <div>
      <p className="mx-5 mt-4 text-[0.9rem] text-muted" data-testid="coverage-summary">
        <b className="tnum text-fg">{covered}</b> of <span className="tnum">{list.length}</span> requirements covered by approved scenarios
        {pendingTotal > 0 && (
          <>
            {' '}
            · <span className="tnum">{pendingTotal}</span> scenarios waiting for review
          </>
        )}
      </p>
      {uncovered.length > 0 && (
        <p className="mx-5 mt-4 flex items-center gap-2 rounded-lg border border-v-backend/40 bg-v-backend/10 px-3.5 py-2.5 text-[0.9rem]" role="status">
          <TriangleAlert className="size-4.5 shrink-0 text-v-backend" aria-hidden />
          <span>
            <b className="tnum">{uncovered.length}</b> {uncovered.length === 1 ? 'requirement has' : 'requirements have'} no scenarios: <span className="font-mono">{uncovered.map((u) => u.id).join(', ')}</span>
          </span>
        </p>
      )}
      <table className="w-full table-fixed text-left" data-testid="coverage-matrix">
        <caption className="sr-only">Scenario coverage by requirement and scenario type</caption>
        <thead>
          <tr className="font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase">
            <th scope="col" className="px-5 py-3 font-normal">Requirement</th>
            {TYPES.map((t) => (
              <th key={t} scope="col" className="w-[5.25rem] px-1.5 py-3 text-center font-normal">
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const none = isEmpty(r)
            return (
              <tr key={r.id} className={cn('border-t border-line', none && 'bg-v-backend/[0.06]')} data-testid={`coverage-${r.id}`} data-uncovered={none}>
                <th scope="row" className="py-3 pr-2 pl-5 font-normal">
                  <span className="flex items-center gap-2">
                    {none && <TriangleAlert className="size-4 shrink-0 text-v-backend" aria-label="Uncovered" />}
                    <span className="shrink-0 font-mono text-[0.88rem] whitespace-nowrap text-muted">{r.id}</span>
                    <span className="min-w-0 truncate text-[0.92rem]" title={r.title}>{r.title}</span>
                  </span>
                  {r.notFound && <span className="mt-0.5 block text-[0.8rem] text-dim">Not found in the app</span>}
                </th>
                {TYPES.map((t) => {
                  const ids = r.counts[t]
                  const pend = r.pending[t]
                  const n = ids.length
                  const p = pend.length
                  return (
                    <td key={t} className="px-1.5 py-2">
                      <div
                        className={cn(
                          'flex h-11 flex-col items-center justify-center rounded-lg border text-center',
                          n === 0 && p === 0 && (none ? 'border-v-backend/30 border-dashed' : 'border-line border-dashed'),
                          n === 0 && p > 0 && 'border-line-strong border-dashed bg-raised',
                          n === 1 && 'border-v-pass/30 bg-v-pass/15',
                          n >= 2 && 'border-v-pass/50 bg-v-pass/35',
                        )}
                        title={[ids.length ? `Approved: ${ids.join(', ')}` : '', p ? `Pending review: ${pend.join(', ')}` : ''].filter(Boolean).join(' · ') || 'Not covered'}
                        data-pending={p || undefined}
                      >
                        <span className={cn('tnum font-display text-[1.05rem] font-semibold', n === 0 ? 'text-dim' : 'text-fg')}>{n === 0 ? (p ? `${p}?` : '—') : n}</span>
                        {(n > 0 || p > 0) && (
                          <span className="font-mono text-[0.65rem] text-muted">
                            {ids.join(' ')}
                            {p > 0 && <span className="text-dim">{`${n ? ' ' : ''}${pend.join(' ')} pending`}</span>}
                          </span>
                        )}
                      </div>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="flex flex-wrap items-center gap-4 px-5 py-3 text-[0.78rem] text-dim">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded border border-dashed border-line-strong" /> none</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded border border-dashed border-line-strong bg-raised" /> pending review</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-v-pass/15" /> 1 approved</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-v-pass/35" /> 2+ approved</span>
      </p>
    </div>
  )
}
