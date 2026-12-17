import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff, KeyRound } from 'lucide-react'
import { cn } from '@/lib/cn'

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: string
  htmlFor: string
  hint?: ReactNode
  error?: string
  optional?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="flex items-baseline gap-2 text-[0.88rem] font-medium">
        {label}
        {optional && <span className="text-[0.78rem] font-normal text-dim">optional</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-err`} className="text-[0.82rem] text-v-backend" role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${htmlFor}-hint`} className="text-[0.8rem] text-dim">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

export const inputCls = (invalid?: boolean, mono = true) =>
  cn(
    'h-11 w-full rounded-[10px] border bg-surface px-3.5 text-[0.92rem] outline-none placeholder:font-sans placeholder:text-dim focus:border-signal focus:ring-2 focus:ring-signal/15 focus-visible:outline-none',
    mono && 'font-mono',
    invalid ? 'border-v-backend/60' : 'border-line-strong',
  )

/**
 * Write-only secret (password, token, API key). The value lives only in the parent's
 * state, is never echoed back by the backend, and is never stored in the browser.
 * When a value is already set on the backend, shows "Set" with a Replace button.
 */
export function SecretInput({
  id,
  value,
  onChange,
  isSet,
  invalid,
  placeholder,
  testId,
  label = 'password',
  ...rest
}: {
  id: string
  value: string
  onChange: (v: string) => void
  isSet?: boolean
  invalid?: boolean
  placeholder?: string
  testId?: string
  label?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'id'>) {
  const [show, setShow] = useState(false)
  const [replacing, setReplacing] = useState(false)
  if (isSet && !replacing && !value)
    return (
      <div className="flex h-11 items-center gap-2 rounded-[10px] border border-line-strong bg-raised px-3.5" data-testid={testId ? `${testId}-set` : undefined}>
        <KeyRound className="size-4 text-v-pass" aria-hidden />
        <span className="text-[0.9rem]">Set</span>
        <span className="font-mono text-dim">••••••••</span>
        <button type="button" className="ml-auto rounded-md px-2 py-1 text-[0.85rem] font-medium hover:bg-hover" onClick={() => setReplacing(true)} aria-label={`Replace ${label}`}>
          Replace
        </button>
      </div>
    )
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        className={cn(inputCls(invalid), 'pr-11')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="new-password"
        spellCheck={false}
        aria-invalid={invalid}
        placeholder={placeholder}
        data-testid={testId}
        autoFocus={replacing}
        {...rest}
      />
      <button
        type="button"
        className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1.5 text-dim hover:text-fg"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? `Hide ${label}` : `Show ${label}`}
        aria-pressed={show}
      >
        {show ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
      </button>
    </div>
  )
}

/** Labelled checkbox row with a description. */
export function CheckRow({
  checked,
  onChange,
  title,
  description,
  testId,
  invalid,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  title: ReactNode
  description?: ReactNode
  testId?: string
  invalid?: boolean
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-[12px] border bg-surface px-4 py-3 transition-colors hover:bg-raised/60',
        checked ? 'border-fg/30' : invalid ? 'border-v-backend/60' : 'border-line-strong',
      )}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 shrink-0" data-testid={testId} />
      <span className="min-w-0">
        <span className="block text-[0.92rem] font-medium">{title}</span>
        {description && <span className="mt-0.5 block text-[0.82rem] text-muted">{description}</span>}
      </span>
    </label>
  )
}

/** Segmented single choice (radio group). */
export function Segmented<T extends string>({
  name,
  value,
  onChange,
  options,
  label,
}: {
  name: string
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; description?: string }[]
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            'flex cursor-pointer flex-col gap-0.5 rounded-[12px] border px-4 py-3 transition-colors',
            value === o.value ? 'border-fg bg-fg/[0.03] ring-1 ring-fg' : 'border-line-strong bg-surface hover:bg-raised/60',
          )}
        >
          <span className="flex items-center gap-2 text-[0.92rem] font-medium">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="size-4" />
            {o.label}
          </span>
          {o.description && <span className="pl-6 text-[0.8rem] text-muted">{o.description}</span>}
        </label>
      ))}
    </div>
  )
}
