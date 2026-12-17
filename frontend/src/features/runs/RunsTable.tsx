import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import type { Run } from '@/types'
import { runPath } from '@/app/paths'
import { RunStatusChip } from '@/components/RunStatusChip'
import { formatDateTime, formatDuration } from '@/utils/format'
import { cn } from '@/lib/cn'

export const passRate = (r: Run): number | undefined => {
  const { passed, failed } = r.summary
  if (passed == null || failed == null || passed + failed === 0) return undefined
  return passed / (passed + failed)
}

/** Pass-rate trend for the runs up to and including this one. */
export function Sparkline({ values, label = 'Pass rate trend' }: { values: number[]; label?: string }) {
  if (values.length < 2) return <span className="inline-block w-28 text-dim">—</span>
  const w = 112
  const h = 32
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 6) + 3, h - 3 - v * (h - 6)] as const)
  const last = pts[pts.length - 1]
  const up = values[values.length - 1] >= values[values.length - 2]
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${label}, ${up ? 'up' : 'down'} on the previous run`}>
      <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="var(--color-line)" />
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={up ? 'var(--color-v-pass)' : 'var(--color-v-frontend)'} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--color-fg)" />
    </svg>
  )
}

/** Runs newest first, with pass rate, trend, defects, LLM tokens (cost) and duration. */
export function RunsTable({ runs, showProject, canOpen = () => true }: { runs: Run[]; showProject?: boolean; canOpen?: (r: Run) => boolean }) {
  const chronological = [...runs].reverse()
  return (
    <table className="w-full text-left" data-testid="runs-table">
      <thead className="font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase">
        <tr className="border-b border-line">
          <th className="px-5 py-3 font-normal">Run</th>
          {showProject && <th className="px-3 py-3 font-normal">Project</th>}
          <th className="px-3 py-3 font-normal">Type</th>
          <th className="px-3 py-3 font-normal">Started</th>
          <th className="px-3 py-3 font-normal">Status</th>
          <th className="px-3 py-3 font-normal">Pass rate</th>
          <th className="px-3 py-3 font-normal">Trend</th>
          <th className="px-3 py-3 text-right font-normal">Failed</th>
          <th className="px-3 py-3 text-right font-normal">Flaky</th>
          <th className="px-3 py-3 text-right font-normal">Defects</th>
          <th className="px-3 py-3 text-right font-normal" title="LLM tokens used by the run">Tokens</th>
          <th className="px-3 py-3 text-right font-normal">Duration</th>
          <th className="px-5 py-3">
            <span className="sr-only">Open</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {runs.map((r, i) => {
          const rate = passRate(r)
          const upTo = chronological.slice(0, chronological.length - i).filter((x) => !showProject || x.projectId === r.projectId).slice(-8)
          const trend = upTo.map(passRate).filter((v): v is number => v != null)
          const open = canOpen(r)
          return (
            <tr key={r.id} className={cn('border-b border-line last:border-0', open && 'hover:bg-raised/60', i === 0 && 'bg-raised/40')} data-testid={`run-row-${r.id}`}>
              <td className="px-5 py-3.5 whitespace-nowrap">
                {open ? (
                  <Link to={runPath(r.id)} className="font-mono text-[0.95rem] font-medium text-fg underline-offset-4 hover:underline">
                    {r.id}
                  </Link>
                ) : (
                  <span className="font-mono text-[0.95rem]" title="Summary only (sample)">
                    {r.id}
                  </span>
                )}
                {i === 0 && <span className="ml-2 rounded border border-line-strong px-1.5 py-0.5 text-[0.7rem] text-muted">latest</span>}
              </td>
              {showProject && <td className="max-w-56 truncate px-3 py-3.5 text-muted">{r.project ?? '—'}</td>}
              <td className="px-3 py-3.5 text-[0.88rem] whitespace-nowrap text-muted">{r.from ? `Regression vs ${r.from}` : 'Exploration'}</td>
              <td className="px-3 py-3.5 whitespace-nowrap text-muted">{formatDateTime(r.startedAt)}</td>
              <td className="px-3 py-3.5">
                <RunStatusChip status={r.status} />
              </td>
              <td className="tnum px-3 py-3.5 font-display text-[1.35rem] font-semibold">{rate == null ? <span className="text-dim">—</span> : `${Math.round(rate * 100)}%`}</td>
              <td className="px-3 py-2">
                <Sparkline values={trend} />
              </td>
              <td className={cn('tnum px-3 py-3.5 text-right', r.summary.failed ? 'font-medium text-v-backend' : 'text-muted')}>{r.summary.failed ?? '—'}</td>
              <td className="tnum px-3 py-3.5 text-right text-muted">{r.summary.flaky ?? '—'}</td>
              <td className="tnum px-3 py-3.5 text-right">{r.summary.defects ?? '—'}</td>
              <td className="tnum px-3 py-3.5 text-right font-mono text-[0.85rem] text-muted">{r.summary.tokens != null ? r.summary.tokens.toLocaleString('en-US') : '—'}</td>
              <td className="tnum px-3 py-3.5 text-right font-mono text-[0.85rem] whitespace-nowrap text-muted">{formatDuration(r.summary.durationMs)}</td>
              <td className="px-5 py-3.5 text-right">
                {open && (
                  <Link to={runPath(r.id)} className="inline-flex rounded-lg p-1.5 text-muted hover:bg-raised hover:text-fg" aria-label={`Open ${r.id}`}>
                    <ArrowRight className="size-4.5" />
                  </Link>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
