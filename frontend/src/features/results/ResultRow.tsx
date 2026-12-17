import { Link } from 'react-router-dom'
import { ArrowRight, CircleCheck, CircleX, Monitor, Repeat, Server, CircleMinus } from 'lucide-react'
import type { Scenario, TestResult } from '@/types'
import { casePath } from '@/app/paths'
import { VerdictBadge } from '@/components/Verdict'
import { maskSensitive } from '@/utils/mask'
import { formatDuration } from '@/utils/format'
import type { ScenarioOutcome } from '@/utils/verdict'
import { cn } from '@/lib/cn'

/** Shared by the header and the rows so columns line up */
export const RESULT_COLS =
  'grid-cols-[minmax(10rem,0.9fr)_minmax(0,1fr)_5.5rem_minmax(0,1fr)_8.5rem] min-[1500px]:grid-cols-[minmax(14rem,1.1fr)_minmax(0,1fr)_6.5rem_minmax(0,1fr)_11rem]'

function LayerCard({ layer, result }: { layer: 'ui' | 'api'; result?: TestResult }) {
  const Icon = layer === 'ui' ? Monitor : Server
  const status = result?.status
  const StatusIcon = status === 'passed' ? CircleCheck : status === 'failed' ? CircleX : CircleMinus
  const flaky = status === 'passed' && (result?.evidence.retries ?? 0) > 0
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1.5 rounded-[12px] border px-4 py-3',
        status === 'failed' ? 'border-v-backend/45 bg-v-backend/[0.07]' : status === 'passed' ? 'border-line bg-raised/60' : 'border-line border-dashed',
      )}
      data-testid={`${layer}-result`}
      data-status={status ?? 'none'}
    >
      <div className="flex items-center gap-2">
        <Icon className="size-4 text-dim" aria-hidden />
        <span className="font-mono text-[0.72rem] tracking-[0.14em] text-dim uppercase max-[1499px]:sr-only">{layer === 'ui' ? 'UI' : 'API'}</span>
        <span className={cn('ml-1 flex items-center gap-1.5 font-medium', status === 'failed' ? 'text-v-backend' : status === 'passed' ? 'text-v-pass' : 'text-dim')}>
          <StatusIcon className="size-4" aria-hidden />
          {status === 'failed' ? 'Failed' : status === 'passed' ? 'Passed' : status === 'skipped' ? 'Skipped' : 'No result'}
        </span>
        {flaky && (
          <span className="flex items-center gap-1 rounded-full border border-line-strong bg-surface px-2 py-0.5 text-[0.72rem] font-medium text-muted" title="Passed on retry">
            <Repeat className="size-3" aria-hidden /> Flaky
          </span>
        )}
        {result && <span className="tnum ml-auto font-mono text-[0.8rem] whitespace-nowrap text-dim">{formatDuration(result.durationMs)}</span>}
      </div>
      {result?.error && <p className="line-clamp-2 font-mono text-[0.8rem] text-muted">{maskSensitive(result.error)}</p>}
      {result?.evidence.checks && result.evidence.checks.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="API checks" data-testid="api-checks">
          {result.evidence.checks.map((c) => (
            <li
              key={c.label}
              className={cn('flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[0.72rem]', c.passed ? 'border-v-pass/30 text-v-pass' : 'border-v-backend/40 bg-v-backend/5 text-v-backend')}
            >
              {c.passed ? <CircleCheck className="size-3" aria-label="passed" /> : <CircleX className="size-3" aria-label="failed" />}
              {c.label}
            </li>
          ))}
        </ul>
      )}
      {(result?.evidence.specSource || result?.evidence.note) && (
        <p className="text-[0.78rem] text-dim">
          {result.evidence.specSource && <>Built from {result.evidence.specSource}</>}
          {result.evidence.specSource && result.evidence.note && ' · '}
          {result.evidence.note && <span className="text-muted italic">{maskSensitive(result.evidence.note)}</span>}
        </p>
      )}
    </div>
  )
}

/** Where does it break? API failing points at the backend; UI-only failures point at the frontend or the script. */
function Origin({ o }: { o: ScenarioOutcome }) {
  if (!o.failed) return <span className="text-dim" aria-hidden>·</span>
  const apiFailed = o.api?.status === 'failed'
  return (
    <span className={cn('rounded-md px-2 py-1 text-center font-mono text-[0.7rem] leading-tight tracking-[0.08em] uppercase', apiFailed ? 'bg-v-backend/12 text-v-backend' : 'bg-v-frontend/12 text-v-frontend')}>
      {apiFailed ? 'Starts in backend' : 'UI only'}
    </span>
  )
}

export function ResultRow({ o, scenario, runId }: { o: ScenarioOutcome; scenario?: Scenario; runId: string }) {
  return (
    <li
      className={cn('grid items-center gap-3 px-5 py-3.5', RESULT_COLS, o.failed && 'bg-v-backend/[0.03]')}
      data-testid={`result-${o.scenarioId}`}
    >
      <div className="min-w-0">
        <p className="flex items-center gap-2">
          <span className="font-mono text-[0.9rem] font-semibold text-muted">{o.scenarioId}</span>
          <span className="truncate font-medium">{scenario?.title ?? '—'}</span>
        </p>
        {scenario && <p className="mt-0.5 truncate text-[0.8rem] text-dim">{scenario.requirementId} · {scenario.type}</p>}
      </div>
      <LayerCard layer="ui" result={o.ui} />
      <div className="flex justify-center">
        <Origin o={o} />
      </div>
      <LayerCard layer="api" result={o.api} />
      <div className="flex items-center justify-end gap-2">
        {o.verdict === 'pending' ? (
          <span className="text-[0.82rem] text-dim">Awaiting verdict</span>
        ) : (
          <VerdictBadge verdict={o.needsReview ? 'needs_review' : o.verdict} size="sm" />
        )}
        {o.failed && (
          <Link to={casePath(runId, o.scenarioId)} className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-fg" aria-label={`Open case ${o.scenarioId}`}>
            <ArrowRight className="size-4.5" />
          </Link>
        )}
      </div>
    </li>
  )
}
