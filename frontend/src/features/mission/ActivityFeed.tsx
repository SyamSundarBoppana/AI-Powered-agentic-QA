import { useEffect, useRef } from 'react'
import type { RunEvent } from '@/types'
import { maskSensitive } from '@/utils/mask'
import { formatTime } from '@/utils/format'
import { cn } from '@/lib/cn'

const statusCls = {
  started: 'text-signal',
  progress: 'text-muted',
  waiting: 'text-signal font-semibold',
  done: 'text-v-pass',
  error: 'text-v-backend',
} as const

/** Terminal-style log of agent events. Auto-scrolls while new lines arrive. */
export function ActivityFeed({ events, live }: { events: RunEvent[]; live: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [events.length])

  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-raised">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <span className="size-2.5 rounded-full bg-v-backend/70" aria-hidden />
        <span className="size-2.5 rounded-full bg-signal-bright/80" aria-hidden />
        <span className="size-2.5 rounded-full bg-v-pass/70" aria-hidden />
        <span className="ml-2 font-mono text-[0.72rem] tracking-[0.14em] text-dim uppercase">Activity feed</span>
        {live && <span className="ml-auto font-mono text-[0.72rem] text-signal">● LIVE</span>}
      </div>
      <div
        ref={ref}
        className="scroll-thin h-80 overflow-y-auto px-4 py-3 font-mono text-[0.85rem] leading-relaxed"
        role="log"
        aria-live="polite"
        aria-label="Agent activity"
        data-testid="activity-feed"
      >
        {events.length === 0 && <p className="text-dim">$ waiting for the agents…</p>}
        {events.map((e, i) => (
          <p key={i} className="flex gap-3 whitespace-pre-wrap">
            <span className="tnum shrink-0 text-dim">{formatTime(e.ts)}</span>
            <span className={cn('w-20 shrink-0 uppercase', statusCls[e.status])}>{e.agent}</span>
            <span className={cn(e.status === 'error' ? 'text-v-backend' : e.status === 'done' ? 'text-fg' : 'text-muted')}>{maskSensitive(e.message)}</span>
          </p>
        ))}
        {live && <span className="animate-blink inline-block h-4 w-2 translate-y-0.5 bg-signal-bright" aria-hidden />}
      </div>
    </div>
  )
}
