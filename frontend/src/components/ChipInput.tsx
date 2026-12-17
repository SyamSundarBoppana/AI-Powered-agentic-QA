import { useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'

/** Text input that turns entries into removable chips (Enter or comma to add). */
export function ChipInput({
  id,
  values,
  onChange,
  placeholder,
  validate,
  tone = 'neutral',
  invalid,
  describedBy,
}: {
  id: string
  values: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  validate?: (v: string) => string | null
  tone?: 'neutral' | 'danger'
  invalid?: boolean
  describedBy?: string
}) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const add = () => {
    const v = draft.trim().replace(/,$/, '')
    if (!v) return
    const err = validate?.(v) ?? null
    if (err) return setError(err)
    if (!values.includes(v)) onChange([...values, v])
    setDraft('')
    setError(null)
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      add()
    } else if (e.key === 'Backspace' && !draft && values.length) {
      onChange(values.slice(0, -1))
    }
  }

  return (
    <div>
      <div
        className={cn(
          'flex min-h-11 flex-wrap items-center gap-1.5 rounded-[10px] border bg-surface px-2 py-1.5 focus-within:border-signal',
          invalid || error ? 'border-v-backend/60' : 'border-line-strong',
        )}
      >
        {values.map((v) => (
          <span
            key={v}
            className={cn(
              'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[0.8rem]',
              tone === 'danger' ? 'border-v-backend/30 bg-v-backend/10 text-v-backend' : 'border-line-strong bg-raised text-fg',
            )}
          >
            {v}
            <button type="button" className="rounded text-dim hover:text-fg" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={add}
          placeholder={values.length ? '' : placeholder}
          aria-describedby={describedBy}
          className="min-w-32 flex-1 bg-transparent px-1.5 py-1 font-mono text-[0.88rem] outline-none placeholder:font-sans placeholder:text-dim focus-visible:outline-none"
        />
      </div>
      {error && (
        <p className="mt-1 text-[0.82rem] text-v-backend" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
