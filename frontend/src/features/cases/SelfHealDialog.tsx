import { CircleCheck, CircleX, GitBranch, GitPullRequest, Ticket as TicketIcon, WandSparkles, Wrench } from 'lucide-react'
import type { HealProposal } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { useCheckpoints, useHealProposals } from '@/data/queries'
import { Dialog } from '@/components/Overlay'
import { EmptyState, QueryState, SkeletonPanel } from '@/components/States'
import { CheckpointActions } from '@/features/mission/Approvals'
import { maskSensitive } from '@/utils/mask'
import { cn } from '@/lib/cn'

const prStatus = {
  waiting_approval: { label: 'Waiting for your approval', cls: 'border-signal/50 bg-signal-soft text-signal' },
  awaiting_review: { label: 'Pull request awaiting review', cls: 'border-v-pass/40 bg-v-pass/10 text-v-pass' },
  rejected: { label: 'Rejected', cls: 'border-v-backend/40 bg-v-backend/10 text-v-backend' },
} as const

function Proposal({ h, demo }: { h: HealProposal; demo: boolean }) {
  const pr = h.pr && prStatus[h.pr.status]
  return (
    <section className="space-y-3 rounded-[12px] border border-line p-4" data-testid={`heal-${h.kind}`}>
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.8rem] font-semibold',
            h.kind === 'script' ? 'border-v-script/40 bg-v-script/10 text-v-script' : 'border-v-backend/40 bg-v-backend/10 text-v-backend',
          )}
        >
          {h.kind === 'script' ? <WandSparkles className="size-3.5" aria-hidden /> : <Wrench className="size-3.5" aria-hidden />}
          {h.kind === 'script' ? 'Script fix' : 'Application fix'}
        </span>
        {h.ticketKey && (
          <span className="inline-flex items-center gap-1.5 text-[0.85rem] text-muted">
            <TicketIcon className="size-4" aria-hidden /> Linked to <span className="font-mono text-fg">{h.ticketKey}</span>
          </span>
        )}
        {pr && (
          <span className={cn('ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.8rem] font-medium', pr.cls)} data-testid="pr-status">
            <GitPullRequest className="size-3.5" aria-hidden />
            {pr.label}
            {h.pr?.number != null && <span className="font-mono">#{h.pr.number}</span>}
            {demo && h.pr?.status === 'awaiting_review' && ' (sample)'}
          </span>
        )}
      </div>
      <p className="text-[1rem]">{maskSensitive(h.reason)}</p>
      <div className="well overflow-hidden font-mono text-[0.86rem]" data-testid="heal-diff">
        <p className="border-b border-line px-4 py-2 text-[0.8rem] text-dim">{h.file}</p>
        <pre className="overflow-x-auto py-2">
          <div className="bg-v-backend/10 px-4 text-v-backend">
            <span className="mr-3 select-none">-</span>
            {h.before.trim()}
          </div>
          <div className="bg-v-pass/10 px-4 text-v-pass">
            <span className="mr-3 select-none">+</span>
            {h.after.trim()}
          </div>
        </pre>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.9rem] text-muted">
        <span className="flex items-center gap-2">
          <GitBranch className="size-4.5" aria-hidden />
          Branch <code className="rounded-md border border-line bg-raised px-2 py-0.5 font-mono text-fg">{h.branch}</code>
        </span>
        {h.rerun && (
          <span className={cn('flex items-center gap-1.5 font-medium', h.rerun === 'passed' ? 'text-v-pass' : 'text-v-backend')} data-testid="heal-rerun">
            {h.rerun === 'passed' ? <CircleCheck className="size-4.5" aria-hidden /> : <CircleX className="size-4.5" aria-hidden />}
            Re-run with the fix: {h.rerun}
          </span>
        )}
        {h.kind === 'app' && <span>A developer reviews and merges it. Never merged automatically.</span>}
      </div>
    </section>
  )
}

/**
 * US-11: the Healer's script fixes (re-run to prove them) and, when the source repo is
 * connected, the coding agent's application fix linked to the Jira ticket. Pull requests
 * open only after the fixes checkpoint is approved, and are never merged here.
 */
export function SelfHealDialog({ open, onOpenChange, runId, scenarioId }: { open: boolean; onOpenChange: (v: boolean) => void; runId?: string; scenarioId: string }) {
  const { demo } = useDemoMode()
  const heal = useHealProposals(open ? runId : undefined)
  const checkpoints = useCheckpoints(open ? runId : undefined)
  const fixes = checkpoints.data?.find((c) => c.kind === 'fixes')
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <span className="flex items-center gap-2.5">
          <WandSparkles className="size-5 text-v-script" aria-hidden /> Fixes · case {scenarioId}
        </span>
      }
      description="Script problems are fixed and re-run without raising a bug. Confirmed defects can get a proposed code fix linked to the ticket."
      className="w-[min(94vw,56rem)]"
      footer={
        fixes?.status === 'waiting' && runId ? (
          <CheckpointActions runId={runId} checkpoint={fixes} size="md" />
        ) : (
          <p className="text-[0.85rem] text-dim">
            {fixes ? `Fixes checkpoint: ${fixes.status}.` : demo ? 'Demo mode: nothing is pushed to Git or merged.' : 'Pull requests are opened by the backend; nothing is merged from here.'}
          </p>
        )
      }
    >
      <QueryState
        query={heal}
        loading={<SkeletonPanel rows={3} />}
        isEmpty={(h) => !h.some((x) => x.scenarioId === scenarioId)}
        empty={
          <EmptyState title="No fix proposed for this case" icon={<WandSparkles />}>
            The Healer hasn't proposed a fix for case {scenarioId} in this run.
          </EmptyState>
        }
      >
        {(list) => (
          <div className="space-y-4">
            {list
              .filter((x) => x.scenarioId === scenarioId)
              .map((h) => (
                <Proposal key={`${h.kind}-${h.branch}`} h={h} demo={demo} />
              ))}
          </div>
        )}
      </QueryState>
    </Dialog>
  )
}
