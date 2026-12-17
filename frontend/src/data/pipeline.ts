import { AGENTS, type AgentName, type CheckpointKind, type Run, type RunEvent } from '@/types'

/** `waiting` = paused at a checkpoint for a person; `skipped` = not part of this run (regression re-uses saved scripts). */
export type AgentState = 'idle' | 'running' | 'waiting' | 'done' | 'error' | 'skipped'

export interface AgentStatus {
  agent: AgentName
  state: AgentState
  startedAt?: number
  endedAt?: number
  message?: string
  checkpoint?: CheckpointKind
}

export const agentMeta: Record<AgentName, { label: string; role: string }> = {
  reader: { label: 'Reader', role: 'Reads requirements' },
  explorer: { label: 'Explorer', role: 'Maps the app' },
  planner: { label: 'Planner', role: 'Writes scenarios' },
  generator: { label: 'Generator', role: 'Writes Playwright' },
  executor: { label: 'Executor', role: 'Runs UI + API' },
  analyst: { label: 'Analyst', role: 'Reaches verdicts' },
  reporter: { label: 'Reporter', role: 'Raises tickets' },
  healer: { label: 'Healer', role: 'Fixes scripts' },
}

/** A regression run re-runs the saved suite: no exploration, planning or generation, so no model calls for them. */
export const REGRESSION_SKIPS: AgentName[] = ['reader', 'explorer', 'planner', 'generator']

export const isRegression = (run?: Run) => !!run?.from

/** Folds the event stream into one status per agent. */
export function derivePipeline(events: RunEvent[], skipped: AgentName[] = []): AgentStatus[] {
  const map = new Map<AgentName, AgentStatus>(AGENTS.map((a) => [a, { agent: a, state: 'idle' }]))
  for (const a of skipped) map.set(a, { agent: a, state: 'skipped', message: 'Not needed: re-using the saved suite' })
  for (const e of events) {
    const s = map.get(e.agent)!
    const t = Date.parse(e.ts)
    if (e.message) s.message = e.message // "done" events carry no text: keep the last thing the agent said
    if (e.status === 'started') {
      s.state = 'running'
      s.startedAt = t
      s.endedAt = undefined
    } else if (e.status === 'progress') {
      s.state = 'running'
      s.startedAt ??= t
    } else if (e.status === 'waiting') {
      s.state = 'waiting'
      s.startedAt ??= t
      s.checkpoint = e.checkpoint
    } else if (e.status === 'done') {
      s.state = 'done'
      s.startedAt ??= t
      s.endedAt = t
      s.checkpoint = undefined
    } else {
      s.state = 'error'
      s.endedAt = t
    }
  }
  return AGENTS.map((a) => map.get(a)!)
}

/** Which cached queries an agent's events make stale (live mode). */
export const invalidatesOn: Record<AgentName, string[]> = {
  reader: ['runs'],
  explorer: ['app-map', 'runs'],
  planner: ['scenarios', 'runs', 'checkpoints'],
  generator: ['files', 'checkpoints'],
  executor: ['results', 'runs'],
  analyst: ['analysis', 'runs'],
  reporter: ['tickets', 'runs', 'checkpoints'],
  healer: ['heal', 'checkpoints'],
}
