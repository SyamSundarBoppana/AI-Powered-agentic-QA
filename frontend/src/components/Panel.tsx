import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Panel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <section className={cn('panel', className)} {...props} />
}

export function PanelHeader({
  title,
  eyebrow,
  actions,
  className,
}: {
  title: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('flex items-center gap-3 border-b border-line px-5 py-3.5', className)}>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase">{eyebrow}</p>}
        <h2 className="truncate text-[1.05rem] font-semibold">{title}</h2>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

/** Small uppercase mono label, used for field names in case files */
export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('block font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase', className)}>{children}</span>
}
