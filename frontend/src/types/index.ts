/**
 * Frontend view models for the Agentic QA backend.
 * Shapes follow the hackathon API spec (docs/frontend-backend-contract.md).
 * Fields marked "optional extra" are not in the spec: the UI uses them when present
 * and degrades gracefully when they are missing. Types marked "proposed" belong to
 * endpoints the backend has not confirmed yet (see the contract doc). Services map
 * raw responses onto these.
 */

/* ------------------------------------------------------------------ Projects (proposed) */

/** Exploration only ever runs against test or staging, never production. */
export type Environment = 'test' | 'staging'

/** A login the agent can use. The password is write-only: the backend never returns it. */
export interface TestUser {
  role: string
  username: string
  hasPassword: boolean
}

export interface RequirementSource {
  id: string
  kind: 'file' | 'link'
  name: string
  url?: string
  size?: number
}

export type LogConnector = 'none' | 'app_insights' | 'elk' | 'files'

/** Where the agent pauses for a human decision (US-12). `tickets` = Jira auto-creation off (US-08 AC3). */
export type CheckpointKind = 'scenarios' | 'scripts' | 'tickets' | 'fixes'

export interface ProjectSettings {
  name: string
  appUrl: string
  environment: Environment
  /** First user is the main login. Extra users cover role checks (e.g. "non-admin"). */
  users: TestUser[]
  requirements: RequirementSource[]
  openApi?: RequirementSource
  allowedPaths: string[]
  blockedActions: string[]
  /** Exploration time limit in minutes */
  timeLimitMin: number
  /** Retries before a failure counts; a pass on retry is flaky */
  retries: number
  logs: { connector: LogConnector; endpoint?: string; hasKey: boolean }
  jira: { site?: string; projectKey?: string; hasToken: boolean }
  repo: { url?: string; branch?: string; sourceUrl?: string; hasToken: boolean }
  checkpoints: Record<CheckpointKind, boolean>
}

export interface Project extends ProjectSettings {
  id: string
  createdAt: string
  /** optional extra: demo projects that only carry run summaries */
  summaryOnly?: boolean
}

/** Create / update body. Secrets are sent once and never stored in the browser. Omitted secret = keep the current one. */
export interface ProjectInput extends Omit<ProjectSettings, 'users' | 'requirements' | 'openApi' | 'logs' | 'jira' | 'repo'> {
  users: { role: string; username: string; password?: string }[]
  requirementFiles: File[]
  requirementLinks: string[]
  /** Existing requirement sources to keep (edit) */
  keepRequirementIds: string[]
  openApiFile?: File
  openApiUrl?: string
  keepOpenApi?: boolean
  logs: { connector: LogConnector; endpoint?: string; key?: string }
  jira: { site?: string; projectKey?: string; token?: string }
  repo: { url?: string; branch?: string; sourceUrl?: string; token?: string }
}

/** Result of checking the URL and each login before anything is saved (US-01 AC2). */
export interface ConnectionCheck {
  ok: boolean
  checks: { id: string; label: string; ok: boolean; message: string }[]
}

/* ------------------------------------------------------------------ Runs */

export type RunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'

export interface RunSummary {
  screens?: number
  scenarios?: number
  passed?: number
  failed?: number
  flaky?: number
  defects?: number
  tickets?: number
  tokens?: number
  durationMs?: number
}

export interface Run {
  id: string
  startedAt: string
  status: RunStatus
  summary: RunSummary
  /** optional extra: display name of the project */
  project?: string
  /** optional extra */
  projectId?: string
  /** Regression runs: the run whose saved suite is re-run and compared against (spec `from`) */
  from?: string
  /** Autopilot: skip the project's checkpoints (spec `auto`) */
  auto?: boolean
}

/** POST /api/runs {project, auto, from?} */
export interface StartRunInput {
  projectId: string
  auto: boolean
  from?: string
}

/* ------------------------------------------------------------------ App map */

export interface ApiCallRef {
  id: string
  method: string
  path: string
  /** Screen that triggered the call */
  screenId?: string
  status?: number
}

export interface Screen {
  id: string
  title: string
  path: string
  forms: number
  fields: number
  /** Screen ids this screen links to */
  linksTo: string[]
  /** optional extra: field labels the Explorer recorded */
  fieldNames?: string[]
  /** optional extra: actions the Explorer did not take (blocked or out of scope) */
  skipped?: string[]
}

export interface Journey {
  id: string
  name: string
  /** Ordered screen ids */
  screenIds: string[]
}

export interface NotFoundRequirement {
  requirementId: string
  title: string
  reason?: string
}

export interface AppMap {
  screens: Screen[]
  apiCalls: ApiCallRef[]
  journeys: Journey[]
  notFound: NotFoundRequirement[]
}

/* ------------------------------------------------------------------ Scenarios */

export type ScenarioType = 'positive' | 'negative' | 'edge'

export interface Scenario {
  id: string
  title: string
  type: ScenarioType
  steps: string[]
  expected: string
  requirementId: string
  approved: boolean | null
  /** optional extra */
  requirementTitle?: string
  /** optional extra */
  journeyId?: string
  /** optional extra: reviewer comment, e.g. a rejection reason */
  comment?: string
}

/* ------------------------------------------------------------------ Results */

export type Layer = 'ui' | 'api'
export type ResultStatus = 'passed' | 'failed' | 'skipped'

export interface NetworkEntry {
  method: string
  url: string
  status: number
  durationMs: number
  correlationId?: string
  requestBody?: string
  responseBody?: string
}

export interface ConsoleEntry {
  level: 'log' | 'info' | 'warn' | 'error'
  text: string
  ts?: string
}

export interface Evidence {
  screenshot?: string
  video?: string
  trace?: string
  /** optional extra: HAR file */
  har?: string
  /** UI step that failed, e.g. "Click 'Save school'" */
  failedStep?: string
  correlationId?: string
  network?: NetworkEntry[]
  console?: ConsoleEntry[]
  retries?: number
  /** optional extra (API tests): what was checked, e.g. status code, response shape, key values */
  checks?: { label: string; passed: boolean }[]
  /** optional extra (API tests): where the test came from, e.g. "openapi.yaml" or "recorded traffic" */
  specSource?: string
  /** optional extra: note from the executor, e.g. "Ran with the healed locator" */
  note?: string
}

export interface TestResult {
  scenarioId: string
  layer: Layer
  status: ResultStatus
  error?: string
  durationMs: number
  evidence: Evidence
}

/* ------------------------------------------------------------------ Analysis */

export type VerdictCategory = 'backend_defect' | 'frontend_defect' | 'script_issue' | 'environment' | 'test_data'

export interface LogLine {
  n: number
  text: string
  level?: 'info' | 'warn' | 'error'
  /** Part of a stack trace */
  stack?: boolean
  correlationId?: string
}

export interface Analysis {
  scenarioId: string
  category: VerdictCategory
  /** 0..1 */
  confidence: number
  explanation: string
  logLines: LogLine[]
}

/* ------------------------------------------------------------------ Tickets */

export interface TicketDraft {
  title: string
  steps: string[]
  expected: string
  actual: string
  rootCause: string
  severity: 'critical' | 'major' | 'minor' | 'trivial'
  attachments: string[]
}

export interface Ticket {
  /** Backend ticket id, used to send or download it. One ticket can cover several scenarios. */
  id?: string
  scenarioId: string
  jiraKey?: string
  url?: string
  draft?: TicketDraft
  /** optional extra: the same failure matched an open ticket, so a comment was added instead of a duplicate (US-08 AC2) */
  comment?: { ts: string; body: string }
}

/* ------------------------------------------------------------------ Events (SSE) */

export const AGENTS = ['reader', 'explorer', 'planner', 'generator', 'executor', 'analyst', 'reporter', 'healer'] as const
export type AgentName = (typeof AGENTS)[number]
/** `waiting` (paused at a checkpoint) is a proposed extension of the spec's statuses */
export type AgentEventStatus = 'started' | 'progress' | 'done' | 'error' | 'waiting'

export interface RunEvent {
  agent: AgentName
  status: AgentEventStatus
  message: string
  ts: string
  /** proposed: which checkpoint a `waiting` event is about */
  checkpoint?: CheckpointKind
}

/* ------------------------------------------------------------------ Checkpoints (proposed) */

export interface Checkpoint {
  id: string
  kind: CheckpointKind
  status: 'waiting' | 'approved' | 'rejected'
  title: string
  detail?: string
  /** Scenario the checkpoint is about (tickets, fixes) */
  scenarioId?: string
  comment?: string
}

/* ------------------------------------------------------------------ Not in the spec (pending endpoints) */

export interface TestFile {
  path: string
  kind: 'page' | 'spec' | 'data' | 'api'
  content: string
}

export interface HealProposal {
  scenarioId: string
  /** script: the Healer repaired a test; app: the coding agent proposes an application fix (US-11 AC2) */
  kind: 'script' | 'app'
  file: string
  before: string
  after: string
  branch: string
  reason: string
  /** Re-run of the test with the fix */
  rerun?: 'passed' | 'failed'
  /** Jira ticket the fix is linked to (app fixes) */
  ticketKey?: string
  pr?: { number?: number; url?: string; status: 'waiting_approval' | 'awaiting_review' | 'rejected' }
}
