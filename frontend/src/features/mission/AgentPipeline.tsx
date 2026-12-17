import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  BookOpen,
  Check,
  Compass,
  FlaskConical,
  Gavel,
  Hand,
  MinusCircle,
  ScrollText,
  TriangleAlert,
  WandSparkles,
  Workflow,
  CodeXml,
  type LucideProps,
} from 'lucide-react'
import type { AgentName } from '@/types'
import { agentMeta, type AgentStatus } from '@/data/pipeline'
import { casePath, runPath } from '@/app/paths'
import type { CheckpointKind } from '@/types'
import { useNow } from '@/hooks/useNow'
import { formatClock } from '@/utils/format'
import { cn } from '@/lib/cn'

const icons: Record<AgentName, ComponentType<LucideProps>> = {
  reader: BookOpen,
  explorer: Compass,
  planner: Workflow,
  generator: CodeXml,
  executor: FlaskConical,
  analyst: Gavel,
  reporter: ScrollText,
  healer: WandSparkles,
}

const stateLabel = { idle: 'Idle', running: 'Running', waiting: 'Waiting for you', done: 'Done', error: 'Error', skipped: 'Skipped' } as const

function checkpointHref(runId: string, k?: CheckpointKind): string {
  if (k === 'scenarios') return runPath(runId, 'scenarios')
  if (k === 'scripts') return runPath(runId, 'code')
  if (k === 'tickets') return casePath(runId, 'S1', 'ticket')
  if (k === 'fixes') return casePath(runId, 'S2', 'heal')
  return runPath(runId)
}

export function AgentPipeline({ agents, runId }: { agents: AgentStatus[]; runId?: string }) {
  const anyRunning = agents.some((a) => a.state === 'running' || a.state === 'waiting')
  const now = useNow(anyRunning, 1000)

  return (
    <ol className="grid grid-cols-4 gap-4" aria-label="Agent pipeline" data-testid="agent-pipeline">
      {agents.map((a, i) => {
        const Icon = icons[a.agent]
        const meta = agentMeta[a.agent]
        const elapsed = a.startedAt ? (a.endedAt ?? now) - a.startedAt : undefined
        const flowing = a.state === 'done' || a.state === 'skipped'
        return (
          <li key={a.agent} className="relative" data-testid={`agent-${a.agent}`} data-state={a.state}>
            {/* connector to the next agent */}
            {i < agents.length - 1 && (
              <span
                className={cn(
                  'absolute top-9 -right-4 z-0 h-0.5 w-4',
                  flowing ? 'bg-signal/70' : 'bg-line-strong',
                  i === 3 && "hidden",
                )}
                aria-hidden
              />
            )}
            <motion.div
              layout
              className={cn(
                'relative z-10 flex h-full flex-col gap-2.5 rounded-[14px] border bg-surface p-3.5 transition-colors',
                a.state === 'running' && 'animate-pulse-signal border-signal',
                a.state === 'waiting' && 'border-2 border-dashed border-signal bg-signal-soft/50',
                a.state === 'skipped' && 'border-dashed border-line-strong bg-raised/60',
                a.state === 'done' && 'border-v-pass/35',
                a.state === 'error' && 'border-v-backend/60',
                a.state === 'idle' && 'border-line',
              )}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-[10px] border',
                    a.state === 'running' || a.state === 'waiting' ? 'border-signal/60 bg-signal-soft text-signal' : 'border-line bg-raised',
                    a.state === 'done' && 'text-v-pass',
                    a.state === 'error' && 'text-v-backend',
                    (a.state === 'idle' || a.state === 'skipped') && 'text-dim',
                  )}
                >
                  {a.state === 'done' ? (
                    <Check className="size-5" strokeWidth={2.6} aria-hidden />
                  ) : a.state === 'error' ? (
                    <TriangleAlert className="size-5" aria-hidden />
                  ) : a.state === 'waiting' ? (
                    <Hand className="size-5" aria-hidden />
                  ) : a.state === 'skipped' ? (
                    <MinusCircle className="size-5" aria-hidden />
                  ) : (
                    <Icon className="size-5" aria-hidden />
                  )}
                </span>
                <div className="min-w-0">
                  <p className={cn('font-display text-[1.02rem] leading-tight font-semibold', (a.state === 'idle' || a.state === 'skipped') && 'text-muted')}>{meta.label}</p>
                  <p className="truncate text-[0.75rem] text-dim">{meta.role}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 font-mono text-[0.75rem]">
                <span
                  className={cn(
                    'tracking-[0.1em] uppercase',
                    a.state === 'running' || a.state === 'waiting' ? 'font-semibold text-signal' : a.state === 'done' ? 'text-v-pass' : a.state === 'error' ? 'text-v-backend' : 'text-dim',
                  )}
                >
                  {stateLabel[a.state]}
                </span>
                {a.state !== 'skipped' && <span className="tnum text-muted">{formatClock(elapsed)}</span>}
              </div>
              <p className="line-clamp-2 min-h-[2.6em] text-[0.88rem] leading-snug text-muted" title={a.message}>
                {a.message ?? 'Waiting…'}
              </p>
              {a.state === 'waiting' && runId && (
                <Link
                  to={checkpointHref(runId, a.checkpoint)}
                  className="-mt-1 inline-flex items-center gap-1 self-start rounded-md text-[0.85rem] font-semibold text-signal underline underline-offset-2"
                  data-testid={`agent-${a.agent}-review`}
                >
                  Review and approve →
                </Link>
              )}
            </motion.div>
          </li>
        )
      })}
    </ol>
  )
}
