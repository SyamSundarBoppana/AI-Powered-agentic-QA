import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import { useDemoMode } from '@/app/demo-mode'
import { ApiError, toApiError } from '@/services/api'

/**
 * Runs a backend action and reports the real outcome: success only when the
 * source resolves. In Demo mode the toast says the change stayed in this tab.
 */
export function useAction() {
  const toast = useToast()
  const qc = useQueryClient()
  const { demo } = useDemoMode()
  const [pending, setPending] = useState(false)

  const run = useCallback(
    async <T,>(opts: { action: () => Promise<T>; success: string; onSuccess?: (v: T) => void; invalidate?: string[] }) => {
      setPending(true)
      try {
        const v = await opts.action()
        toast({
          kind: 'success',
          title: opts.success,
          body: demo ? 'Demo mode: kept in this browser tab only. Nothing was saved to a backend.' : undefined,
        })
        opts.onSuccess?.(v)
        for (const key of opts.invalidate ?? []) void qc.invalidateQueries({ queryKey: [demo ? 'demo' : 'live', key] })
        return v
      } catch (err) {
        const e = err instanceof ApiError ? err : err instanceof Error && demo ? new ApiError('unknown', err.message) : toApiError(err)
        toast({
          kind: 'error',
          title:
            e.kind === 'contract_pending'
              ? 'Not available yet'
              : e.kind === 'network'
                ? 'Backend unreachable'
                : e.kind === 'not_configured'
                  ? 'Backend not connected'
                  : 'Action failed',
          body: e.message,
        })
        return undefined
      } finally {
        setPending(false)
      }
    },
    [toast, qc, demo],
  )

  return { run, pending }
}
