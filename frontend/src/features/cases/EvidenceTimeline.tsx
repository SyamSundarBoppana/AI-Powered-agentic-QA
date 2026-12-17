import type { ReactNode } from 'react'
import { Link2, Monitor, Network, Server } from 'lucide-react'
import type { Analysis, NetworkEntry, TestResult } from '@/types'
import { Label } from '@/components/Panel'
import { maskSensitive, maskUrl } from '@/utils/mask'
import { formatDuration } from '@/utils/format'
import { cn } from '@/lib/cn'

function pathOf(url: string): string {
  try {
    const u = new URL(url)
    return u.pathname + u.search
  } catch {
    return url
  }
}

export function statusTone(status: number): string {
  if (status >= 500) return 'text-v-backend border-v-backend/40 bg-v-backend/10'
  if (status >= 400) return 'text-v-frontend border-v-frontend/40 bg-v-frontend/10'
  if (status >= 300) return 'text-v-env border-v-env/40 bg-v-env/10'
  return 'text-v-pass border-v-pass/40 bg-v-pass/10'
}

function CorrChip({ id }: { id?: string }) {
  if (!id) return null
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-raised px-2 py-0.5 font-mono text-[0.75rem] text-fg" title="Correlation id">
      <Link2 className="size-3.5" aria-hidden />
      {id}
    </span>
  )
}

function Step({ icon, title, meta, children, last }: { icon: ReactNode; title: string; meta?: ReactNode; children: ReactNode; last?: boolean }) {
  return (
    <li className="relative flex gap-4 pb-7 last:pb-0">
      {!last && <span className="absolute top-11 bottom-0 left-[1.3rem] w-px bg-line-strong" aria-hidden />}
      <span className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full border border-line-strong bg-raised text-muted [&_svg]:size-5">
        {icon}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="mb-2 flex flex-wrap items-center gap-2.5">
          <h3 className="text-[1.05rem] font-semibold">{title}</h3>
          {meta}
        </div>
        {children}
      </div>
    </li>
  )
}

/**
 * One vertical story per failure: the UI step that failed → the network request →
 * the server log, linked by correlation id.
 */
export function EvidenceTimeline({ ui, api, analysis }: { ui?: TestResult; api?: TestResult; analysis?: Analysis }) {
  const corr = ui?.evidence.correlationId ?? api?.evidence.correlationId
  const network: NetworkEntry[] = [...(ui?.evidence.network ?? []), ...(api?.evidence.network ?? [])]
  const request =
    network.find((n) => corr && n.correlationId === corr) ?? network.find((n) => n.status >= 400) ?? network[network.length - 1]
  const logs = analysis?.logLines ?? []

  return (
    <ol data-testid="evidence-timeline">
      <Step
        icon={<Monitor />}
        title="UI step"
        meta={
          <>
            {ui && (
              <span className={cn('rounded-md border px-2 py-0.5 font-mono text-[0.75rem]', ui.status === 'failed' ? statusTone(500) : statusTone(200))}>
                {ui.status === 'failed' ? 'FAILED' : 'PASSED'} · {formatDuration(ui.durationMs)}
              </span>
            )}
            <CorrChip id={ui?.evidence.correlationId} />
          </>
        }
      >
        {ui ? (
          <div className="space-y-1.5">
            {ui.evidence.failedStep && <p className="text-[1.02rem]">{ui.evidence.failedStep}</p>}
            {ui.error && <p className="rounded-lg border border-line bg-ink px-3 py-2 font-mono text-[0.85rem] text-v-backend">{maskSensitive(ui.error)}</p>}
          </div>
        ) : (
          <p className="text-muted">No UI result recorded for this case.</p>
        )}
      </Step>

      <Step icon={<Network />} title="Network request" meta={<CorrChip id={request?.correlationId} />}>
        {request ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-ink px-3.5 py-2.5 font-mono text-[0.92rem]">
            <span className="font-semibold text-fg">{request.method}</span>
            <span className="min-w-0 flex-1 truncate text-muted" title={maskUrl(request.url)}>
              {maskUrl(pathOf(request.url))}
            </span>
            <span className={cn('rounded-md border px-2 py-0.5 text-[0.85rem]', statusTone(request.status))}>{request.status}</span>
            <span className="tnum text-dim">{formatDuration(request.durationMs)}</span>
          </div>
        ) : (
          <p className="text-muted">No network request captured.</p>
        )}
        {api?.error && (
          <p className="mt-2 text-[0.9rem] text-muted">
            <Label className="mr-2 inline">API test</Label>
            {maskSensitive(api.error)}
          </p>
        )}
      </Step>

      <Step icon={<Server />} title="Server log" meta={<CorrChip id={logs.find((l) => l.correlationId)?.correlationId} />} last>
        {logs.length ? (
          <pre className="scroll-thin overflow-x-auto well py-2 font-mono text-[0.82rem] leading-relaxed" data-testid="server-log">
            {logs.map((l) => (
              <div
                key={l.n}
                className={cn(
                  'flex gap-4 px-3',
                  l.stack && 'border-l-2 border-v-backend bg-v-backend/10',
                  !l.stack && l.level === 'error' && 'text-v-backend',
                  !l.stack && l.level === 'warn' && 'text-v-frontend',
                )}
              >
                <span className="tnum w-6 shrink-0 text-right text-dim select-none">{l.n}</span>
                <span className={cn('whitespace-pre', l.stack ? 'text-v-backend' : l.level === 'info' ? 'text-muted' : undefined)}>{maskSensitive(l.text)}</span>
              </div>
            ))}
          </pre>
        ) : (
          <p className="text-muted">No server log lines were matched to this case.</p>
        )}
      </Step>
    </ol>
  )
}
