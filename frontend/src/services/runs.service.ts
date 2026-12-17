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

function mapRun(r: Raw): Run {
  const s = (r.summary ?? {}) as Raw
  const opt = (k: string) => (typeof s[k] === 'number' ? (s[k] as number) : undefined)
  return {
    id: str(r.id),
    startedAt: str(r.startedAt),
    status: (['queued', 'running', 'completed', 'failed', 'cancelled'].includes(str(r.status)) ? r.status : 'queued') as Run['status'],
    project: typeof r.projectName === 'string' ? r.projectName : typeof r.project === 'string' ? r.project : undefined,
    projectId: typeof r.projectId === 'string' ? r.projectId : undefined,
    from: typeof r.from === 'string' ? r.from : undefined,
    auto: typeof r.auto === 'boolean' ? r.auto : undefined,
    summary: {
      screens: opt('screens'),
      scenarios: opt('scenarios'),
      passed: opt('passed'),
      failed: opt('failed'),
      flaky: opt('flaky'),
      defects: opt('defects'),
      tickets: opt('tickets'),
      tokens: opt('tokens'),
      durationMs: opt('durationMs'),
    },
  }
}

export async function listRuns(): Promise<Run[]> {
  const { data } = await api.get<unknown>('/api/runs')
  return arr<Raw>(data)
    .map(mapRun)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

/**
 * POST /api/runs {project, auto, from?} (spec).
 * ASSUMPTION (confirm with backend): `project` is the saved project's id. `from` is the
 * run whose saved suite a regression run re-uses and is compared against.
 */
export async function startRun(input: StartRunInput): Promise<Run> {
  const body: Raw = { project: input.projectId, auto: input.auto }
  if (input.from) body.from = input.from
  const { data } = await api.post<Raw>('/api/runs', body)
  return mapRun(data)
}

/* ------------------------------------------------------------------ App map */

export async function getAppMap(runId: string): Promise<AppMap> {
  const { data } = await api.get<Raw>(`/api/runs/${encodeURIComponent(runId)}/app-map`)
  return {
    screens: arr<Raw>(data.screens).map((s) => ({
      id: str(s.id),
      title: str(s.title, str(s.path)),
      path: str(s.path, str(s.url)),
      forms: num(s.forms),
      fields: num(s.fields),
      linksTo: arr<string>(s.linksTo ?? s.links).map(String),
      fieldNames: Array.isArray(s.fieldNames) ? arr<string>(s.fieldNames).map(String) : undefined,
      skipped: Array.isArray(s.skipped) ? arr<string>(s.skipped).map(String) : undefined,
    })),
    apiCalls: arr<Raw>(data.apiCalls).map((c, i) => ({
      id: str(c.id, `call-${i}`),
      method: str(c.method, 'GET').toUpperCase(),
      path: str(c.path, str(c.url)),
      screenId: c.screenId == null ? undefined : str(c.screenId),
      status: typeof c.status === 'number' ? c.status : undefined,
    })),
    journeys: arr<Raw>(data.journeys).map((j, i) => ({
      id: str(j.id, `journey-${i}`),
      name: str(j.name, `Journey ${i + 1}`),
      screenIds: arr<string>(j.screenIds ?? j.screens ?? j.steps).map(String),
    })),
    notFound: arr<Raw | string>(data.notFound).map((n) =>
      typeof n === 'string'
        ? { requirementId: n, title: n }
        : { requirementId: str(n.requirementId ?? n.id), title: str(n.title, str(n.requirementId)), reason: n.reason ? str(n.reason) : undefined },
    ),
  }
}

/* ------------------------------------------------------------------ Scenarios */

export async function getScenarios(runId: string): Promise<Scenario[]> {
  const { data } = await api.get<unknown>(`/api/runs/${encodeURIComponent(runId)}/scenarios`)
  return arr<Raw>(data).map((s) => ({
    id: str(s.id),
    title: str(s.title),
    type: (['positive', 'negative', 'edge'].includes(str(s.type)) ? s.type : 'positive') as Scenario['type'],
    steps: arr<string>(s.steps).map(String),
    expected: str(s.expected),
    requirementId: str(s.requirementId),
    approved: typeof s.approved === 'boolean' ? s.approved : null,
    requirementTitle: typeof s.requirementTitle === 'string' ? s.requirementTitle : undefined,
    journeyId: typeof s.journeyId === 'string' ? s.journeyId : undefined,
    comment: typeof s.comment === 'string' ? s.comment : undefined,
  }))
}

export async function approveScenario(id: string, approved: boolean, comment?: string): Promise<void> {
  await api.post(`/api/scenarios/${encodeURIComponent(id)}/approve`, comment ? { approved, comment } : { approved })
}

/** Not in the API spec: editing a scenario's text. */
export function updateScenario(_scenario: Scenario): Promise<void> {
  return pendingContract('scenarios.update')
}

/* ------------------------------------------------------------------ Results & analysis */

export async function getResults(runId: string): Promise<TestResult[]> {
  const { data } = await api.get<unknown>(`/api/runs/${encodeURIComponent(runId)}/results`)
  return arr<Raw>(data).map((r) => {
    const e = (r.evidence ?? {}) as Raw
    return {
      scenarioId: str(r.scenarioId),
      layer: str(r.layer) === 'api' ? 'api' : 'ui',
      status: (['passed', 'failed', 'skipped'].includes(str(r.status)) ? r.status : 'failed') as TestResult['status'],
      error: r.error ? str(r.error) : undefined,
      durationMs: num(r.durationMs),
      evidence: {
        screenshot: e.screenshot ? str(e.screenshot) : undefined,
        video: e.video ? str(e.video) : undefined,
        trace: e.trace ? str(e.trace) : undefined,
        har: e.har ? str(e.har) : undefined,
        note: e.note ? str(e.note) : undefined,
        specSource: e.specSource ? str(e.specSource) : undefined,
        checks: Array.isArray(e.checks) ? arr<Raw>(e.checks).map((c) => ({ label: str(c.label ?? c.name), passed: Boolean(c.passed) })) : undefined,
        failedStep: e.failedStep ? str(e.failedStep) : undefined,
        correlationId: e.correlationId ? str(e.correlationId) : undefined,
        retries: typeof e.retries === 'number' ? e.retries : undefined,
        network: arr<Raw>(e.network).map((n) => ({
          method: str(n.method, 'GET'),
          url: str(n.url),
          status: num(n.status),
          durationMs: num(n.durationMs),
          correlationId: n.correlationId ? str(n.correlationId) : undefined,
          requestBody: n.requestBody ? str(n.requestBody) : undefined,
          responseBody: n.responseBody ? str(n.responseBody) : undefined,
        })),
        console: arr<Raw>(e.console).map((c) => ({
          level: (['log', 'info', 'warn', 'error'].includes(str(c.level)) ? c.level : 'log') as 'log',
          text: str(c.text),
          ts: c.ts ? str(c.ts) : undefined,
        })),
      },
    }
  })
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
      const stack = /^\s+at\s|^\s*(Caused by|Traceback|File ")/.test(l)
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
      category: normalizeCategory(a.category),
      confidence: c > 1 ? c / 100 : c,
      explanation: str(a.explanation),
      logLines: mapLogLines(a.logLines),
    }
  })
}

/* ------------------------------------------------------------------ Tickets */

export async function getTickets(runId: string): Promise<Ticket[]> {
  const { data } = await api.get<unknown>(`/api/runs/${encodeURIComponent(runId)}/tickets`)
  return arr<Raw>(data).map((t) => {
    const d = t.draft as Raw | undefined
    const c = t.comment as Raw | undefined
    return {
      scenarioId: str(t.scenarioId),
      comment: c && typeof c === 'object' ? { ts: str(c.ts), body: str(c.body) } : undefined,
      jiraKey: t.jiraKey ? str(t.jiraKey) : undefined,
      url: t.url ? str(t.url) : undefined,
      draft: d
        ? {
            title: str(d.title),
            steps: arr<string>(d.steps).map(String),
            expected: str(d.expected),
            actual: str(d.actual),
            rootCause: str(d.rootCause),
            severity: (['critical', 'major', 'minor', 'trivial'].includes(str(d.severity)) ? d.severity : 'major') as 'major',
            attachments: arr<string>(d.attachments).map(String),
          }
        : undefined,
    }
  })
}

/** Not in the API spec: filing a Jira ticket from a draft (approval when auto-creation is off). */
export function createTicket(_runId: string, _scenarioId: string): Promise<Ticket> {
  return pendingContract('tickets.create')
}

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

/** US-12: checkpoints where the agent waits for a person. */
export function getCheckpoints(_runId: string): Promise<Checkpoint[]> {
  return pendingContract('checkpoints.list')
}

export function decideCheckpoint(_runId: string, _id: string, _approved: boolean, _comment?: string): Promise<void> {
  return pendingContract('checkpoints.decide')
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
      const agent = str(raw.agent).toLowerCase()
      if (!(AGENTS as readonly string[]).includes(agent)) return
      const status = str(raw.status)
      const checkpoint = str(raw.checkpoint)
      onEvent({
        agent: agent as RunEvent['agent'],
        status: (['started', 'progress', 'done', 'error', 'waiting'].includes(status) ? status : 'progress') as RunEvent['status'],
        message: str(raw.message),
        ts: str(raw.ts, new Date().toISOString()),
        checkpoint: ['scenarios', 'scripts', 'tickets', 'fixes'].includes(checkpoint) ? (checkpoint as CheckpointKind) : undefined,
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
