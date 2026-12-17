/**
 * DEMO MODE replay engine. Holds sample projects and runs in memory, replays the
 * scripted event streams with realistic timing, pauses at checkpoints until a person
 * decides, and reveals sample data as the agents "find" it. Runs entirely in the
 * browser: no network calls, nothing persisted. A page reload starts over.
 *
 * Starts with the finished sample (Brightpath project, one completed run) so every
 * screen has data immediately. `reset('fresh')` starts the demo from "Add project".
 */
import type { AgentName, CheckpointKind, Project, RunEvent, Scenario } from '@/types'
import { brightpath, northwind } from './data'
import { explorationScript, regressionScript, type ScriptedEvent } from './script'

type Listener = () => void
type EventListener = (e: RunEvent) => void
export type Preset = 'finished' | 'fresh'

/** ?speed=N (1–20) speeds up the replay, e.g. for rehearsals and tests. Read once at page load. */
function readSpeed(): number {
  if (typeof window === 'undefined') return 1
  const v = Number(new URLSearchParams(window.location.search).get('speed'))
  return Number.isFinite(v) && v >= 1 && v <= 20 ? v : 1
}
const SPEED = readSpeed()

/** ?sample=fresh starts the demo with no Brightpath project, ready for "Add project". */
function readPreset(): Preset {
  if (typeof window === 'undefined') return 'finished'
  return new URLSearchParams(window.location.search).get('sample') === 'fresh' ? 'fresh' : 'finished'
}

export interface Decision {
  approved: boolean
  comment?: string
}

export interface DemoRun {
  id: string
  projectId: string
  kind: 'exploration' | 'regression'
  from?: string
  /** Exploration run whose map, scenarios and scripts this run uses */
  root: string
  auto: boolean
  /** Checkpoints this run stops at */
  pauses: Set<CheckpointKind>
  startedAtMs: number
  endedAtMs?: number
  script: ScriptedEvent[]
  emitted: RunEvent[]
  /** Script time (ms) of the last emitted event; -1 before the first */
  lastAt: number
  next: number
  running: boolean
  waiting?: CheckpointKind
  decisions: Map<CheckpointKind, Decision>
  /** Scenarios that got tests (approved when script generation started) */
  tested?: Set<string>
  /** Finished sample: report a realistic full-run duration */
  fixedDurationMs?: number
}

export const ALL_SCENARIOS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7']

class DemoEngine {
  projects: Project[] = []
  runs: DemoRun[] = []
  private seq = 142
  private timers = new Map<string, number[]>()
  private listeners = new Set<Listener>()
  private eventListeners = new Map<string, Set<EventListener>>()

  readonly approvals = new Map<string, Decision>()
  readonly edits = new Map<string, Scenario>()
  readonly commits = new Map<string, string>()

  constructor() {
    this.reset(readPreset(), false)
  }

  /* ------------------------------------------------------------ presets */

  reset(preset: Preset, notify = true) {
    for (const list of this.timers.values()) list.forEach((t) => window.clearTimeout(t))
    this.timers.clear()
    this.approvals.clear()
    this.edits.clear()
    this.commits.clear()
    this.seq = 142
    this.projects = preset === 'finished' ? [brightpath, northwind] : [northwind]
    this.runs = []
    if (preset === 'finished') this.runs.push(this.finishedRun())
    if (notify) this.notify()
  }

  /** run-0142 for the Brightpath sample, completed 14 minutes ago with its checkpoints approved. */
  private finishedRun(): DemoRun {
    const id = this.nextId()
    const pauses = new Set<CheckpointKind>(['scenarios', 'fixes'])
    const run = this.makeRun(id, brightpath.id, false, pauses)
    run.startedAtMs = Date.now() - 14 * 60_000
    run.fixedDurationMs = 281_000
    for (const s of ALL_SCENARIOS) this.approvals.set(`${id}:${s}`, { approved: true })
    run.tested = new Set(ALL_SCENARIOS)
    const span = 281_000 / run.script[run.script.length - 1].at
    for (const s of run.script) {
      run.emitted.push(this.toEvent(s, run.startedAtMs + s.at * span))
      if (s.status === 'waiting' && s.checkpoint) {
        run.decisions.set(s.checkpoint, { approved: true })
        run.emitted.push({ agent: s.agent, status: 'progress', message: approvedMessage(s.checkpoint, 7), ts: new Date(run.startedAtMs + s.at * span + 1_000).toISOString() })
      }
    }
    run.lastAt = run.script[run.script.length - 1].at
    run.next = run.script.length
    run.running = false
    run.endedAtMs = run.startedAtMs + 281_000
    return run
  }

  /* ------------------------------------------------------------ projects */

  project(id: string | undefined) {
    return this.projects.find((p) => p.id === id)
  }

  addProject(p: Project) {
    this.projects = [p, ...this.projects]
    this.notify()
  }

  updateProject(p: Project) {
    this.projects = this.projects.map((x) => (x.id === p.id ? p : x))
    this.notify()
  }

  /* ------------------------------------------------------------ runs */

  run(id: string | undefined) {
    return this.runs.find((r) => r.id === id)
  }

  private nextId() {
    return `run-${String(this.seq++).padStart(4, '0')}`
  }

  private makeRun(id: string, projectId: string, auto: boolean, pauses: Set<CheckpointKind>, from?: string): DemoRun {
    const base = from ? regressionScript : explorationScript
    const script = base.filter((s) => !s.only || pauses.has(s.only.checkpoint) === s.only.paused)
    const root = from ? (this.run(from)?.root ?? from) : id
    return {
      id,
      projectId,
      kind: from ? 'regression' : 'exploration',
      from,
      root,
      auto,
      pauses,
      startedAtMs: Date.now(),
      script,
      emitted: [],
      lastAt: -1,
      next: 0,
      running: true,
      decisions: new Map(),
    }
  }

  start(projectId: string, auto: boolean, from?: string): DemoRun {
    const project = this.project(projectId)
    const pauses = new Set<CheckpointKind>()
    if (!auto && !from && project) for (const k of Object.keys(project.checkpoints) as CheckpointKind[]) if (project.checkpoints[k]) pauses.add(k)
    const run = this.makeRun(this.nextId(), projectId, auto, pauses, from)
    if (!from && !pauses.has('scenarios')) run.tested = new Set(ALL_SCENARIOS)
    this.runs = [run, ...this.runs]
    this.schedule(run)
    this.notify()
    return run
  }

  /** Schedules the remaining events up to and including the next `waiting` one. */
  private schedule(run: DemoRun) {
    const base = Math.max(run.lastAt, 0)
    const list: number[] = []
    for (let i = run.next; i < run.script.length; i++) {
      const s = run.script[i]
      list.push(window.setTimeout(() => this.emit(run, i), (s.at - base) / SPEED))
      if (s.status === 'waiting') break
    }
    this.timers.set(run.id, list)
  }

  private emit(run: DemoRun, i: number) {
    const s = run.script[i]
    const e = this.toEvent(s, Date.now())
    run.emitted = [...run.emitted, e]
    run.lastAt = s.at
    run.next = i + 1
    if (s.status === 'waiting' && s.checkpoint) run.waiting = s.checkpoint
    if (i === run.script.length - 1) {
      run.running = false
      run.endedAtMs = Date.now()
    }
    this.eventListeners.get(run.id)?.forEach((l) => l(e))
    this.notify()
  }

  /** A person decided at a checkpoint. Approve continues; reject passes the comment to the agent. */
  decide(runId: string, kind: CheckpointKind, d: Decision) {
    const run = this.run(runId)
    if (!run || run.waiting !== kind) return
    run.decisions.set(kind, d)
    run.waiting = undefined
    const agent = agentFor[kind]
    if (kind === 'scenarios') {
      run.tested = new Set(ALL_SCENARIOS.filter((s) => this.approvals.get(`${run.id}:${s}`)?.approved === true))
    }
    if (d.approved || kind === 'scenarios') {
      this.push(run, agent, approvedMessage(kind, run.tested?.size))
      this.schedule(run)
    } else if (kind === 'scripts') {
      // Revise using the comment, then ask again.
      this.push(run, agent, `Revising the scripts with your comment: “${d.comment || 'no comment'}”`)
      const t = window.setTimeout(() => {
        run.decisions.delete(kind)
        run.waiting = kind
        this.push(run, agent, 'Revised the scripts · waiting for your approval again', 'waiting', kind)
        this.notify()
      }, 1500 / SPEED)
      this.timers.set(run.id, [t])
    } else {
      this.push(run, agent, rejectedMessage(kind, d.comment))
      this.schedule(run)
    }
    this.notify()
  }

  /** Adds an unscripted event, e.g. the agent acknowledging a reviewer's comment. */
  push(run: DemoRun, agent: AgentName, message: string, status: RunEvent['status'] = 'progress', checkpoint?: CheckpointKind) {
    const e: RunEvent = { agent, status, message, ts: new Date().toISOString(), checkpoint }
    run.emitted = [...run.emitted, e]
    this.eventListeners.get(run.id)?.forEach((l) => l(e))
  }

  visibleUntil(runId: string): number {
    const run = this.run(runId)
    if (!run) return Number.POSITIVE_INFINITY
    return run.running ? run.lastAt : Number.POSITIVE_INFINITY
  }

  tokens(run: DemoRun): number {
    let t = 0
    for (let i = 0; i < run.next; i++) if (run.script[i].tokens) t = run.script[i].tokens!
    return t
  }

  durationMs(run: DemoRun): number {
    if (run.fixedDurationMs) return run.fixedDurationMs
    return (run.endedAtMs ?? Date.now()) - run.startedAtMs
  }

  private toEvent(s: ScriptedEvent, ms: number): RunEvent {
    return { agent: s.agent, status: s.status, message: s.message, ts: new Date(ms).toISOString(), checkpoint: s.checkpoint }
  }

  /* ------------------------------------------------------------ subscriptions */

  subscribe(l: Listener): () => void {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }

  onEvent(runId: string, l: EventListener): () => void {
    const set = this.eventListeners.get(runId) ?? new Set()
    set.add(l)
    this.eventListeners.set(runId, set)
    return () => set.delete(l)
  }

  notify() {
    this.listeners.forEach((l) => l())
  }
}

const agentFor: Record<CheckpointKind, AgentName> = { scenarios: 'planner', scripts: 'generator', tickets: 'reporter', fixes: 'healer' }

function approvedMessage(kind: CheckpointKind, tested?: number): string {
  if (kind === 'scenarios') return `Approved by you · ${tested ?? 7} scenarios move to script generation`
  if (kind === 'scripts') return 'Approved by you · running the tests'
  if (kind === 'tickets') return 'Draft approved by you · Demo mode: not sent to Jira'
  return 'Approved by you · pull requests opened for review (sample), never merged automatically'
}

function rejectedMessage(kind: CheckpointKind, comment?: string): string {
  const c = comment ? `: “${comment}”` : ''
  if (kind === 'tickets') return `Draft rejected, no ticket raised. Your comment is kept for the next attempt${c}`
  return `Fixes rejected, no pull requests opened. The Healer will use your comment next time${c}`
}

export const demoEngine = new DemoEngine()
