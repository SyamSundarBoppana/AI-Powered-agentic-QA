import type { ReactNode } from 'react'
import { Bug, CircleCheck, CircleX, Coins, ListChecks, Monitor, Ticket } from 'lucide-react'
import type { Run } from '@/types'
import { Counter } from '@/components/Counter'
import { cn } from '@/lib/cn'

function Tile({ label, value, icon, tone, compact }: { label: string; value: number | undefined; icon: ReactNode; tone?: string; compact?: boolean }) {
  return (
    <div
      className={cn('flex min-w-0 flex-col gap-2', compact ? 'well px-3 py-3' : 'panel px-4 py-4 min-[1500px]:px-5')}
      data-testid={`counter-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      <span className="flex min-h-[2.2em] items-start gap-2 font-mono text-[0.68rem] leading-tight tracking-[0.12em] text-dim uppercase [&_svg]:size-4 [&_svg]:shrink-0">
        {icon}
        {label}
      </span>
      <Counter value={value} className={cn('tnum font-display leading-none font-semibold', compact ? 'text-[1.8rem]' : 'text-[2.2rem] min-[1500px]:text-[2.85rem]', tone)} />
    </div>
  )
}

export function HeadlineCounters({ run, compact }: { run?: Run; compact?: boolean }) {
  const s = run?.summary ?? {}
  return (
    <div className="grid grid-cols-7 gap-3" aria-label="Investigation counters">
      <Tile compact={compact} label="Screens found" value={s.screens} icon={<Monitor />} />
      <Tile compact={compact} label="Scenarios" value={s.scenarios} icon={<ListChecks />} />
      <Tile compact={compact} label="Tests passed" value={s.passed} icon={<CircleCheck className="text-v-pass" />} tone="text-v-pass" />
      <Tile compact={compact} label="Tests failed" value={s.failed} icon={<CircleX className="text-v-backend" />} tone={s.failed ? 'text-v-backend' : undefined} />
      <Tile compact={compact} label="Defects" value={s.defects} icon={<Bug />} />
      <Tile compact={compact} label="Tickets" value={s.tickets} icon={<Ticket />} />
      <Tile compact={compact} label="LLM tokens" value={s.tokens} icon={<Coins />} />
    </div>
  )
}
