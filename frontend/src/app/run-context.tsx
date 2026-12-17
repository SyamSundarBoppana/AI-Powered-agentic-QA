import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import type { Project, Run, RunEvent } from '@/types'
import type { ApiError } from '@/services/api'
import { useProjects, useRuns } from '@/data/queries'
import { REGRESSION_SKIPS, derivePipeline, invalidatesOn, isRegression, type AgentStatus } from '@/data/pipeline'
import { useDemoMode } from './demo-mode'

interface RunCtx {
  /** Project in view: from /projects/:projectId, or the run's project */
  projectId?: string
  project?: Project
  /** Run in view: the :runId in the URL, else the project's latest run */
  runId?: string
  run?: Run
  /** Runs of the current project, newest first (all runs when no project is known) */
  projectRuns: Run[]
  runsLoading: boolean
  events: RunEvent[]
  pipeline: AgentStatus[]
  streamError?: ApiError
  /** Re-subscribe to the event stream from scratch (after starting a run) */
  resetStream: () => void
}

const Ctx = createContext<RunCtx>({ runsLoading: true, projectRuns: [], events: [], pipeline: [], resetStream: () => {} })

export function RunProvider({ children }: { children: ReactNode }) {
  const { runId: routeRunId, projectId: routeProjectId } = useParams()
  const runs = useRuns()
  const projects = useProjects()
  const { source } = useDemoMode()
  const qc = useQueryClient()

  const routeRun = runs.data?.find((r) => r.id === routeRunId)
  const projectId = routeProjectId ?? routeRun?.projectId
  const project = projects.data?.find((p) => p.id === projectId)
  const projectRuns = useMemo(
    () => (runs.data ?? []).filter((r) => !projectId || r.projectId === projectId || (!r.projectId && !routeProjectId)),
    [runs.data, projectId, routeProjectId],
  )
  // Summary-only sample projects have no run detail to open.
  const runId = routeRunId ?? (projectId && !project?.summaryOnly ? projectRuns[0]?.id : undefined)
  const run = runs.data?.find((r) => r.id === runId)

  const [epoch, setEpoch] = useState(0)
  const resetStream = useCallback(() => setEpoch((e) => e + 1), [])
  // Events and errors belong to one subscription; a new key means a fresh stream.
  const streamKey = `${source.mode}:${runId ?? ''}:${epoch}`
  const [stream, setStream] = useState<{ key: string; events: RunEvent[]; error?: ApiError }>({ key: '', events: [] })

  useEffect(() => {
    if (!runId) return
    const live = source.mode === 'live'
    const add = (patch: (s: { events: RunEvent[]; error?: ApiError }) => { events: RunEvent[]; error?: ApiError }) =>
      setStream((s) => ({ key: streamKey, ...patch(s.key === streamKey ? s : { events: [] }) }))
    return source.subscribeRunEvents(
      runId,
      (e) => {
        add((s) => ({ ...s, events: [...s.events, e] }))
        if (live && (e.status === 'progress' || e.status === 'done' || e.status === 'waiting')) {
          for (const key of invalidatesOn[e.agent]) void qc.invalidateQueries({ queryKey: ['live', key] })
        }
      },
      (error) => add((s) => ({ ...s, error })),
    )
  }, [runId, source, qc, streamKey])

  const events = useMemo(() => (stream.key === streamKey ? stream.events : []), [stream, streamKey])
  const streamError = stream.key === streamKey ? stream.error : undefined
  const regression = isRegression(run)
  const pipeline = useMemo(() => derivePipeline(events, regression ? REGRESSION_SKIPS : []), [events, regression])

  const value = useMemo(
    () => ({ projectId, project, runId, run, projectRuns, runsLoading: runs.isPending, events, pipeline, streamError, resetStream }),
    [projectId, project, runId, run, projectRuns, runs.isPending, events, pipeline, streamError, resetStream],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useRun = () => useContext(Ctx)
