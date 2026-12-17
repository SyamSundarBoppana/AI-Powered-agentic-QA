import type { ReactNode } from 'react'
import { Dialog as D, Tabs as T, Tooltip as Tip, Switch as S } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from './Button'

/* ------------------------------------------------------------------ Dialog */

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  className?: string
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-fg/25 backdrop-blur-[2px]" />
        <D.Content
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[88vh] w-[min(92vw,44rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-line-strong bg-surface shadow-[var(--shadow-pop)] focus:outline-none',
            className,
          )}
        >
          <div className="flex items-start gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0 flex-1">
              <D.Title className="font-display text-[1.3rem] font-semibold">{title}</D.Title>
              {description ? (
                <D.Description className="mt-1 text-muted">{description}</D.Description>
              ) : (
                <D.Description className="sr-only">Dialog</D.Description>
              )}
            </div>
            <D.Close asChild>
              <Button variant="ghost" size="sm" aria-label="Close" className="px-2">
                <X />
              </Button>
            </D.Close>
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

/* ------------------------------------------------------------------ Tabs */

export const Tabs = T.Root
export const TabsContent = T.Content

export function TabsList({ children, className }: { children: ReactNode; className?: string }) {
  return <T.List className={cn('flex gap-1 border-b border-line px-2', className)}>{children}</T.List>
}

export function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  return (
    <T.Trigger
      value={value}
      className="relative -mb-px flex items-center gap-2 border-b-2 border-transparent px-3.5 py-2.5 text-[0.92rem] text-muted transition-colors hover:text-fg data-[state=active]:border-signal data-[state=active]:text-fg [&_svg]:size-4"
    >
      {children}
    </T.Trigger>
  )
}

/* ------------------------------------------------------------------ Tooltip & DisabledHint */

export const TooltipProvider = Tip.Provider

export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <Tip.Root>
      <Tip.Trigger asChild>{children}</Tip.Trigger>
      <Tip.Portal>
        <Tip.Content
          sideOffset={6}
          className="z-[60] max-w-xs rounded-lg border border-line-strong bg-fg px-3 py-2 text-[0.82rem] text-white shadow-[var(--shadow-pop)]"
        >
          {content}
        </Tip.Content>
      </Tip.Portal>
    </Tip.Root>
  )
}

/** Wraps a disabled control and explains why it is unavailable (keyboard reachable). */
export function DisabledHint({ reason, children }: { reason: string; children: ReactNode }) {
  return (
    <Tooltip content={reason}>
      <span tabIndex={0} className="inline-flex rounded-[10px]" aria-label={reason} data-testid="disabled-hint">
        {children}
      </span>
    </Tooltip>
  )
}

/* ------------------------------------------------------------------ Switch */

export function Switch({
  checked,
  onCheckedChange,
  label,
  id,
}: {
  checked: boolean
  onCheckedChange: (v: boolean) => void
  label: string
  id: string
}) {
  return (
    <span className="inline-flex items-center gap-2">
      <S.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="relative h-6 w-11 shrink-0 rounded-full border border-line-strong bg-raised transition-colors data-[state=checked]:border-fg data-[state=checked]:bg-fg"
      >
        <S.Thumb className="block size-4.5 translate-x-0.5 rounded-full bg-white shadow-sm ring-1 ring-line-strong transition-transform data-[state=checked]:translate-x-[1.3rem] data-[state=checked]:ring-0" />
      </S.Root>
      <label htmlFor={id} className="cursor-pointer text-[0.85rem] text-muted select-none">
        {label}
      </label>
    </span>
  )
}

/* ------------------------------------------------------------------ Confirm */

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  danger,
  children,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  title: string
  description?: ReactNode
  confirmLabel: string
  onConfirm: () => void
  danger?: boolean
  children?: ReactNode
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      className="w-[min(92vw,32rem)]"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  )
}
