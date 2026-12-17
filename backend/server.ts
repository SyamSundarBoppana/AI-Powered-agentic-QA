/** API (default port 5000) backed by Postgres. Same JSON shapes as the previous file-based dashboard API. */
import cors from 'cors';
import express, { Request, Response } from 'express';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { closeDb, ensureDb, sql } from './db/client';
import { eventBus, listenForEvents } from './db/events';
import * as repo from './db/repo';
import { ROOT, Ticket, baseUrl, loadConfig } from '../agents/common';
import { checkLlm } from '../agents/llm';
import { jiraConfigured, sendToJira, ticketMarkdown } from '../agents/reporter';
import { assertAuthConfig, authRouter, requireAuth } from './auth';
import { projectKey, projectsRouter, runEnv } from './projects';

const PORT = Number(process.env.DASHBOARD_PORT || 5000);
const app = express();
app.use(cors({ origin: process.env.DASHBOARD_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json());
type Req = Request<Record<string, string>>;
const wrap = (fn: (req: Req, res: Response) => Promise<unknown>) => (req: Req, res: Response) => fn(req, res).catch((e) => res.status(500).json({ error: e.message }));

const fail = (res: Response, status: number, message: string) => void res.status(status).json({ error: message, message });

// ---- open endpoints ----
let llmCache: { at: number; value: Awaited<ReturnType<typeof checkLlm>> } | undefined;
app.get('/api/health', wrap(async (_req, res) => {
  const db = await sql`select 1`.then(() => ({ ok: true }), () => ({ ok: false }));
  if (!llmCache || Date.now() - llmCache.at > 5 * 60_000) llmCache = { at: Date.now(), value: await checkLlm() }; // a real (tiny) call, so cache it
  const llm = llmCache.value;
  res.status(db.ok ? 200 : 503).json({ status: db.ok && llm.ok ? 'ok' : 'degraded', db, llm: { ok: llm.ok, mode: llm.mode, model: llm.model, reason: llm.reason } });
}));
app.use('/api/auth', authRouter);

// ---- everything below needs a session ----
app.use(['/api', '/runs'], requireAuth);
app.use('/api/projects', projectsRouter);

const READERS: Record<string, (id: string) => Promise<unknown>> = {
  'app-map': repo.getAppMap, scenarios: repo.getScenarios, results: repo.getResults, analysis: repo.getAnalysis, tickets: repo.getTickets, requirements: repo.getRequirements,
};
async function resolveRun(id: string): Promise<string | undefined> {
  const rid = id === 'latest' ? await repo.latestRunId() : id;
  return rid && (await repo.runExists(rid)) ? rid : undefined;
}

app.get('/api/runs', wrap(async (_req, res) => res.json(await repo.listRuns())));

app.get('/api/runs/:id/events', wrap(async (req, res) => { // SSE: history, then live events
  const rid = await resolveRun(req.params.id);
  if (!rid) return void res.status(404).json({ error: `Run "${req.params.id}" not found` });
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  const sent = new Set<string>();
  const send = (ev: { id: string }) => { if (sent.has(ev.id)) return; sent.add(ev.id); res.write(`id: ${ev.id}\ndata: ${JSON.stringify(ev)}\n\n`); };
  const live = (ev: any) => send(ev);
  eventBus.on(`run:${rid}`, live); // subscribe first so nothing is missed between history and live
  for (const ev of await repo.listEvents(rid)) send(ev);
  const ka = setInterval(() => res.write(': keep-alive\n\n'), 15000);
  req.on('close', () => { clearInterval(ka); eventBus.off(`run:${rid}`, live); });
}));

app.get('/api/runs/:id/compare/:prevId', wrap(async (req, res) => {
  const [a, b] = [await resolveRun(req.params.id), await resolveRun(req.params.prevId)];
  if (!a || !b) return void res.status(404).json({ error: 'Run not found' });
  res.json(await repo.compareRuns(a, b));
}));

/** Checkpoints. A run that is paused shows its scenarios checkpoint as waiting, even when every scenario is already approved. */
app.get('/api/runs/:id/checkpoints', wrap(async (req, res) => {
  const rid = await resolveRun(req.params.id);
  if (!rid) return fail(res, 404, 'Run not found');
  const paused = (await repo.getRun(rid)).status === 'awaiting_approval';
  res.json((await repo.getCheckpoints(rid)).map((c) => ({ id: c.id, kind: c.name, status: paused && c.status !== 'rejected' ? 'waiting' : c.status === 'pending' ? 'approved' : c.status, title: 'Review the test scenarios', detail: 'Only approved scenarios get tests.', comment: c.comment ?? undefined })));
}));
app.post('/api/runs/:id/checkpoints/:cid', wrap(async (req, res) => {
  const rid = await resolveRun(req.params.id);
  const cp = rid ? (await repo.getCheckpoints(rid)).find((c) => c.id === req.params.cid) : undefined;
  if (!rid || !cp) return fail(res, 404, 'Checkpoint not found');
  const run = await repo.getRun(rid);
  if (run.status !== 'awaiting_approval') return fail(res, 409, 'This run is not waiting for approval');
  const approved = req.body?.approved === true;
  if (approved && !(await repo.getScenarios(rid)).scenarios.some((s) => s.approved)) return fail(res, 409, 'Approve at least one scenario first');
  await repo.decideCheckpoint(cp.id, approved, req.body?.comment);
  if (approved) { await repo.setRunStatus(rid, 'running'); launch(rid, (await repo.getProject(run.projectId))!, ['--from=generator', `--base=${rid}`, '--auto']); }
  else await repo.setRunStatus(rid, 'failed');
  res.json({ ok: true, approved });
}));

app.get('/api/runs/:id/:what', wrap(async (req, res) => {
  const read = READERS[req.params.what];
  if (!read) return void res.status(404).json({ error: `Unknown resource "${req.params.what}". Use one of: ${[...Object.keys(READERS), 'events', 'compare/:prevId'].join(', ')}` });
  const rid = await resolveRun(req.params.id);
  if (!rid) return void res.status(404).json({ error: `Run "${req.params.id}" not found` });
  res.json(await read(rid));
}));

type ProjectRow = NonNullable<Awaited<ReturnType<typeof repo.getProject>>>;
/** Start the orchestrator detached. Stored logins are passed in its environment, never on the command line. */
function launch(runId: string, proj: ProjectRow, flags: string[]) {
  fs.mkdirSync(path.join(ROOT, 'runs', runId), { recursive: true });
  const out = fs.openSync(path.join(ROOT, 'runs', runId, 'orchestrator.log'), 'a');
  spawn('npx', ['tsx', 'orchestrator.ts', `--project=${projectKey(proj)}`, `--run-id=${runId}`, ...flags], { cwd: ROOT, detached: true, stdio: ['ignore', out, out], env: { ...process.env, ...runEnv(proj) } }).unref();
  fs.closeSync(out);
}

/** Body: { project: <project id or CLI project name>, from?: <agent>, prevRunId?: <run to reuse, default the project's latest>, auto?, heal? } */
app.post('/api/runs', wrap(async (req, res) => {
  const { project = 'school', from, prevRunId, auto = true, heal = false } = req.body || {};
  if (typeof project !== 'string' || !/^[A-Za-z0-9_-]+$/.test(project) || (from && !/^[a-z]+$/.test(from))) return fail(res, 400, 'Invalid project/from');
  let proj = await repo.getProject(project);
  if (!proj) {
    let cfg; try { cfg = loadConfig(project); } catch { return fail(res, 404, `Project "${project}" not found`); }
    proj = await repo.upsertProject(project, cfg as any, baseUrl(cfg), `projects/${project}/${cfg.requirementsFile}`);
  }
  const base = from ? prevRunId ?? (await repo.latestRunId(undefined, proj.id)) : undefined;
  if (from && !(base && (await repo.runExists(base)) && (await repo.getRun(base)).projectId === proj.id)) return fail(res, 409, 'No earlier run of this project to start from');
  const runId = crypto.randomUUID();
  await repo.createRun({ id: runId, projectId: proj.id, fromAgent: from, prevRunId: base, summary: { auto: !!auto } }); // row exists immediately so clients can subscribe to /events
  launch(runId, proj, [...(from ? [`--from=${from}`, `--base=${base}`] : []), ...(auto ? ['--auto'] : []), ...(heal ? ['--heal'] : [])]);
  res.status(202).json({ runId, status: 'started', events: `/api/runs/${runId}/events`, log: `/runs/${runId}/orchestrator.log` });
}));

// ---- tickets: nothing reaches Jira until someone calls /send ----
app.post('/api/tickets/:id/send', wrap(async (req, res) => {
  const row = await repo.getTicketRow(req.params.id);
  if (!row?.runId) return fail(res, 404, 'Ticket not found');
  if (!jiraConfigured()) return fail(res, 409, 'Jira is not configured: set JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN and JIRA_PROJECT_KEY in .env');
  let sent; try { sent = await sendToJira(row.draft as Ticket, row.runId, await repo.getResults(row.runId)); } catch (e) { return fail(res, 502, (e as Error).message); }
  await repo.saveSentTicket(row.id, sent);
  res.json({ ...sent, id: row.id, status: sent.action === 'commented' ? 'commented' : 'sent' });
}));
app.get('/api/tickets/:id/markdown', wrap(async (req, res) => {
  const row = await repo.getTicketRow(req.params.id);
  if (!row) return fail(res, 404, 'Ticket not found');
  res.type('text/markdown').attachment(`ticket-${row.id.slice(0, 8)}.md`).send(ticketMarkdown(row.draft as Ticket));
}));

app.post('/api/scenarios/:id/approve', wrap(async (req, res) => {
  const rid = await resolveRun(String(req.body?.runId || req.query.runId || 'latest'));
  if (!rid) return void res.status(404).json({ error: 'Run not found' });
  const row = await repo.approveScenario(rid, req.params.id, req.body?.approved !== false, req.body?.comment);
  if (!row) return void res.status(404).json({ error: `Scenario ${req.params.id} not found in run ${rid}` });
  res.json((await repo.getScenarios(rid)).scenarios.find((s) => s.id === req.params.id));
}));

// evidence files stay on disk; the DB only stores relative paths
app.use('/runs/:id/evidence', async (req, res, next) => {
  const rid = await resolveRun(req.params.id).catch(() => undefined);
  if (!rid) return next();
  express.static(path.join(await repo.runFolder(rid), 'evidence'))(req, res, next);
});
app.get('/runs/:id/orchestrator.log', async (req, res) => {
  const rid = await resolveRun(req.params.id).catch(() => undefined);
  const f = rid && path.join(await repo.runFolder(rid), 'orchestrator.log');
  f && fs.existsSync(f) ? res.type('text/plain').sendFile(f) : res.status(404).end();
});

app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: express.NextFunction) => {
  const status = err.status ?? (err.name === 'MulterError' ? 400 : 500);
  if (status >= 500) console.error(err);
  fail(res, status, status >= 500 ? 'Internal server error' : err.message);
});

(async () => {
  assertAuthConfig();
  await ensureDb(); // waits for Postgres (10 x 1s), then migrates; throws an actionable error when Docker/Postgres is down
  await listenForEvents();
  app.listen(PORT, () => console.log(`API on http://localhost:${PORT} (Postgres ready)`));
})().catch(async (e) => { console.error(`\n✖ ${e.message}\n`); await closeDb().catch(() => {}); process.exit(1); });
