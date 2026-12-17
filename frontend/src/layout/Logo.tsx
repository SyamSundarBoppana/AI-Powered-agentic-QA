/** Flight-recorder mark: an amber trace across a dark disc. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect x="1" y="1" width="30" height="30" rx="9" fill="#101828" />
        <path d="M5 17h5l2.5-6 4 11 3-8 2 3H27" fill="none" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-[1.05rem] font-bold tracking-tight">Agentic QA</span>
          <span className="mt-0.5 block font-mono text-[0.62rem] tracking-[0.2em] text-dim uppercase">Flight recorder</span>
        </span>
      )}
    </span>
  )
}
