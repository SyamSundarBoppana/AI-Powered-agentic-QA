import type {
  Analysis,
  AppMap,
  Checkpoint,
  CheckpointKind,
  HealProposal,
  LogLine,
  Run,
  RunEvent,
  Scenario,
  StartRunInput,
  TestFile,
  TestResult,
  Ticket,
  TicketDraft,
  VerdictCategory,
} from '@/types'
import { AGENTS } from '@/types'
import { API_BASE_URL, ApiError, api, isApiConfigured, pendingContract } from './api'

/**
 * Typed client for the Agentic QA API (see docs/frontend-backend-contract.md).
 * Responses are mapped onto `src/types` here, never in components.
 * Never import from `src/demo` in this folder.
 */

type Raw = Record<string, unknown>
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : v == null ? d : String(v))
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const arr = <T = unknown>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

/* ------------------------------------------------------------------ Runs */

const RUN_STATUS: Record<string, Run['status']> = { running: 'running', awaiting_approval: 'running', done: 'completed', failed: 'failed' }

/** Backend run row -> view model. Counts are top-level fields; `prevRunId` is the run a regression re-uses. */
function mapRun(r: Raw): Run {
  const opt = (v: unknown) => (typeof v === 'number' ? v : undefined)
  const cat = (r.byCategory ?? {}) as Raw
  const start = Date.parse(str(r.startedAt)), end = Date.parse(str(r.finishedAt))
  return {
    id: str(r.id),
    startedAt: str(r.startedAt),
    status: RUN_STATUS[str(r.status)] ?? 'queued',
    project: typeof r.projectName === 'string' ? r.projectName : undefined,
    projectId: typeof r.projectId === 'string' ? r.projectId : undefined,
    from: ['executor', 'analyst', 'reporter'].includes(str(r.fromAgent)) && r.prevRunId ? str(r.prevRunId) : undefined,
    auto: typeof r.auto === 'boolean' ? r.auto : undefined,
    summary: {
      screens: opt(r.screens),
      scenarios: opt(r.scenarios),
      passed: opt(r.passed),
      failed: opt(r.failed),
      flaky: opt(r.flaky),
      defects: num(cat.backend_defect) + num(cat.frontend_defect),
      tickets: opt(r.tickets),
      tokens: opt(r.tokens),
      durationMs: Number.isFinite(end - start) ? end - start : undefined,
    },
  }
}

export async function listRuns(): Promise<Run[]> {
  const { data } = await api.get<unknown>('/api/runs')
  return arr<Raw>(data)
    .map(mapRun)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

/** POST /api/runs. The backend's `from` is an agent name; a regression starts at the executor and re-uses `prevRunId`. */
export async function startRun(input: StartRunInput): Promise<Run> {
  const body: Raw = { project: input.projectId, auto: input.auto, ...(input.from ? { from: 'executor', prevRunId: input.from } : {}) }
  const { data } = await api.post<Raw>('/api/runs', body)
  return { id: str(data.runId), startedAt: new Date().toISOString(), status: 'running', summary: {}, projectId: input.projectId, from: input.from, auto: input.auto }
}

/* ------------------------------------------------------------------ App map */

/** Screens are identified by their URL pattern; journeys list screen titles, so they are resolved back to ids here. */
export async function getAppMap(runId: string): Promise<AppMap> {
  const base = `/api/runs/${encodeURIComponent(runId)}`
  const [{ data }, req] = await Promise.all([api.get<Raw>(`${base}/app-map`), api.get<Raw>(`${base}/requirements`)])
  const screens = arr<Raw>(data.screens)
  const transitions = arr<Raw>(data.transitions)
  const idByTitle = new Map(screens.map((s) => [str(s.title), str(s.url)]))
  const reqTitle = new Map(arr<Raw>(req.data.features).map((r) => [str(r.id), str(r.title)]))
  return {
    screens: screens.map((s) => {
      const fields = arr<Raw>(s.fields)
      return {
        id: str(s.url),
        title: str(s.title),
        path: str(s.url),
        forms: fields.length ? 1 : 0,
        fields: fields.length,
        linksTo: [...new Set(transitions.filter((t) => t.from === s.url).map((t) => str(t.to)))],
        fieldNames: fields.map((x) => str(x.label, str(x.name))),
      }
    }),
    apiCalls: arr<Raw>(data.apiCalls).map((c, i) => ({
      id: `call-${i}`,
      method: str(c.method, 'GET').toUpperCase(),
      path: str(c.path),
      screenId: c.screen == null ? undefined : c.screen === 'login' ? '/login' : str(c.screen),
      status: typeof c.status === 'number' ? c.status : undefined,
    })),
    journeys: arr<Raw>(data.journeys).map((j, i) => ({
      id: `journey-${i}`,
      name: str(j.name, `Journey ${i + 1}`),
      screenIds: arr<string>(j.steps).flatMap((t) => idByTitle.get(t) ?? []),
    })),
    notFound: arr<Raw>(data.featureCoverage)
      .filter((c) => c.status === 'not found')
      .map((c) => ({ requirementId: str(c.featureId), title: reqTitle.get(str(c.featureId)) ?? str(c.featureId), reason: str(c.evidence) || undefined })),
  }
}

/* ------------------------------------------------------------------ Scenarios */

export async function getScenarios(runId: string): Promise<Scenario[]> {
  const { data } = await api.get<Raw>(`/api/runs/${encodeURIComponent(runId)}/scenarios`)
  const titles = new Map(arr<Raw>(data.coverage).map((c) => [str(c.requirementId), str(c.title)]))
  return arr<Raw>(data.scenarios).map((s) => ({
    id: str(s.id),
    title: str(s.title),
    type: (['positive', 'negative', 'edge'].includes(str(s.type)) ? s.type : 'positive') as Scenario['type'],
    steps: arr<string>(s.steps).map(String),
    expected: str(s.expected),
    requirementId: str(s.requirementId),
    // The backend stores "not approved" as false; a comment means a person rejected it.
    approved: s.approved === true ? true : s.comment ? false : null,
    requirementTitle: titles.get(str(s.requirementId)),
    comment: typeof s.comment === 'string' ? s.comment : undefined,
  }))
}

/** Scenario ids (S1, S2…) repeat in every run, so the run id is always sent. */
export async function approveScenario(id: string, approved: boolean, comment?: string, runId?: string): Promise<void> {
  await api.post(`/api/scenarios/${encodeURIComponent(id)}/approve`, { approved, runId, comment: approved ? '' : comment || 'Rejected' })
}

/** Not in the API spec: editing a scenario's text. */
export function updateScenario(_scenario: Scenario): Promise<void> {
  return pendingContract('scenarios.update')
}

/* ------------------------------------------------------------------ Results & analysis */

/** Evidence fields are paths relative to the run folder. Network and console are JSON files, loaded only for failures. */
export async function getResults(runId: string): Promise<TestResult[]> {
  const root = `/runs/${encodeURIComponent(runId)}/`
  const { data } = await api.get<unknown>(`/api/runs/${encodeURIComponent(runId)}/results`)
  const file = (v: unknown) => (v ? root + str(v) : undefined)
  const load = async <T>(v: unknown): Promise<T[]> => (v ? arr<T>((await api.get<unknown>(root + str(v)).catch(() => ({ data: [] }))).data) : [])
  return Promise.all(
    arr<Raw>(data).map(async (r): Promise<TestResult> => {
      const e = (r.evidence ?? {}) as Raw
      const failed = r.status === 'failed'
      const [network, consoleLines] = failed ? await Promise.all([load<Raw>(e.network), load<string>(e.console)]) : [[], []]
      const calls = network.map((n) => ({ method: str(n.method, 'GET'), url: str(n.url), status: num(n.status), durationMs: num(n.durationMs), correlationId: n.correlationId ? str(n.correlationId) : undefined }))
      return {
        scenarioId: str(r.scenarioId),
        layer: r.layer === 'api' ? 'api' : 'ui',
        status: r.status === 'flaky' ? 'passed' : r.status === 'skipped' ? 'skipped' : failed ? 'failed' : 'passed',
        error: r.error ? str(r.error) : undefined,
        durationMs: num(r.durationMs),
        evidence: {
          screenshot: file(e.screenshot),
          video: file(e.video),
          trace: file(e.trace),
          har: file(e.har),
          correlationId: calls.find((c) => c.status >= 500)?.correlationId,
          retries: r.status === 'flaky' ? Math.max(1, num(r.retries)) : undefined,
          network: calls,
          console: consoleLines.map((text) => ({ level: 'error' as const, text: str(text) })),
        },
      }
    }),
  )
}

export function normalizeCategory(v: unknown): VerdictCategory {
  const s = str(v).toLowerCase().replace(/[\s-]+/g, '_')
  if (s.startsWith('backend')) return 'backend_defect'
  if (s.startsWith('frontend') || s === 'ui_defect') return 'frontend_defect'
  if (s.startsWith('script') || s.includes('locator')) return 'script_issue'
  if (s.startsWith('env')) return 'environment'
  if (s.includes('data')) return 'test_data'
  return 'backend_defect'
}

function mapLogLines(v: unknown): LogLine[] {
  return arr<Raw | string>(v).map((l, i) => {
    if (typeof l === 'string') {
      const stack = / STACK |^\s+at\s|^\s*(Caused by|Traceback|File ")/.test(l)
      const level = /\bERROR\b/i.test(l) ? 'error' : /\bWARN/i.test(l) ? 'warn' : 'info'
      return { n: i + 1, text: l, level, stack }
    }
    return {
      n: num(l.n ?? l.line, i + 1),
      text: str(l.text ?? l.message),
      level: (['info', 'warn', 'error'].includes(str(l.level)) ? l.level : 'info') as LogLine['level'],
      stack: Boolean(l.stack),
      correlationId: l.correlationId ? str(l.correlationId) : undefined,
    }
  })
}

export async function getAnalysis(runId: string): Promise<Analysis[]> {
  const { data } = await api.get<unknown>(`/api/runs/${encodeURIComponent(runId)}/analysis`)
  return arr<Raw>(data).map((a) => {
    const c = num(a.confidence)
    return {
      scenarioId: str(a.scenarioId),
      // "needs_review" is a flag here, not a category: show the rule's category with low confidence.
      category: normalizeCategory(a.category === 'needs_review' ? a.ruleCategory : a.category),
      confidence: a.category === 'needs_review' ? Math.min(c, 0.59) : c,
      explanation: str(a.explanation),
      logLines: mapLogLines(((a.evidence ?? {}) as Raw).logLines),
    }
  })
}

/* ------------------------------------------------------------------ Tickets */

const SEVERITY: Record<string, TicketDraft['severity']> = { critical: 'critical', high: 'major', medium: 'minor', low: 'trivial' }

function mapTicket(t: Raw, scenarioId: string): Ticket {
  return {
    id: str(t.id),
    scenarioId,
    comment: t.status === 'commented' ? { ts: '', body: 'The same failure was seen again, so a comment was added to the open issue.' } : undefined,
    jiraKey: t.key ? str(t.key) : undefined,
    url: t.url ? str(t.url) : undefined,
    draft: {
      title: str(t.title),
      steps: arr<string>(t.stepsToReproduce).map(String),
      expected: str(t.expected),
      actual: str(t.actual),
      rootCause: str(t.rootCause),
      severity: SEVERITY[str(t.severity)] ?? 'minor',
      attachments: arr<string>(t.evidence).map((p) => str(p).split('/').slice(-2).join('/')),
    },
  }
}

/** The backend writes one ticket per root cause; the case files look tickets up per scenario, so it is listed for each one. */
export async function getTickets(runId: string): Promise<Ticket[]> {
  const { data } = await api.get<unknown>(`/api/runs/${encodeURIComponent(runId)}/tickets`)
  return arr<Raw>(data).flatMap((t) => arr<string>(t.scenarioIds).map((id) => mapTicket(t, id)))
}

/** Files the draft in Jira, or comments on its issue when it was already filed. */
export async function createTicket(runId: string, scenarioId: string): Promise<Ticket> {
  const ticket = (await getTickets(runId)).find((t) => t.scenarioId === scenarioId)
  if (!ticket?.id) throw new ApiError('http', 'There is no draft for this case.', { status: 404 })
  const { data } = await api.post<Raw>(`/api/tickets/${encodeURIComponent(ticket.id)}/send`)
  return mapTicket(data, scenarioId)
}

export const ticketMarkdownUrl = (ticketId: string) => `${API_BASE_URL}/api/tickets/${encodeURIComponent(ticketId)}/markdown`

/* ------------------------------------------------------------------ Not in the API spec */

export function getTestFiles(_runId: string): Promise<TestFile[]> {
  return pendingContract('scripts.files')
}

/** US-04 AC4: commit the generated scripts to a branch in the project repository. */
export function commitScripts(_runId: string): Promise<{ branch: string }> {
  return pendingContract('scripts.commit')
}

export function getHealProposals(_runId: string): Promise<HealProposal[]> {
  return pendingContract('healer.proposals')
}

/** US-12: checkpoints where the agent waits for a person. Only the scenarios checkpoint pauses a run today. */
export async function getCheckpoints(runId: string): Promise<Checkpoint[]> {
  return (await api.get<Checkpoint[]>(`/api/runs/${encodeURIComponent(runId)}/checkpoints`)).data
}

export async function decideCheckpoint(runId: string, id: string, approved: boolean, comment?: string): Promise<void> {
  await api.post(`/api/runs/${encodeURIComponent(runId)}/checkpoints/${encodeURIComponent(id)}`, { approved, comment })
}

/* ------------------------------------------------------------------ Events (SSE) */

/**
 * Subscribes to GET /api/runs/:id/events (Server-Sent Events).
 * Returns an unsubscribe function.
 */
export function subscribeRunEvents(
  runId: string,
  onEvent: (e: RunEvent) => void,
  onError: (e: ApiError) => void,
): () => void {
  if (!isApiConfigured) {
    onError(new ApiError('not_configured', 'VITE_API_URL is empty, so no backend is connected.'))
    return () => {}
  }
  const source = new EventSource(`${API_BASE_URL}/api/runs/${encodeURIComponent(runId)}/events`, { withCredentials: true })
  source.onmessage = (msg) => {
    try {
      const raw = JSON.parse(msg.data as string) as Raw
      const status = str(raw.status)
      const failed = status === 'failed'
      // The backend's "requirements" agent is the Reader here. "setup" is a pre-flight check: shown only when it fails.
      const agent = raw.agent === 'requirements' || (raw.agent === 'setup' && failed) ? 'reader' : str(raw.agent)
      if (!(AGENTS as readonly string[]).includes(agent)) return
      const waiting = agent === 'planner' && status === 'info' && str(raw.message).startsWith('Waiting for scenario approval')
      onEvent({
        agent: agent as RunEvent['agent'],
        status: waiting ? 'waiting' : failed ? 'error' : status === 'started' || status === 'done' ? status : 'progress',
        message: str(raw.message),
        ts: str(raw.ts, new Date().toISOString()),
        checkpoint: waiting ? ('scenarios' satisfies CheckpointKind) : undefined,
      })
    } catch {
      // Ignore malformed events; never log payloads.
    }
  }
  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED) {
      onError(new ApiError('network', `Lost the live event stream from ${API_BASE_URL}.`))
    }
  }
  return () => source.close()
}
