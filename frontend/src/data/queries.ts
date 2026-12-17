import { useQuery } from '@tanstack/react-query'
import { useDemoMode } from '@/app/demo-mode'

/** TanStack Query hooks. Keys start with the data mode so live and demo caches never mix. */

export function useProjects() {
  const { source } = useDemoMode()
  return useQuery({ queryKey: [source.mode, 'projects'], queryFn: () => source.listProjects() })
}

export function useProject(id?: string) {
  const { source } = useDemoMode()
  return useQuery({ queryKey: [source.mode, 'projects', id], queryFn: () => source.getProject(id!), enabled: !!id })
}

export function useRuns() {
  const { source } = useDemoMode()
  return useQuery({
    queryKey: [source.mode, 'runs'],
    queryFn: () => source.listRuns(),
    refetchInterval: (q) => (source.mode === 'live' && q.state.data?.some((r) => r.status === 'running') ? 5000 : false),
  })
}

function useRunQuery<T>(name: string, runId: string | undefined, fn: (runId: string) => Promise<T>) {
  const { source } = useDemoMode()
  return useQuery({
    queryKey: [source.mode, name, runId],
    queryFn: () => fn(runId!),
    enabled: !!runId,
  })
}

export function useAppMap(runId?: string) {
  const { source } = useDemoMode()
  return useRunQuery('app-map', runId, source.getAppMap)
}
export function useScenarios(runId?: string) {
  const { source } = useDemoMode()
  return useRunQuery('scenarios', runId, source.getScenarios)
}
export function useResults(runId?: string) {
  const { source } = useDemoMode()
  return useRunQuery('results', runId, source.getResults)
}
export function useAnalysis(runId?: string) {
  const { source } = useDemoMode()
  return useRunQuery('analysis', runId, source.getAnalysis)
}
export function useTickets(runId?: string) {
  const { source } = useDemoMode()
  return useRunQuery('tickets', runId, source.getTickets)
}
export function useTestFiles(runId?: string) {
  const { source } = useDemoMode()
  return useRunQuery('files', runId, source.getTestFiles)
}
export function useHealProposals(runId?: string) {
  const { source } = useDemoMode()
  return useRunQuery('heal', runId, source.getHealProposals)
}
export function useCheckpoints(runId?: string) {
  const { source } = useDemoMode()
  return useRunQuery('checkpoints', runId, source.getCheckpoints)
}
