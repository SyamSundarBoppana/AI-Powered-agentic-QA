/** All persistence goes through here. Agents' outputs (runs/<id>/*.json) are written to Postgres per agent, in one transaction. */
import { and, asc, desc, eq, inArray, isNull, sql as dsql } from 'drizzle-orm';
import fs from 'node:fs';
import path from 'node:path';
import type { AnalysisItem, AppMap, Result, Scenario, ScenariosFile, Ticket } from '../../agents/common';
import type { CompareResponse } from '../../shared/types';
import { db, Tx } from './client';
import * as t from './schema';

const ROOT = path.resolve(__dirname, '..', '..');
export const runsRoot = () => path.join(ROOT, 'runs');
const readJ = <T = any>(dir: string, f: string): T | undefined => {
  const p = path.join(dir, f);
  return f && fs.existsSync(p) && fs.statSync(p).isFile() ? (JSON.parse(fs.readFileSync(p, 'utf8')) as T) : undefined;
};
const codeNum = (c: string) => Number(c.replace(/\D/g, '')) || 0;
const TICKET_STATUS = { drafted: 'draft', created: 'sent', commented: 'commented' } as const;

// ------------------------------------------------------------------ projects & runs
export async function upsertProject(name: string, cfg: Record<string, any>, url: string, requirementsSource?: string) {
  const [row] = await db.insert(t.projects).values({ name, url, config: cfg, requirementsSource, requirementsType: 'md' })
    .onConflictDoUpdate({ target: t.projects.name, set: { url, config: cfg, requirementsSource } }).returning();
  return row;
}

export const listProjects = () => db.select().from(t.projects).orderBy(desc(t.projects.createdAt));
export async function getProject(id: string) {
  return /^[0-9a-f-]{36}$/i.test(id) ? (await db.select().from(t.projects).where(eq(t.projects.id, id)))[0] : undefined;
}
export const getProjectByName = async (name: string) => (await db.select().from(t.projects).where(eq(t.projects.name, name)))[0];
export const insertProject = async (v: typeof t.projects.$inferInsert) => (await db.insert(t.projects).values(v).returning())[0];

export async function createRun(o: { id?: string; projectId: string; fromAgent?: string; prevRunId?: string | null; summary?: object }) {
  const [row] = await db.insert(t.runs).values({ id: o.id, projectId: o.projectId, fromAgent: o.fromAgent ?? null, prevRunId: o.prevRunId ?? null, status: 'running', summary: o.summary ?? {} })
    .onConflictDoUpdate({ target: t.runs.id, set: { fromAgent: o.fromAgent ?? null, prevRunId: o.prevRunId ?? null } }).returning(); // the API may have pre-created the row
  return row;
}
export async function mergeSummary(runId: string, patch: object, tx: Tx | typeof db = db) {
  await tx.update(t.runs).set({ summary: dsql`${t.runs.summary} || ${JSON.stringify(patch)}::jsonb` }).where(eq(t.runs.id, runId));
}
export async function setRunStatus(runId: string, status: 'running' | 'awaiting_approval' | 'done' | 'failed', patch?: object) {
  await db.update(t.runs).set({ status, finishedAt: status === 'running' ? null : new Date() }).where(eq(t.runs.id, runId));
  if (patch) await mergeSummary(runId, patch);
}
export async function runFolder(runId: string): Promise<string> {
  const [r] = await db.select({ s: t.runs.summary }).from(t.runs).where(eq(t.runs.id, runId));
  return path.join(runsRoot(), (r?.s as any)?.folder || runId);
}
export async function runExists(runId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(runId)) return false;
  return (await db.select({ id: t.runs.id }).from(t.runs).where(eq(t.runs.id, runId))).length > 0;
}
export async function getRun(id: string) { return (await db.select().from(t.runs).where(eq(t.runs.id, id)))[0]; }
export async function latestRunId(excludeId?: string, projectId?: string): Promise<string | undefined> {
  const rows = await db.select({ id: t.runs.id, s: t.runs.summary }).from(t.runs).where(projectId ? eq(t.runs.projectId, projectId) : undefined).orderBy(desc(t.runs.startedAt)).limit(10);
  return rows.find((r) => r.id !== excludeId && !(r.s as any)?.sample)?.id;
}

// ------------------------------------------------------------------ write side
export type AgentName = 'setup' | 'requirements' | 'explorer' | 'planner' | 'generator' | 'executor' | 'analyst' | 'reporter' | 'healer';

/** Persist one agent's outputs (read from `dir`) for a run, atomically. */
export async function persistAgent(agent: AgentName, runId: string, dir: string, opts: { auto?: boolean } = {}) {
  await db.transaction(async (tx) => {
    const [run] = await tx.select().from(t.runs).where(eq(t.runs.id, runId));
    if (!run) throw new Error(`run ${runId} not found`);
    const reqByCode = async () => new Map((await tx.select().from(t.requirements).where(eq(t.requirements.runId, runId))).map((r) => [r.code, r]));

    if (agent === 'requirements') {
      const f = readJ(dir, 'requirements.json');
      if (!f) return;
      await tx.delete(t.requirements).where(eq(t.requirements.runId, runId));
      if (f.features.length) await tx.insert(t.requirements).values(f.features.map((x: any) => ({ projectId: run.projectId, runId, code: x.id, title: x.title, expected: x.expectedBehaviours })));
    }

    if (agent === 'explorer') {
      const m = readJ<AppMap>(dir, 'app-map.json');
      if (!m) return;
      await tx.delete(t.apiCalls).where(eq(t.apiCalls.runId, runId));
      await tx.delete(t.screens).where(eq(t.screens.runId, runId));
      await tx.delete(t.journeys).where(eq(t.journeys.runId, runId));
      const screenIds = new Map<string, string>();
      for (const [i, s] of m.screens.entries()) {
        const [row] = await tx.insert(t.screens).values({ runId, url: s.url, title: s.title, fields: s.fields, buttons: s.buttons, ord: i, meta: { links: s.links, hasFileInput: s.hasFileInput } }).returning({ id: t.screens.id });
        screenIds.set(s.url, row.id);
      }
      if (m.apiCalls.length) await tx.insert(t.apiCalls).values(m.apiCalls.map((a, i) => ({ runId, screenId: (a.screen && screenIds.get(a.screen)) || null, method: a.method, path: a.path, status: a.status, request: a.requestBody ?? null, responseShape: a.responseShape ?? null, ord: i, meta: { asUser: a.asUser } })));
      if (m.journeys.length) await tx.insert(t.journeys).values(m.journeys.map((j, i) => ({ runId, name: j.name, steps: j.steps, ord: i })));
      await mergeSummary(runId, { appMap: { baseUrl: m.baseUrl, exploredAt: m.exploredAt, transitions: m.transitions, featureCoverage: m.featureCoverage, stats: m.stats } }, tx);
      for (const c of m.featureCoverage) await tx.update(t.requirements).set({ found: c.status === 'found' }).where(and(eq(t.requirements.runId, runId), eq(t.requirements.code, c.featureId)));
    }

    if (agent === 'planner') {
      const f = readJ<ScenariosFile>(dir, 'scenarios.json');
      if (!f) return;
      const reqs = await reqByCode();
      await tx.delete(t.scenarios).where(eq(t.scenarios.runId, runId));
      if (f.scenarios.length) await tx.insert(t.scenarios).values(f.scenarios.map((s) => ({
        runId, requirementId: reqs.get(s.requirementId)?.id ?? null, code: s.id, title: s.title, type: s.type, steps: s.steps, expected: s.expected, approved: s.approved,
        meta: { layer: s.layer, kind: s.kind, requirementCode: s.requirementId },
      })));
      const allApproved = f.scenarios.length > 0 && f.scenarios.every((s) => s.approved);
      const existing = await tx.select().from(t.checkpoints).where(and(eq(t.checkpoints.runId, runId), eq(t.checkpoints.name, 'scenarios')));
      if (!existing.length) await tx.insert(t.checkpoints).values({ runId, name: 'scenarios', status: allApproved ? 'approved' : 'pending', decidedAt: allApproved ? new Date() : null, comment: allApproved ? (opts.auto ? 'auto-approved (--auto)' : null) : null });
    }

    if (agent === 'executor') {
      const rs = readJ<Result[]>(dir, 'results.json');
      if (!rs) return;
      const sc = new Map((await tx.select().from(t.scenarios).where(eq(t.scenarios.runId, runId))).map((s) => [s.code, s.id]));
      await tx.delete(t.results).where(eq(t.results.runId, runId));
      if (rs.length) await tx.insert(t.results).values(rs.map((r) => ({
        runId, scenarioId: sc.get(r.scenarioId) ?? null, layer: r.layer, status: r.status, error: r.error, durationMs: r.durationMs, flaky: r.status === 'flaky',
        startedAt: new Date(r.startedAt), retries: r.retries ?? 0, evidence: r.evidence,
        request: readJ(dir, r.evidence.network ?? '') ?? null, response: null, console: readJ(dir, r.evidence.console ?? '') ?? null,
      })));
    }

    if (agent === 'analyst') {
      const items = readJ<AnalysisItem[]>(dir, 'analysis.json');
      if (!items) return;
      const rows = await tx.select({ id: t.results.id, code: t.scenarios.code, layer: t.results.layer }).from(t.results).leftJoin(t.scenarios, eq(t.results.scenarioId, t.scenarios.id)).where(eq(t.results.runId, runId));
      const ids = rows.map((r) => r.id);
      if (ids.length) await tx.delete(t.analyses).where(inArray(t.analyses.resultId, ids));
      const byKey = new Map(rows.map((r) => [`${r.code}|${r.layer}`, r.id]));
      const values = items.flatMap((a) => {
        const resultId = byKey.get(`${a.scenarioId}|${a.layer}`);
        if (!resultId) return [];
        const { logLines, ...ev } = a.evidence;
        return [{ resultId, category: a.category, confidence: a.confidence, explanation: a.explanation, logLines, needsReview: a.category === 'needs_review',
          detail: { rule: a.rule, ruleCategory: a.ruleCategory, signature: a.signature, evidence: ev } }];
      });
      if (values.length) await tx.insert(t.analyses).values(values);
    }

    if (agent === 'reporter') {
      const ts = readJ<Ticket[]>(dir, 'tickets.json');
      if (!ts) return;
      const rows = await tx.select({ aid: t.analyses.id, cat: t.analyses.category, code: t.scenarios.code }).from(t.analyses)
        .innerJoin(t.results, eq(t.analyses.resultId, t.results.id)).leftJoin(t.scenarios, eq(t.results.scenarioId, t.scenarios.id)).where(eq(t.results.runId, runId));
      await tx.delete(t.tickets).where(eq(t.tickets.runId, runId));
      if (ts.length) await tx.insert(t.tickets).values(ts.map((x) => ({
        runId, analysisId: rows.find((r) => r.cat === x.category && x.scenarioIds.includes(r.code ?? ''))?.aid ?? null,
        jiraKey: x.key ?? null, url: x.url ?? null, status: TICKET_STATUS[x.action], draft: x,
      })));
    }
  });
}

/** Mirror runs/<id>/llm-usage.json into llm_usage (only entries not stored yet). */
export async function syncUsage(runId: string, dir: string) {
  const all = readJ<any[]>(dir, 'llm-usage.json') ?? [];
  const [{ n }] = await db.select({ n: dsql<number>`count(*)::int` }).from(t.llmUsage).where(eq(t.llmUsage.runId, runId));
  const fresh = all.slice(n);
  if (fresh.length) await db.insert(t.llmUsage).values(fresh.map((u) => ({ runId, agent: u.task, model: u.model, inputTokens: u.inputTokens, outputTokens: u.outputTokens, ts: new Date(u.at) })));
}

export async function approveScenario(runId: string, code: string, approved = true, comment?: string) {
  const [row] = await db.update(t.scenarios).set({ approved, ...(comment !== undefined ? { comment, edited: true } : {}) })
    .where(and(eq(t.scenarios.runId, runId), eq(t.scenarios.code, code))).returning();
  if (!row) return undefined;
  const all = await db.select({ a: t.scenarios.approved }).from(t.scenarios).where(eq(t.scenarios.runId, runId));
  const done = all.length > 0 && all.every((s) => s.a);
  await db.update(t.checkpoints).set(done ? { status: 'approved', decidedAt: new Date() } : { status: 'pending', decidedAt: null })
    .where(and(eq(t.checkpoints.runId, runId), eq(t.checkpoints.name, 'scenarios')));
  return row;
}

export async function getCheckpoints(runId: string) {
  return db.select().from(t.checkpoints).where(eq(t.checkpoints.runId, runId)).orderBy(asc(t.checkpoints.createdAt));
}
export async function decideCheckpoint(id: string, approved: boolean, comment?: string) {
  await db.update(t.checkpoints).set({ status: approved ? 'approved' : 'rejected', comment: comment ?? null, decidedAt: new Date() }).where(eq(t.checkpoints.id, id));
}
export async function getTicketRow(id: string) {
  return /^[0-9a-f-]{36}$/i.test(id) ? (await db.select().from(t.tickets).where(eq(t.tickets.id, id)))[0] : undefined;
}
export async function saveSentTicket(id: string, ticket: Ticket) {
  await db.update(t.tickets).set({ jiraKey: ticket.key ?? null, url: ticket.url ?? null, status: TICKET_STATUS[ticket.action], draft: ticket }).where(eq(t.tickets.id, id));
}

// ------------------------------------------------------------------ read side (same JSON shapes as the file-based API)
export async function getRequirements(runId: string) {
  const rows = await db.select().from(t.requirements).where(eq(t.requirements.runId, runId)).orderBy(asc(t.requirements.code));
  return { features: rows.map((r) => ({ id: r.code ?? r.id, title: r.title, expectedBehaviours: r.expected as string[] })) };
}

export async function getAppMap(runId: string): Promise<AppMap> {
  const [run] = await db.select().from(t.runs).where(eq(t.runs.id, runId));
  const screens = await db.select().from(t.screens).where(eq(t.screens.runId, runId)).orderBy(asc(t.screens.ord));
  const calls = await db.select().from(t.apiCalls).where(eq(t.apiCalls.runId, runId)).orderBy(asc(t.apiCalls.ord));
  const js = await db.select().from(t.journeys).where(eq(t.journeys.runId, runId)).orderBy(asc(t.journeys.ord));
  const urlOf = new Map(screens.map((s) => [s.id, s.url]));
  const meta = ((run?.summary as any)?.appMap ?? {}) as Partial<AppMap>;
  return {
    baseUrl: meta.baseUrl ?? '', exploredAt: meta.exploredAt ?? '',
    screens: screens.map((s) => ({ url: s.url, title: s.title, fields: s.fields as any, buttons: s.buttons as any, links: (s.meta as any).links ?? [], hasFileInput: !!(s.meta as any).hasFileInput })),
    apiCalls: calls.map((c) => ({ method: c.method, path: c.path, status: c.status, requestBody: c.request ?? undefined, responseShape: c.responseShape ?? undefined, asUser: (c.meta as any).asUser, screen: c.screenId ? urlOf.get(c.screenId) : undefined })),
    transitions: meta.transitions ?? [], journeys: js.map((j) => ({ name: j.name, steps: j.steps as string[] })),
    featureCoverage: meta.featureCoverage ?? [], stats: meta.stats ?? { pagesVisited: screens.length, durationMs: 0, stoppedBy: '' },
  };
}

export async function getScenarios(runId: string): Promise<ScenariosFile> {
  const rows = (await db.select().from(t.scenarios).where(eq(t.scenarios.runId, runId))).sort((a, b) => codeNum(a.code) - codeNum(b.code));
  const reqs = await db.select().from(t.requirements).where(eq(t.requirements.runId, runId)).orderBy(asc(t.requirements.code));
  const scenarios: Scenario[] = rows.map((s) => ({ id: s.code, title: s.title, type: s.type, layer: (s.meta as any).layer ?? 'ui', steps: s.steps as string[], expected: s.expected, requirementId: (s.meta as any).requirementCode ?? '', kind: (s.meta as any).kind, approved: s.approved, ...(s.comment ? { comment: s.comment } : {}) }));
  return { scenarios, coverage: reqs.map((r) => { const ids = scenarios.filter((s) => s.requirementId === r.code).map((s) => s.id); return { requirementId: r.code ?? r.id, title: r.title, scenarioIds: ids, covered: ids.length > 0 }; }) };
}

export async function getResults(runId: string): Promise<Result[]> {
  const rows = await db.select({ r: t.results, code: t.scenarios.code, title: t.scenarios.title }).from(t.results).leftJoin(t.scenarios, eq(t.results.scenarioId, t.scenarios.id)).where(eq(t.results.runId, runId));
  return rows.sort((a, b) => codeNum(a.code ?? '') - codeNum(b.code ?? '') || a.r.layer.localeCompare(b.r.layer)).map(({ r, code, title }) => ({
    scenarioId: code ?? '?', title: title ?? '', layer: r.layer, status: r.status, error: r.error, durationMs: r.durationMs, startedAt: r.startedAt.toISOString(), retries: r.retries, evidence: r.evidence as Result['evidence'],
  }));
}

export async function getAnalysis(runId: string): Promise<AnalysisItem[]> {
  const rows = await db.select({ a: t.analyses, r: t.results, code: t.scenarios.code, title: t.scenarios.title }).from(t.analyses)
    .innerJoin(t.results, eq(t.analyses.resultId, t.results.id)).leftJoin(t.scenarios, eq(t.results.scenarioId, t.scenarios.id)).where(eq(t.results.runId, runId));
  return rows.sort((x, y) => codeNum(x.code ?? '') - codeNum(y.code ?? '') || x.r.layer.localeCompare(y.r.layer)).map(({ a, r, code, title }) => {
    const d = a.detail as any;
    return { scenarioId: code ?? '?', title: title ?? '', layer: r.layer, category: a.category, ruleCategory: d.ruleCategory ?? 'unknown', confidence: a.confidence, explanation: a.explanation, rule: d.rule ?? '', signature: d.signature ?? '',
      evidence: { error: r.error, logLines: a.logLines as string[], ...d.evidence } };
  });
}

/** `id` and `status` (draft|sent|commented) are added to the stored ticket so clients can send it. */
export async function getTickets(runId: string): Promise<(Ticket & { id: string; status: string })[]> {
  const rows = await db.select().from(t.tickets).where(eq(t.tickets.runId, runId)).orderBy(asc(t.tickets.createdAt));
  return rows.map((r) => ({ ...(r.draft as Ticket), id: r.id, status: r.status }));
}

export async function listRuns() {
  const runs = await db.select().from(t.runs).orderBy(desc(t.runs.startedAt));
  const names = new Map((await listProjects()).map((p) => [p.id, p.name]));
  const out = [];
  for (const run of runs) {
    const res = await db.select({ s: t.results.status, id: t.results.id }).from(t.results).where(eq(t.results.runId, run.id));
    const an = await db.select({ c: t.analyses.category }).from(t.analyses).innerJoin(t.results, eq(t.analyses.resultId, t.results.id)).where(eq(t.results.runId, run.id));
    const [{ n: nt }] = await db.select({ n: dsql<number>`count(*)::int` }).from(t.tickets).where(eq(t.tickets.runId, run.id));
    const [{ n: ns }] = await db.select({ n: dsql<number>`count(*)::int` }).from(t.screens).where(eq(t.screens.runId, run.id));
    const [{ n: nsc }] = await db.select({ n: dsql<number>`count(*)::int` }).from(t.scenarios).where(eq(t.scenarios.runId, run.id));
    const [{ n: tok }] = await db.select({ n: dsql<number>`coalesce(sum(input_tokens + output_tokens), 0)::int` }).from(t.llmUsage).where(eq(t.llmUsage.runId, run.id));
    const byCategory: Record<string, number> = {};
    for (const a of an) byCategory[a.c] = (byCategory[a.c] || 0) + 1;
    const n = (s: string) => res.filter((r) => r.s === s).length;
    out.push({ id: run.id, total: res.length, passed: n('passed'), failed: n('failed'), flaky: n('flaky'), byCategory, tickets: nt, hasMap: ns > 0,
      status: run.status, projectId: run.projectId, fromAgent: run.fromAgent, prevRunId: run.prevRunId, startedAt: run.startedAt, finishedAt: run.finishedAt,
      projectName: names.get(run.projectId), auto: (run.summary as any)?.auto as boolean | undefined, screens: ns, scenarios: nsc, tokens: tok });
  }
  return out;
}

export async function listEvents(runId: string) {
  return db.select().from(t.agentEvents).where(eq(t.agentEvents.runId, runId)).orderBy(asc(t.agentEvents.ts));
}

export async function compareRuns(runId: string, prevId: string): Promise<CompareResponse> {
  const [cur, prev] = [await getResults(runId), await getResults(prevId)];
  const key = (r: Result) => `${r.scenarioId}|${r.layer}`;
  const before = new Map(prev.map((r) => [key(r), r.status]));
  const entry = (r: Result) => ({ scenarioId: r.scenarioId, layer: r.layer, title: r.title, status: r.status, prevStatus: before.get(key(r)) ?? null });
  const failedNow = (r: Result) => r.status === 'failed';
  return {
    newFailures: cur.filter((r) => failedNow(r) && before.get(key(r)) !== 'failed').map(entry),
    fixed: cur.filter((r) => r.status === 'passed' && before.get(key(r)) === 'failed').map(entry),
    stillFailing: cur.filter((r) => failedNow(r) && before.get(key(r)) === 'failed').map(entry),
    flaky: cur.filter((r) => r.status === 'flaky').map(entry),
  };
}

/** Debug helper: write a run's DB state back to runs/<id>/*.json (default folder: runs/<id>-export). */
export async function exportRun(runId: string, dir?: string) {
  const out = dir ?? path.join(runsRoot(), `${runId}-export`);
  fs.mkdirSync(out, { recursive: true });
  const w = (f: string, d: unknown) => fs.writeFileSync(path.join(out, f), JSON.stringify(d, null, 2));
  w('requirements.json', await getRequirements(runId));
  w('app-map.json', await getAppMap(runId));
  w('scenarios.json', await getScenarios(runId));
  w('results.json', await getResults(runId));
  w('analysis.json', await getAnalysis(runId));
  w('tickets.json', (await getTickets(runId)).map(({ id, status, ...x }) => x));
  const u = await db.select().from(t.llmUsage).where(eq(t.llmUsage.runId, runId)).orderBy(asc(t.llmUsage.ts));
  w('llm-usage.json', u.map((x) => ({ at: x.ts.toISOString(), task: x.agent, model: x.model, inputTokens: x.inputTokens, outputTokens: x.outputTokens, offline: x.model === 'offline-heuristic' })));
  return out;
}
