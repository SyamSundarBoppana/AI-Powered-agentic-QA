import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-fg text-white hover:bg-fg/85 font-semibold shadow-[var(--shadow-card)]',
  secondary: 'bg-surface text-fg border border-line-strong hover:bg-raised shadow-[var(--shadow-card)]',
  ghost: 'text-muted hover:text-fg hover:bg-raised',
  danger: 'bg-v-backend text-white hover:bg-v-backend/90 font-semibold',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[0.85rem] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-[0.95rem] gap-2 rounded-[10px]',
  lg: 'h-12 px-6 text-base gap-2.5 rounded-xl',
}

const base =
  'inline-flex shrink-0 items-center justify-center whitespace-nowrap transition-colors select-none disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:size-[1.1em] [&_svg]:shrink-0'

/** Classes for a link styled as a button (avoids nesting <button> in <a>). */
export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className)
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, className, children, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={buttonClass(variant, size, className)}
      {...props}
    >
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  )
})
