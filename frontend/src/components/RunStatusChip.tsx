import { CircleCheck, CircleX, Clock, LoaderCircle, Ban } from 'lucide-react'
import type { RunStatus } from '@/types'
import { cn } from '@/lib/cn'

const meta: Record<RunStatus, { label: string; cls: string; icon: typeof Clock }> = {
  queued: { label: 'Queued', cls: 'text-muted border-line-strong', icon: Clock },
  running: { label: 'Investigating', cls: 'text-signal border-signal/50 bg-signal-soft', icon: LoaderCircle },
  completed: { label: 'Completed', cls: 'text-v-pass border-v-pass/40 bg-v-pass/10', icon: CircleCheck },
  failed: { label: 'Failed', cls: 'text-v-backend border-v-backend/40 bg-v-backend/10', icon: CircleX },
  cancelled: { label: 'Cancelled', cls: 'text-muted border-line-strong', icon: Ban },
}

export function RunStatusChip({ status, className, testId }: { status: RunStatus; className?: string; testId?: string }) {
  const m = meta[status] ?? meta.queued
  const Icon = m.icon
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.8rem] font-medium', m.cls, className)} data-testid={testId}>
      <Icon className={cn('size-3.5', status === 'running' && 'animate-spin')} aria-hidden />
      {m.label}
    </span>
  )
}
