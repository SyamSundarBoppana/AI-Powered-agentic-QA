import type { ComponentType } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { CircleCheck, CircleHelp, CloudOff, Database, FileCode2, MonitorX, ServerCrash, type LucideProps } from 'lucide-react'
import type { VerdictCategory } from '@/types'
import { cn } from '@/lib/cn'

export type VerdictKey = VerdictCategory | 'passed' | 'needs_review'

export const NEEDS_REVIEW_BELOW = 0.6

export const verdictMeta: Record<VerdictKey, { label: string; color: string; icon: ComponentType<LucideProps> }> = {
  backend_defect: { label: 'Backend defect', color: 'var(--color-v-backend)', icon: ServerCrash },
  frontend_defect: { label: 'Frontend defect', color: 'var(--color-v-frontend)', icon: MonitorX },
  script_issue: { label: 'Script issue', color: 'var(--color-v-script)', icon: FileCode2 },
  environment: { label: 'Environment', color: 'var(--color-v-env)', icon: CloudOff },
  test_data: { label: 'Test data', color: 'var(--color-v-data)', icon: Database },
  passed: { label: 'Passed', color: 'var(--color-v-pass)', icon: CircleCheck },
  needs_review: { label: 'Needs review', color: 'var(--color-signal)', icon: CircleHelp },
}

/** What happens next for each verdict (the hackathon's failure-classification table). */
export const verdictAction: Record<VerdictCategory, { action: string; ticket: boolean }> = {
  backend_defect: { action: 'Raise a Jira bug for the backend team', ticket: true },
  frontend_defect: { action: 'Raise a Jira bug for the frontend team', ticket: true },
  script_issue: { action: 'Self-heal the script. No bug raised.', ticket: false },
  environment: { action: 'Retry and flag the environment. No bug raised.', ticket: false },
  test_data: { action: 'Reset or regenerate the data and rerun. No bug raised.', ticket: false },
}

/** Tint a CSS colour (works with CSS variables). */
export const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`

/** Colour is never the only signal: every verdict has an icon and a label. */
export function VerdictBadge({ verdict, size = 'md', className }: { verdict: VerdictKey; size?: 'sm' | 'md'; className?: string }) {
  const m = verdictMeta[verdict]
  const Icon = m.icon
  const review = verdict === 'needs_review'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-[0.75rem]' : 'px-2.5 py-1 text-[0.82rem]',
        className,
      )}
      style={{
        color: m.color,
        borderColor: review ? m.color : tint(m.color, 35),
        backgroundColor: review ? 'transparent' : tint(m.color, 9),
        borderStyle: review ? 'dashed' : 'solid',
      }}
    >
      <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} aria-hidden />
      {m.label}
    </span>
  )
}

/** The big rubber stamp at the top of a case file. Drops in once. */
export function VerdictStamp({ category, needsReview }: { category: VerdictCategory; needsReview: boolean }) {
  const reduce = useReducedMotion()
  const m = verdictMeta[category]
  const Icon = m.icon
  return (
    <motion.div
      initial={reduce ? false : { scale: 1.9, opacity: 0, rotate: -14 }}
      animate={{ scale: 1, opacity: 1, rotate: -4 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.15 }}
      className="inline-flex flex-col items-start gap-1 rounded-xl border-[3px] px-5 py-3"
      style={{ color: m.color, borderColor: m.color, borderStyle: needsReview ? 'dashed' : 'solid', backgroundColor: tint(m.color, 5) }}
      data-testid="verdict-stamp"
      role="img"
      aria-label={`Verdict: ${m.label}${needsReview ? ', needs review' : ''}`}
    >
      <span className="flex items-center gap-3 font-display text-[2.4rem] leading-none font-bold tracking-[0.06em] uppercase">
        <Icon className="size-9" strokeWidth={2.4} aria-hidden />
        {m.label}
      </span>
      {needsReview && (
        <span className="font-mono text-[0.8rem] tracking-[0.2em] text-signal uppercase">Needs review · low confidence</span>
      )}
    </motion.div>
  )
}

export function ConfidenceMeter({ value, className }: { value: number; className?: string }) {
  const reduce = useReducedMotion()
  const pct = Math.round(value * 100)
  const low = value < NEEDS_REVIEW_BELOW
  return (
    <div className={cn('min-w-56', className)}>
      <div className="mb-1.5 flex items-baseline justify-between gap-4">
        <span className="font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase">Confidence</span>
        <span className={cn('tnum font-display text-[2.6rem] leading-none font-semibold', low ? 'text-signal' : 'text-fg')}>
          {pct}
          <span className="text-[1.2rem] text-muted">%</span>
        </span>
      </div>
      <div
        className={cn('relative h-2.5 overflow-hidden rounded-full bg-raised', low && 'outline-1 outline-signal outline-dashed')}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Confidence"
      >
        <motion.div
          className={cn('h-full rounded-full', low ? 'bg-signal' : 'bg-fg')}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1], delay: 0.35 }}
        />
        {/* 60% review threshold marker */}
        <span className="absolute inset-y-0 left-[60%] w-0.5 bg-surface" aria-hidden />
      </div>
      <p className="mt-1 text-[0.75rem] text-dim">Below 60% needs human review</p>
    </div>
  )
}
