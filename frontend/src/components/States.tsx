import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { CircleSlash, PlugZap, RefreshCw, ServerOff, TriangleAlert } from 'lucide-react'
import { ApiError, toApiError } from '@/services/api'
import { useDemoMode } from '@/app/demo-mode'
import { cn } from '@/lib/cn'
import { Button } from './Button'

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-raised', className)} aria-hidden />
}

/** A generic skeleton block for a panel while data loads. */
export function SkeletonPanel({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('panel space-y-3 p-5', className)} role="status" aria-label="Loading">
      <Skeleton className="h-5 w-40" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  )
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center" data-testid="empty-state">
      <div className="flex size-12 items-center justify-center rounded-full border border-line text-dim [&_svg]:size-6">
        {icon ?? <CircleSlash />}
      </div>
      <h3 className="text-[1.15rem] font-semibold">{title}</h3>
      {children && <div className="max-w-md text-muted">{children}</div>}
      {action}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { setDemo } = useDemoMode()
  const e: ApiError = error instanceof ApiError ? error : toApiError(error)
  const copy = {
    not_configured: { icon: <PlugZap />, title: 'Backend not connected', body: 'VITE_API_URL is empty. Set it, or turn on Demo mode to replay sample data.' },
    contract_pending: {
      icon: <ServerOff />,
      title: 'Not in the API yet',
      body: `The backend API has no endpoint for "${e.operation ?? 'this screen'}" yet. It will appear here once the backend adds it.`,
    },
    network: { icon: <ServerOff />, title: 'Backend unreachable', body: e.message },
    http: { icon: <TriangleAlert />, title: `Backend error${e.status ? ` (HTTP ${e.status})` : ''}`, body: e.message },
    unknown: { icon: <TriangleAlert />, title: 'Something went wrong', body: e.message },
  }[e.kind]
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center" role="alert" data-testid="error-state" data-kind={e.kind}>
      <div className="flex size-12 items-center justify-center rounded-full border border-v-backend/40 text-v-backend [&_svg]:size-6">
        {copy.icon}
      </div>
      <h3 className="text-[1.15rem] font-semibold">{copy.title}</h3>
      <p className="max-w-md text-muted">{copy.body}</p>
      <div className="flex gap-2">
        {onRetry && e.kind !== 'contract_pending' && e.kind !== 'not_configured' && (
          <Button size="sm" onClick={onRetry}>
            <RefreshCw /> Retry
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setDemo(true)}>
          Switch to Demo mode
        </Button>
      </div>
    </div>
  )
}

/**
 * Renders loading (skeleton), error, empty and success for a TanStack query.
 * `isEmpty` decides what counts as empty for this data.
 */
export function QueryState<T>({
  query,
  isEmpty,
  empty,
  loading,
  children,
}: {
  query: UseQueryResult<T>
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  loading?: ReactNode
  children: (data: T) => ReactNode
}) {
  if (query.isPending) return <>{loading ?? <SkeletonPanel />}</>
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (isEmpty?.(query.data)) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>
  return <>{children(query.data)}</>
}
