import type { ReactNode } from 'react'

/** Screen title block. Eyebrow uses the flight-recorder vocabulary, e.g. "Investigation · run-0142". */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="mb-1.5 font-mono text-[0.75rem] tracking-[0.16em] text-dim uppercase">{eyebrow}</p>}
        <h1 className="text-[2rem] leading-tight font-semibold">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
