import { useState } from 'react'
import { Check, CircleCheck, CircleX, Pencil, Save, X } from 'lucide-react'
import type { Scenario } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { useAction } from '@/data/useAction'
import { Button } from '@/components/Button'
import { ConfirmDialog, DisabledHint } from '@/components/Overlay'
import { Label } from '@/components/Panel'
import { cn } from '@/lib/cn'

export const typeCls = {
  positive: 'text-v-pass border-v-pass/40 bg-v-pass/10',
  negative: 'text-v-frontend border-v-frontend/40 bg-v-frontend/10',
  edge: 'text-v-data border-v-data/40 bg-v-data/10',
} as const

const area = 'w-full rounded-[10px] border border-line-strong bg-surface px-3 py-2 text-[0.92rem] outline-none focus:border-signal focus-visible:outline-none'

export function ScenarioCard({ s, runId, locked }: { s: Scenario; runId?: string; locked?: string }) {
  const { demo, source } = useDemoMode()
  const { run, pending } = useAction()
  const [editing, setEditing] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [comment, setComment] = useState('')
  const [draft, setDraft] = useState({ title: s.title, steps: s.steps.join('\n'), expected: s.expected })

  const approve = () =>
    run({ action: () => source.approveScenario(s.id, true, undefined, runId), success: `${s.id} approved`, invalidate: ['scenarios'] })
  const reject = async () => {
    setRejecting(false)
    await run({ action: () => source.approveScenario(s.id, false, comment.trim() || undefined, runId), success: `${s.id} rejected`, invalidate: ['scenarios'] })
    setComment('')
  }
  const save = async () => {
    const next = { ...s, title: draft.title.trim(), steps: draft.steps.split('\n').map((l) => l.trim()).filter(Boolean), expected: draft.expected.trim() }
    const ok = await run({ action: () => source.updateScenario(next, runId).then(() => true), success: `${s.id} updated`, invalidate: ['scenarios'] })
    if (ok) setEditing(false)
  }

  const status = s.approved === true ? 'approved' : s.approved === false ? 'rejected' : 'pending'

  return (
    <article
      id={s.id}
      className={cn(
        'panel flex scroll-mt-28 flex-col gap-3.5 p-5 target:border-signal',
        status === 'approved' && 'border-v-pass/30',
        status === 'rejected' && 'border-v-backend/40',
      )}
      data-testid={`scenario-${s.id}`}
      data-status={status}
    >
      <header className="flex items-start gap-3">
        <span className="mt-0.5 font-mono text-[0.95rem] font-semibold text-muted">{s.id}</span>
        {editing ? (
          <input className={cn(area, 'font-semibold')} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label="Title" />
        ) : (
          <h3 className="flex-1 text-[1.08rem] leading-snug font-semibold">{s.title}</h3>
        )}
        <span className={cn('shrink-0 rounded-full border px-2.5 py-0.5 text-[0.78rem] font-medium capitalize', typeCls[s.type])}>{s.type}</span>
      </header>

      <div>
        <Label className="mb-1">Steps</Label>
        {editing ? (
          <textarea className={cn(area, 'min-h-28 font-mono text-[0.85rem]')} value={draft.steps} onChange={(e) => setDraft({ ...draft, steps: e.target.value })} aria-label="Steps, one per line" />
        ) : (
          <ol className="list-decimal space-y-0.5 pl-5 text-[0.92rem] text-muted marker:text-dim">
            {s.steps.map((st, i) => (
              <li key={i}>{st}</li>
            ))}
          </ol>
        )}
      </div>
      <div>
        <Label className="mb-1">Expected</Label>
        {editing ? (
          <textarea className={cn(area, 'min-h-16')} value={draft.expected} onChange={(e) => setDraft({ ...draft, expected: e.target.value })} aria-label="Expected result" />
        ) : (
          <p className="text-[0.92rem]">{s.expected}</p>
        )}
      </div>

      <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
        <span className="mr-auto font-mono text-[0.8rem] text-dim">
          covers <span className="text-muted">{s.requirementId}</span>
          {s.requirementTitle && <span className="font-sans"> · {s.requirementTitle}</span>}
        </span>
        {editing ? (
          <>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              <X /> Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={save} loading={pending}>
              <Save /> Save
            </Button>
          </>
        ) : (
          <>
            {status !== 'pending' && (
              <span className={cn('flex items-center gap-1.5 text-[0.85rem] font-medium', status === 'approved' ? 'text-v-pass' : 'text-v-backend')} data-testid="approval">
                {status === 'approved' ? <CircleCheck className="size-4" /> : <CircleX className="size-4" />}
                {status === 'approved' ? 'Approved' : 'Rejected'}
              </span>
            )}
            {locked ? (
              <DisabledHint reason={locked}>
                <Button size="sm" variant="ghost" disabled data-testid={`locked-${s.id}`}>
                  <Pencil /> Locked
                </Button>
              </DisabledHint>
            ) : demo ? (
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Edit ${s.id}`}>
                <Pencil />
              </Button>
            ) : (
              <DisabledHint reason="The backend API has no endpoint for editing scenarios yet.">
                <Button size="sm" variant="ghost" disabled aria-label={`Edit ${s.id}`}>
                  <Pencil />
                </Button>
              </DisabledHint>
            )}
            {!locked && status !== 'rejected' && (
              <Button size="sm" variant="ghost" onClick={() => setRejecting(true)} disabled={pending}>
                <X /> Reject
              </Button>
            )}
            {!locked && status !== 'approved' && (
              <Button size="sm" onClick={approve} disabled={pending} className="border-v-pass/40 text-v-pass hover:bg-v-pass/10">
                <Check /> Approve
              </Button>
            )}
          </>
        )}
      </footer>
      {s.comment && status === 'rejected' && <p className="rounded-lg bg-v-backend/10 px-3 py-2 text-[0.85rem] text-muted">“{s.comment}”</p>}

      <ConfirmDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title={`Reject ${s.id}?`}
        description="The Generator won't write a test for a rejected scenario. Tell the agent why."
        confirmLabel="Reject scenario"
        onConfirm={reject}
        danger
      >
        <label className="block space-y-1.5">
          <span className="text-[0.88rem] font-medium">Comment (optional)</span>
          <textarea className={cn(area, 'min-h-24')} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="e.g. Duplicate of S2" />
        </label>
      </ConfirmDialog>
    </article>
  )
}
