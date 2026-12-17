/** API (default port 5000) backed by Postgres. Same JSON shapes as the previous file-based dashboard API. */
import cors from 'cors';
import express, { Request, Response } from 'express';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { closeDb, ensureDb } from './db/client';
import { eventBus, listenForEvents } from './db/events';
import * as repo from './db/repo';
import { ROOT, baseUrl, loadConfig } from '../agents/common';

const PORT = Number(process.env.DASHBOARD_PORT || 5000);
const app = express();
app.use(cors());
app.use(express.json());
type Req = Request<Record<string, string>>;
const wrap = (fn: (req: Req, res: Response) => Promise<unknown>) => (req: Req, res: Response) => fn(req, res).catch((e) => res.status(500).json({ error: e.message }));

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

app.get('/api/runs/:id/:what', wrap(async (req, res) => {
  const read = READERS[req.params.what];
  if (!read) return void res.status(404).json({ error: `Unknown resource "${req.params.what}". Use one of: ${[...Object.keys(READERS), 'events', 'compare/:prevId'].join(', ')}` });
  const rid = await resolveRun(req.params.id);
  if (!rid) return void res.status(404).json({ error: `Run "${req.params.id}" not found` });
  res.json(await read(rid));
}));

app.post('/api/runs', wrap(async (req, res) => {
  const { project = 'school', from, auto = true, heal = false } = req.body || {};
  if (!/^[A-Za-z0-9_-]+$/.test(project) || (from && !/^[a-z]+$/.test(from))) return void res.status(400).json({ error: 'Invalid project/from' });
  const runId = crypto.randomUUID();
  let cfg; try { cfg = loadConfig(project); } catch (e) { return void res.status(400).json({ error: (e as Error).message }); }
  const proj = await repo.upsertProject(project, cfg as any, baseUrl(cfg), `projects/${project}/${cfg.requirementsFile}`);
  await repo.createRun({ id: runId, projectId: proj.id, fromAgent: from }); // row exists immediately so clients can subscribe to /events
  fs.mkdirSync(path.join(ROOT, 'runs', runId), { recursive: true });
  const args = ['tsx', 'orchestrator.ts', `--project=${project}`, `--run-id=${runId}`, ...(from ? [`--from=${from}`] : []), ...(auto ? ['--auto'] : []), ...(heal ? ['--heal'] : [])];
  const out = fs.openSync(path.join(ROOT, 'runs', runId, 'orchestrator.log'), 'a');
  spawn('npx', args, { cwd: ROOT, detached: true, stdio: ['ignore', out, out] }).unref();
  res.status(202).json({ runId, status: 'started', events: `/api/runs/${runId}/events`, log: `/runs/${runId}/orchestrator.log` });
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

(async () => {
  await ensureDb(); // waits for Postgres (10 x 1s), then migrates; throws an actionable error when Docker/Postgres is down
  await listenForEvents();
  app.listen(PORT, () => console.log(`API on http://localhost:${PORT} (Postgres ready)`));
})().catch(async (e) => { console.error(`\n✖ ${e.message}\n`); await closeDb().catch(() => {}); process.exit(1); });
