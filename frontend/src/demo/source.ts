/**
 * DEMO MODE data source: answers every DataSource call from bundled sample data,
 * revealed progressively by the replay engine. Makes no network calls, stores nothing,
 * never sends anything to Jira or Git, and never keeps a password.
 */
import type { DataSource } from '@/data/source'
import type { Checkpoint, CheckpointKind, ConnectionCheck, HealProposal, Project, ProjectInput, Run, Scenario, Ticket } from '@/types'
import * as d from './data'
import { ALL_SCENARIOS, demoEngine, type DemoRun } from './engine'

const LATENCY = 160
const later = <T,>(value: () => T): Promise<T> =>
  new Promise((resolve, reject) =>
    window.setTimeout(() => {
      try {
        resolve(value())
      } catch (e) {
        reject(e instanceof Error ? e : new Error(String(e)))
      }
    }, LATENCY),
  )

const visible = <T extends { at: number }>(run: DemoRun, items: T[]): Omit<T, 'at'>[] => {
  const until = demoEngine.visibleUntil(run.id)
  return items.filter((i) => i.at <= until).map(({ at: _at, ...rest }) => rest)
}

/** Root (exploration) data is fully visible to a regression run that re-uses it. */
const rootVisible = <T extends { at: number }>(run: DemoRun, items: T[]) => {
  const root = demoEngine.run(run.root)
  return root ? visible(root, items) : []
}

const tested = (run: DemoRun) => {
  const root = demoEngine.run(run.root)
  return root?.tested ?? new Set<string>()
}

function scenariosFor(run: DemoRun): Scenario[] {
  const root = demoEngine.run(run.root) ?? run
  return rootVisible(run, d.scenarios).map((s) => {
    const edit = demoEngine.edits.get(`${root.id}:${s.id}`)
    const decision = demoEngine.approvals.get(`${root.id}:${s.id}`)
    const base = edit ?? s
    const autoApproved = !root.pauses.has('scenarios')
    if (decision) return { ...base, approved: decision.approved, comment: decision.comment }
    return { ...base, approved: autoApproved ? true : null }
  })
}

const resultsFor = (run: DemoRun) => visible(run, run.kind === 'regression' ? d.regressionResults : d.results).filter((r) => tested(run).has(r.scenarioId))
const analysisFor = (run: DemoRun) => visible(run, run.kind === 'regression' ? d.regressionAnalysis : d.analysis).filter((a) => tested(run).has(a.scenarioId))

function ticketsFor(run: DemoRun): Ticket[] {
  const list = visible(run, run.kind === 'regression' ? d.regressionTickets : d.tickets).filter((t) => tested(run).has(t.scenarioId))
  // Auto-creation off: the Reporter only drafts; Demo mode never files anything in Jira.
  if (run.pauses.has('tickets')) return list.map(({ jiraKey: _k, url: _u, ...rest }) => rest)
  return list
}

function healFor(run: DemoRun): HealProposal[] {
  if (run.kind === 'regression') return []
  const fixes = run.decisions.get('fixes')
  const status: NonNullable<HealProposal['pr']>['status'] = !run.pauses.has('fixes') ? 'awaiting_review' : fixes ? (fixes.approved ? 'awaiting_review' : 'rejected') : 'waiting_approval'
  const hasTicket = ticketsFor(run).some((t) => t.jiraKey)
  return visible(run, d.heal)
    .filter((h) => tested(run).has(h.scenarioId))
    .map((h) => ({ ...h, ticketKey: hasTicket ? h.ticketKey : undefined, pr: { status } }))
}

function checkpointsFor(run: DemoRun): Checkpoint[] {
  const reached = new Set(run.emitted.filter((e) => e.status === 'waiting' && e.checkpoint).map((e) => e.checkpoint!))
  const order: CheckpointKind[] = ['scenarios', 'scripts', 'tickets', 'fixes']
  return order
    .filter((k) => run.pauses.has(k) && reached.has(k))
    .map((kind) => {
      const decision = run.decisions.get(kind)
      const status: Checkpoint['status'] = run.waiting === kind ? 'waiting' : decision ? (decision.approved ? 'approved' : 'rejected') : 'waiting'
      const pending = scenariosFor(run).filter((s) => s.approved === null).length
      const copy: Record<CheckpointKind, Omit<Checkpoint, 'id' | 'kind' | 'status'>> = {
        scenarios: { title: 'Approve scenarios before script generation', detail: status === 'waiting' ? `${pending} of 7 still to review. Only approved scenarios get tests.` : `${run.tested?.size ?? 0} scenarios moved to script generation` },
        scripts: { title: 'Review the generated scripts before they run', detail: '12 files: 4 page objects, 2 UI specs, 2 API specs, 4 data files' },
        tickets: { title: 'Approve the Jira draft for S1', detail: 'Auto-creation is off for this project, so drafts wait for you', scenarioId: 'S1' },
        fixes: { title: 'Open pull requests for 2 proposed fixes', detail: 'heal/s2-submit-locator (script) · fix/sch-142-missing-timezone (app)' },
      }
      return { id: kind, kind, status, comment: decision?.comment, ...copy[kind] }
    })
}

function toRun(run: DemoRun): Run {
  const project = demoEngine.project(run.projectId)
  const results = resultsFor(run)
  const map = rootVisible(run, d.screens)
  return {
    id: run.id,
    startedAt: new Date(run.startedAtMs).toISOString(),
    status: run.running ? 'running' : 'completed',
    project: project?.name,
    projectId: run.projectId,
    from: run.from,
    auto: run.auto,
    summary: {
      screens: map.length,
      scenarios: scenariosFor(run).length,
      passed: results.filter((r) => r.status === 'passed').length,
      failed: results.filter((r) => r.status === 'failed').length,
      flaky: results.filter((r) => r.status === 'passed' && (r.evidence.retries ?? 0) > 0).length,
      defects: analysisFor(run).filter((a) => a.category === 'backend_defect' || a.category === 'frontend_defect').length,
      tickets: ticketsFor(run).filter((t) => t.jiraKey).length,
      tokens: demoEngine.tokens(run),
      durationMs: demoEngine.durationMs(run),
    },
  }
}

const need = (runId: string) => {
  const run = demoEngine.run(runId)
  return run
}

/* ------------------------------------------------------------------ Projects */

function checkInput(input: ProjectInput): ConnectionCheck {
  const sameApp = input.appUrl.replace(/\/+$/, '') === d.DEMO_APP_URL
  const checks: ConnectionCheck['checks'] = [
    {
      id: 'url',
      label: 'App URL reachable',
      ok: sameApp,
      message: sameApp ? `${d.DEMO_APP_URL} answered in 212 ms (sample)` : 'Unreachable. Demo mode can only reach the bundled sample app (https://staging.brightpath.example).',
    },
  ]
  input.users.forEach((u, i) => {
    const known = d.DEMO_USERS.includes(u.username.trim().toLowerCase())
    const ok = sameApp && known
    checks.push({
      id: `login-${i}`,
      label: `Sign in as ${u.role || `user ${i + 1}`}`,
      ok,
      message: !sameApp ? 'Skipped: the app is unreachable.' : known ? 'Signed in (sample)' : `Login failed: the sample app has no user ${u.username || '(empty)'}.`,
    })
  })
  return { ok: checks.every((c) => c.ok), checks }
}

let projectSeq = 1
function toProject(input: ProjectInput, existing?: Project): Project {
  const keep = existing?.requirements.filter((r) => input.keepRequirementIds.includes(r.id)) ?? []
  const files = input.requirementFiles.map((f, i) => ({ id: `rq-f${projectSeq}-${i}`, kind: 'file' as const, name: f.name, size: f.size }))
  const links = input.requirementLinks.map((u, i) => ({ id: `rq-l${projectSeq}-${i}`, kind: 'link' as const, name: u.replace(/^https?:\/\//, ''), url: u }))
  const openApi = input.openApiFile
    ? { id: `oa-${projectSeq}`, kind: 'file' as const, name: input.openApiFile.name, size: input.openApiFile.size }
    : input.openApiUrl
      ? { id: `oa-${projectSeq}`, kind: 'link' as const, name: input.openApiUrl.replace(/^https?:\/\//, ''), url: input.openApiUrl }
      : input.keepOpenApi
        ? existing?.openApi
        : undefined
  projectSeq++
  // Passwords and keys are dropped here: only "is set" survives, never the value.
  return {
    id: existing?.id ?? `prj-${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'project'}-${projectSeq}`,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    name: input.name.trim(),
    appUrl: input.appUrl.trim(),
    environment: input.environment,
    users: input.users.map((u, i) => ({ role: u.role.trim(), username: u.username.trim(), hasPassword: !!u.password || !!existing?.users[i]?.hasPassword })),
    requirements: [...keep, ...files, ...links],
    openApi,
    allowedPaths: input.allowedPaths,
    blockedActions: input.blockedActions,
    timeLimitMin: input.timeLimitMin,
    retries: input.retries,
    logs: { connector: input.logs.connector, endpoint: input.logs.endpoint, hasKey: !!input.logs.key || !!existing?.logs.hasKey },
    jira: { site: input.jira.site, projectKey: input.jira.projectKey, hasToken: !!input.jira.token || !!existing?.jira.hasToken },
    repo: { url: input.repo.url, branch: input.repo.branch, sourceUrl: input.repo.sourceUrl, hasToken: !!input.repo.token || !!existing?.repo.hasToken },
    checkpoints: input.checkpoints,
  }
}

export const demoSource: DataSource = {
  mode: 'demo',

  listProjects: () => later(() => [...demoEngine.projects]),
  getProject: (id) =>
    later(() => {
      const p = demoEngine.project(id)
      if (!p) throw new Error(`No project ${id} in the demo data.`)
      return p
    }),
  checkProject: (input) => later(() => checkInput(input)),
  createProject: (input) =>
    later(() => {
      const check = checkInput(input)
      if (!check.ok) throw new Error(check.checks.find((c) => !c.ok)?.message ?? 'Connection check failed.')
      const p = toProject(input)
      demoEngine.addProject(p)
      return p
    }),
  updateProject: (id, input) =>
    later(() => {
      const existing = demoEngine.project(id)
      if (!existing) throw new Error(`No project ${id} in the demo data.`)
      const p = toProject(input, existing)
      demoEngine.updateProject(p)
      return p
    }),

  listRuns: () => later(() => [...demoEngine.runs.map(toRun), ...d.northwindRuns].sort((a, b) => b.startedAt.localeCompare(a.startedAt))),
  startRun: ({ projectId, auto, from }) =>
    later(() => {
      const p = demoEngine.project(projectId)
      if (!p || p.summaryOnly || p.appUrl.replace(/\/+$/, '') !== d.DEMO_APP_URL) throw new Error('Demo mode replays only the bundled Brightpath sample app.')
      return toRun(demoEngine.start(projectId, auto, from))
    }),

  getAppMap: (runId) =>
    later(() => {
      const run = need(runId)
      return run
        ? { screens: rootVisible(run, d.screens), apiCalls: rootVisible(run, d.apiCalls), journeys: rootVisible(run, d.journeys), notFound: rootVisible(run, d.notFound) }
        : { screens: [], apiCalls: [], journeys: [], notFound: [] }
    }),
  getScenarios: (runId) => later(() => (need(runId) ? scenariosFor(need(runId)!) : [])),
  approveScenario: (id, approved, comment, runId) =>
    later(() => {
      const run = demoEngine.run(runId) ?? demoEngine.runs[0]
      if (!run) return
      const root = demoEngine.run(run.root) ?? run
      demoEngine.approvals.set(`${root.id}:${id}`, { approved, comment })
      if (!approved && comment) demoEngine.push(root, 'planner', `Noted your comment on ${id}: “${comment}” (used to improve the next attempt)`)
      demoEngine.notify()
    }),
  updateScenario: (s, runId) =>
    later(() => {
      const run = demoEngine.run(runId) ?? demoEngine.runs[0]
      if (!run) return
      demoEngine.edits.set(`${run.root}:${s.id}`, s)
      demoEngine.notify()
    }),
  getResults: (runId) => later(() => (need(runId) ? resultsFor(need(runId)!) : [])),
  getAnalysis: (runId) => later(() => (need(runId) ? analysisFor(need(runId)!) : [])),
  getTickets: (runId) => later(() => (need(runId) ? ticketsFor(need(runId)!) : [])),
  // Demo mode never pretends to create a Jira ticket.
  createTicket: () => Promise.reject(new Error('Demo mode never sends anything to Jira.')),
  getTestFiles: (runId) => later(() => (need(runId) ? rootVisible(need(runId)!, d.testFiles).filter(() => tested(need(runId)!).size > 0) : [])),
  commitScripts: (runId) =>
    later(() => {
      const branch = `qa/${runId}-generated-tests`
      demoEngine.commits.set(runId, branch)
      demoEngine.notify()
      return { branch }
    }),
  getHealProposals: (runId) => later(() => (need(runId) ? healFor(need(runId)!) : [])),
  getCheckpoints: (runId) => later(() => (need(runId) ? checkpointsFor(need(runId)!) : [])),
  decideCheckpoint: (runId, id, approved, comment) =>
    later(() => {
      const run = demoEngine.run(runId)
      if (!run || run.waiting !== id) throw new Error('This checkpoint is no longer waiting.')
      if (id === 'scenarios' && scenariosFor(run).every((s) => s.approved !== true)) throw new Error('Approve at least one scenario first.')
      demoEngine.decide(runId, id as CheckpointKind, { approved, comment })
    }),
  subscribeRunEvents: (runId, onEvent) => {
    const run = demoEngine.run(runId)
    if (!run) return () => {}
    run.emitted.forEach(onEvent)
    return demoEngine.onEvent(runId, onEvent)
  },
}

/** Demo-only helpers for the Projects page (reset the story, load the finished sample). */
export const demoControls = {
  reset: (preset: 'finished' | 'fresh') => demoEngine.reset(preset),
  commitOf: (runId: string | undefined) => (runId ? demoEngine.commits.get(runId) : undefined),
  testedCount: (runId: string | undefined) => {
    const run = demoEngine.run(runId)
    return run ? tested(run).size : 0
  },
  isSampleApp: (url: string) => url.replace(/\/+$/, '') === d.DEMO_APP_URL,
  defaults: d.demoProjectDefaults,
  allScenarios: ALL_SCENARIOS,
}
