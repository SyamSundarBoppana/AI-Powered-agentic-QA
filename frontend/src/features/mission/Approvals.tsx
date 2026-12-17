import { useState, type ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, CircleX, CodeXml, GitPullRequest, Hand, ListChecks, Ticket as TicketIcon, type LucideProps } from 'lucide-react'
import type { Checkpoint, CheckpointKind } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { casePath, runPath } from '@/app/paths'
import { useCheckpoints, useScenarios } from '@/data/queries'
import { useAction } from '@/data/useAction'
import { Button, buttonClass } from '@/components/Button'
import { ConfirmDialog, DisabledHint } from '@/components/Overlay'
import { Panel, PanelHeader } from '@/components/Panel'
import { cn } from '@/lib/cn'

const kindMeta: Record<CheckpointKind, { label: string; icon: ComponentType<LucideProps> }> = {
  scenarios: { label: 'Scenarios', icon: ListChecks },
  scripts: { label: 'Scripts', icon: CodeXml },
  tickets: { label: 'Jira ticket', icon: TicketIcon },
  fixes: { label: 'Fixes', icon: GitPullRequest },
}

const area = 'w-full min-h-24 rounded-[10px] border border-line-strong bg-surface px-3 py-2 text-[0.92rem] outline-none focus:border-signal'

function openHref(runId: string, c: Checkpoint): { href: string; label: string } {
  if (c.kind === 'scenarios') return { href: runPath(runId, 'scenarios'), label: 'Review scenarios' }
  if (c.kind === 'scripts') return { href: runPath(runId, 'code'), label: 'Open the code' }
  if (c.kind === 'tickets') return { href: casePath(runId, c.scenarioId ?? 'S1', 'ticket'), label: 'Open the draft' }
  return { href: casePath(runId, 'S2', 'heal'), label: 'Open the fixes' }
}

/** Decision buttons for one checkpoint. Shared by the Approvals panel, the Scenarios page and the case-file dialogs. */
export function CheckpointActions({ runId, checkpoint, size = 'sm' }: { runId: string; checkpoint: Checkpoint; size?: 'sm' | 'md' }) {
  const { demo, source } = useDemoMode()
  const scenarios = useScenarios(checkpoint.kind === 'scenarios' ? runId : undefined)
  const { run, pending } = useAction()
  const [confirm, setConfirm] = useState<'approve' | 'reject' | null>(null)
  const [comment, setComment] = useState('')
  if (checkpoint.status !== 'waiting') return null

  const decide = async (approved: boolean) => {
    setConfirm(null)
    await run({
      action: () => source.decideCheckpoint(runId, checkpoint.id, approved, approved ? undefined : comment.trim() || undefined),
      success: approved ? `${kindMeta[checkpoint.kind].label}: approved` : `${kindMeta[checkpoint.kind].label}: rejected with your comment`,
      invalidate: ['checkpoints', 'scenarios', 'tickets', 'heal', 'runs'],
    })
    setComment('')
  }

  if (source.mode === 'live')
    return (
      <DisabledHint reason="The backend API has no endpoint for checkpoint decisions yet.">
        <Button size={size} variant="primary" disabled>
          Approve
        </Button>
      </DisabledHint>
    )

  const pendingCount = scenarios.data?.filter((s) => s.approved === null).length ?? 0
  const approvedCount = scenarios.data?.filter((s) => s.approved === true).length ?? 0
  const approveCopy: Record<CheckpointKind, { label: string; title: string; body: string }> = {
    scenarios: {
      label: `Continue with ${approvedCount} approved`,
      title: 'Continue to script generation?',
      body: pendingCount ? `${pendingCount} scenarios are still unreviewed. Only the ${approvedCount} approved scenarios get tests.` : `The ${approvedCount} approved scenarios get tests.`,
    },
    scripts: { label: 'Approve and run', title: 'Run the generated scripts?', body: 'The Executor runs the UI and API tests against the staging app.' },
    tickets: {
      label: 'Approve and file',
      title: 'File this ticket in Jira?',
      body: demo ? 'Demo mode: your decision is recorded here, but nothing is sent to Jira.' : 'The Reporter files the draft in Jira with the evidence attached.',
    },
    fixes: {
      label: 'Approve pull requests',
      title: 'Open pull requests for review?',
      body: demo ? 'Demo mode: your decision is recorded here, but nothing is pushed to Git.' : 'The Healer opens the pull requests. They are never merged without a person reviewing them.',
    },
  }
  const a = approveCopy[checkpoint.kind]

  return (
    <>
      {checkpoint.kind !== 'scenarios' && (
        <Button size={size} variant="ghost" onClick={() => setConfirm('reject')} disabled={pending} data-testid={`reject-${checkpoint.kind}`}>
          <CircleX /> Reject
        </Button>
      )}
      <Button
        size={size}
        variant="primary"
        onClick={() => setConfirm('approve')}
        loading={pending}
        disabled={checkpoint.kind === 'scenarios' && approvedCount === 0}
        data-testid={`approve-${checkpoint.kind}`}
      >
        <CircleCheck /> {a.label}
      </Button>
      <ConfirmDialog open={confirm === 'approve'} onOpenChange={(v) => setConfirm(v ? 'approve' : null)} title={a.title} description={a.body} confirmLabel={a.label} onConfirm={() => void decide(true)} />
      <ConfirmDialog
        open={confirm === 'reject'}
        onOpenChange={(v) => setConfirm(v ? 'reject' : null)}
        title={`Reject: ${checkpoint.title}`}
        description="Tell the agent why. It uses your comment to improve the next attempt."
        confirmLabel="Reject"
        danger
        onConfirm={() => void decide(false)}
      >
        <label className="block space-y-1.5">
          <span className="text-[0.88rem] font-medium">Comment</span>
          <textarea className={area} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="e.g. Use the data-testid locators only" data-testid="reject-comment" />
        </label>
      </ConfirmDialog>
    </>
  )
}

const statusBadge = {
  waiting: { label: 'Waiting for you', cls: 'border-signal/50 bg-signal-soft text-signal', icon: Hand },
  approved: { label: 'Approved', cls: 'border-v-pass/40 bg-v-pass/10 text-v-pass', icon: CircleCheck },
  rejected: { label: 'Rejected', cls: 'border-v-backend/40 bg-v-backend/10 text-v-backend', icon: CircleX },
} as const

/** US-12: checkpoints where the agent pauses and shows what it wants to do. Hidden when the run has none. */
export function Approvals({ runId, waitingAgent }: { runId?: string; waitingAgent?: boolean }) {
  const checkpoints = useCheckpoints(runId)
  if (!runId) return null
  if (checkpoints.isError) {
    if (!waitingAgent) return null
    return (
      <Panel className="border-signal/50 px-5 py-4" data-testid="approvals">
        <p className="flex items-center gap-2 font-medium text-signal">
          <Hand className="size-4.5" aria-hidden /> An agent is waiting for approval
        </p>
        <p className="mt-1 text-[0.9rem] text-muted">The backend API has no endpoint for checkpoints yet, so the decision can't be made here.</p>
      </Panel>
    )
  }
  const list = checkpoints.data ?? []
  if (!list.length) return null
  const waiting = list.filter((c) => c.status === 'waiting').length

  // Nothing waiting: one quiet line with the decisions, so it doesn't push the run down.
  if (!waiting)
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.88rem] text-muted" data-testid="approvals" data-waiting="0">
        <span className="font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase">Checkpoints</span>
        {list.map((c) => {
          const b = statusBadge[c.status]
          return (
            <span key={c.id} className="flex items-center gap-1.5" data-testid={`checkpoint-${c.kind}`} data-status={c.status} title={c.comment ? `Your comment: ${c.comment}` : c.detail}>
              <b.icon className={cn('size-4', c.status === 'approved' ? 'text-v-pass' : 'text-v-backend')} aria-hidden />
              {kindMeta[c.kind].label} {c.status}
            </span>
          )
        })}
      </div>
    )

  return (
    <Panel className={cn(waiting && 'border-signal/60 ring-1 ring-signal/20')} data-testid="approvals">
      <PanelHeader
        eyebrow="Approval mode"
        title={waiting ? `${waiting} ${waiting === 1 ? 'checkpoint is' : 'checkpoints are'} waiting for you` : 'Checkpoints'}
        actions={
          waiting > 0 && (
            <span className="flex items-center gap-1.5 rounded-full border border-signal/50 bg-signal-soft px-2.5 py-0.5 text-[0.8rem] font-medium text-signal">
              <span className="size-2 animate-pulse rounded-full bg-signal-bright" aria-hidden /> Paused
            </span>
          )
        }
      />
      <ul className="divide-y divide-line">
        {list.map((c) => {
          const K = kindMeta[c.kind].icon
          const b = statusBadge[c.status]
          const open = openHref(runId, c)
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5" data-testid={`checkpoint-${c.kind}`} data-status={c.status}>
              <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-[10px] border', c.status === 'waiting' ? 'border-signal/50 bg-signal-soft text-signal' : 'border-line bg-raised text-dim')}>
                <K className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.title}</p>
                {c.detail && <p className="text-[0.86rem] text-muted">{c.detail}</p>}
                {c.comment && <p className="mt-0.5 text-[0.85rem] text-muted italic">Your comment: “{c.comment}”</p>}
              </div>
              <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.8rem] font-medium', b.cls)}>
                <b.icon className="size-3.5" aria-hidden /> {b.label}
              </span>
              <div className="flex items-center gap-2">
                <Link to={open.href} className={buttonClass('secondary', 'sm')}>
                  {open.label}
                </Link>
                <CheckpointActions runId={runId} checkpoint={c} />
              </div>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
