import { ExternalLink, MessageSquareText, Paperclip, Ticket as TicketIcon } from 'lucide-react'
import type { Ticket } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { useCheckpoints } from '@/data/queries'
import { CheckpointActions } from '@/features/mission/Approvals'
import { formatDateTime } from '@/utils/format'
import { Button } from '@/components/Button'
import { Dialog, DisabledHint } from '@/components/Overlay'
import { Label } from '@/components/Panel'
import { EmptyState } from '@/components/States'
import { maskSensitive } from '@/utils/mask'
import { cn } from '@/lib/cn'

const severityCls = {
  critical: 'text-v-backend border-v-backend/40 bg-v-backend/10',
  major: 'text-v-frontend border-v-frontend/40 bg-v-frontend/10',
  minor: 'text-v-env border-v-env/40 bg-v-env/10',
  trivial: 'text-muted border-line-strong',
}

/**
 * Jira ticket preview. Shows the Jira key and link only when the backend reports one.
 * With auto-creation off (tickets checkpoint) the draft waits for approval (US-08 AC3);
 * a repeat failure shows the comment added to the open ticket instead of a duplicate (AC2).
 * The API spec has no "create ticket" endpoint, so filing by hand is disabled with a reason.
 */
export function TicketPreview({ open, onOpenChange, ticket, scenarioId, runId }: { open: boolean; onOpenChange: (v: boolean) => void; ticket?: Ticket; scenarioId: string; runId?: string }) {
  const { demo } = useDemoMode()
  const checkpoints = useCheckpoints(open ? runId : undefined)
  const gate = checkpoints.data?.find((c) => c.kind === 'tickets' && (!c.scenarioId || c.scenarioId === scenarioId))
  const d = ticket?.draft
  const created = !!ticket?.jiraKey

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <span className="flex items-center gap-2.5">
          <TicketIcon className="size-5 text-muted" aria-hidden /> Jira ticket · case {scenarioId}
        </span>
      }
      description={
        ticket?.comment
          ? 'Same failure as an open ticket, so the Reporter added a comment instead of a duplicate.'
          : created
            ? demo
              ? 'Sample ticket written by the Reporter agent. Demo mode never files anything in Jira.'
              : 'The Reporter agent filed this ticket.'
            : gate?.status === 'waiting'
              ? 'Jira auto-creation is off for this project. The draft waits for your approval.'
              : 'Draft written by the Reporter agent. Review before filing.'
      }
      className="w-[min(94vw,50rem)]"
      footer={
        created ? (
          <>
            <span className="mr-auto flex items-center gap-2" data-testid="jira-key">
              <span className="rounded-md border border-v-pass/40 bg-v-pass/10 px-2.5 py-1 font-mono text-[1rem] font-semibold text-v-pass">{ticket.jiraKey}</span>
              {demo && <span className="text-[0.82rem] text-muted">sample ticket · not a real Jira issue</span>}
            </span>
            {demo && (
              <DisabledHint reason="Sample ticket: there is no real Jira issue to open.">
                <Button disabled>
                  Open in Jira <ExternalLink className="size-4" />
                </Button>
              </DisabledHint>
            )}
            {!demo && ticket.url && (
              <a
                href={ticket.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-raised px-4 hover:bg-hover"
              >
                Open in Jira <ExternalLink className="size-4" />
              </a>
            )}
          </>
        ) : gate?.status === 'waiting' && runId ? (
          <CheckpointActions runId={runId} checkpoint={gate} size="md" />
        ) : (
          <DisabledHint
            reason={
              gate?.status === 'approved' && demo
                ? 'Approved. Demo mode never sends anything to Jira, so the draft stays here.'
                : gate?.status === 'rejected'
                  ? 'You rejected this draft.'
                  : demo
                    ? 'Demo mode never sends anything to Jira.'
                    : 'The backend API has no endpoint for filing a ticket yet.'
            }
          >
            <Button variant="primary" disabled>
              <TicketIcon /> Create in Jira
            </Button>
          </DisabledHint>
        )
      }
    >
      {!d ? (
        <EmptyState title="No draft yet" icon={<TicketIcon />}>
          The Reporter agent hasn't drafted a ticket for this case.
        </EmptyState>
      ) : (
        <div className="space-y-5" data-testid="ticket-preview">
          {ticket?.comment && (
            <div className="rounded-[12px] border border-v-env/40 bg-v-env/5 p-4" data-testid="ticket-comment">
              <p className="mb-1.5 flex items-center gap-2 font-medium">
                <MessageSquareText className="size-4.5 text-v-env" aria-hidden /> Comment added to {ticket.jiraKey ?? 'the open ticket'} · no duplicate created
                <span className="ml-auto text-[0.8rem] font-normal text-dim">{formatDateTime(ticket.comment.ts)}</span>
              </p>
              <p className="text-[0.95rem] whitespace-pre-wrap text-muted">{maskSensitive(ticket.comment.body)}</p>
            </div>
          )}
          <div className="flex items-start gap-3">
            <h3 className="flex-1 text-[1.25rem] leading-snug font-semibold">{maskSensitive(d.title)}</h3>
            <span className={cn('rounded-full border px-2.5 py-1 text-[0.8rem] font-medium capitalize', severityCls[d.severity])}>{d.severity}</span>
          </div>
          <div>
            <Label className="mb-1.5">Steps to reproduce</Label>
            <ol className="list-decimal space-y-1 pl-5 marker:text-dim">
              {d.steps.map((s, i) => (
                <li key={i}>{maskSensitive(s)}</li>
              ))}
            </ol>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-line bg-raised p-3.5">
              <Label className="mb-1">Expected</Label>
              <p>{maskSensitive(d.expected)}</p>
            </div>
            <div className="rounded-lg border border-v-backend/30 bg-v-backend/5 p-3.5">
              <Label className="mb-1">Actual</Label>
              <p>{maskSensitive(d.actual)}</p>
            </div>
          </div>
          <div>
            <Label className="mb-1">Root cause</Label>
            <p className="font-mono text-[0.9rem] text-muted">{maskSensitive(d.rootCause)}</p>
          </div>
          {d.attachments.length > 0 && (
            <div>
              <Label className="mb-1.5">Attachments</Label>
              <ul className="flex flex-wrap gap-2">
                {d.attachments.map((a) => (
                  <li key={a} className="flex items-center gap-1.5 rounded-md border border-line bg-raised px-2.5 py-1 font-mono text-[0.82rem]">
                    <Paperclip className="size-3.5 text-dim" aria-hidden /> {a}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}
