import type { ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { SkeletonPanel } from '@/components/States'
import LoginPage from '@/pages/LoginPage'
import { isApiConfigured, onUnauthorized } from '@/services/api'
import { getSession } from '@/services/auth.service'
import { useDemoMode } from './demo-mode'

const KEY = ['live', 'session']

/** Sign-in is needed only for a real backend: Demo mode and "no backend" skip it. */
export function useSession() {
  const { demo } = useDemoMode()
  const needed = !demo && isApiConfigured
  return { needed, query: useQuery({ queryKey: KEY, queryFn: getSession, enabled: needed, staleTime: 60_000 }) }
}

/** Shows the login page until there is a session. The URL is kept, so signing in opens the page that was asked for. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { needed, query } = useSession()
  const qc = useQueryClient()
  useEffect(() => onUnauthorized(() => qc.setQueryData(KEY, null)), [qc])
  if (!needed || query.data) return <>{children}</>
  if (query.isPending)
    return (
      <div className="p-8">
        <SkeletonPanel rows={6} />
      </div>
    )
  return <LoginPage unreachable={query.isError ? query.error : undefined} onSignedIn={(user) => qc.setQueryData(KEY, user)} />
}
