import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AgentCtx, AnalysisItem, ROOT, Ticket, Result, baseUrl, exists, latestRunId as latestRunIdFiles, loadConfig, log, readJson, runDir } from './agents/common';
import { closeDb, ensureDb } from './backend/db/client';
import { emitEvent } from './backend/db/events';
import * as repo from './backend/db/repo';

const ORDER = ['setup', 'requirements', 'explorer', 'planner', 'generator', 'executor', 'analyst', 'reporter'] as const;
const OUTPUTS: Record<string, string[]> = {
  setup: ['setup.json'], requirements: ['requirements.json'], explorer: ['app-map.json'], planner: ['scenarios.json'],
  generator: [], executor: ['results.json', 'server.log', 'playwright-report.json'], analyst: ['analysis.json'], reporter: ['tickets.json'],
};

function parseArgs() {
  const a: Record<string, string | boolean> = {};
  for (const x of process.argv.slice(2)) { const m = /^--([^=]+)(?:=(.*))?$/.exec(x); if (m) a[m[1]] = m[2] ?? true; }
  return a;
}

async function main() {
  const args = parseArgs();
  const project = String(args.project || 'school');
  const from = args.from ? String(args.from) : undefined;
  const heal = !!args.heal, auto = !!args.auto, useDb = !args['no-db'];
  if (from && !(ORDER as readonly string[]).includes(from)) throw new Error(`Unknown agent "${from}". Choose one of: ${ORDER.join(', ')}`);

  const runId = String(args['run-id'] || crypto.randomUUID());
  fs.mkdirSync(runDir(runId), { recursive: true });
  const ctx: AgentCtx = { project, runId, auto };
  const cfg = loadConfig(project);

  if (useDb) await ensureDb(); // waits for Postgres, migrates; clear error if Docker/Postgres is down
  const onboarded = useDb ? await repo.getProject(project) : undefined; // --project=<id> of a project created in the portal
  const proj = onboarded ?? (useDb ? await repo.upsertProject(project, cfg as any, baseUrl(cfg), `projects/${project}/${cfg.requirementsFile}`) : undefined);

  // --from: carry forward earlier agents' outputs from the previous run (DB is the source of truth when available)
  let start = 0, baseId: string | undefined;
  if (from) {
    baseId = args.base ? String(args.base) : useDb ? await repo.latestRunId(runId, proj!.id) : latestRunIdFiles(runId);
    if (!baseId) throw new Error('--from needs a previous run but none exists. Run the full pipeline first (npm run qa).');
    start = ORDER.indexOf(from as (typeof ORDER)[number]);
    const baseDir = useDb ? await repo.runFolder(baseId) : runDir(baseId);
    let exportDir: string | undefined;
    if (useDb) exportDir = await repo.exportRun(baseId, path.join(baseDir, '.db-export')); // reflects approvals made after the run
    for (const agent of ORDER.slice(0, start)) for (const f of OUTPUTS[agent]) {
      if (agent === 'setup') continue; // setup is cheap and must reflect the live target, so it always re-runs
      const src = [exportDir && path.join(exportDir, f), path.join(baseDir, f)].find((p) => p && fs.existsSync(p));
      if (src) { if (src !== path.join(runDir(runId), f)) fs.copyFileSync(src, path.join(runDir(runId), f)); }
      else if (OUTPUTS[agent].length && f.endsWith('.json') && f !== 'playwright-report.json') throw new Error(`Cannot start from ${from}: run ${baseId} has no ${f}`);
    }
    if (exportDir) fs.rmSync(exportDir, { recursive: true, force: true });
    log('orchestrator', `reusing outputs of run ${baseId} for agents before ${from}`);
  }
  const todo = ORDER.filter((a, i) => a === 'setup' || i >= start);

  const resuming = baseId === runId; // same run continues after an approval: its rows already exist
  if (useDb && resuming) await repo.setRunStatus(runId, 'running');
  if (useDb && !resuming) {
    await repo.createRun({ id: runId, projectId: proj!.id, fromAgent: from, prevRunId: baseId, summary: { auto } });
    if (from) { // mirror the carried-over outputs into this run's rows
      const carriedAuto = exists(runId, 'scenarios.json') ? readJson(runId, 'scenarios.json').scenarios.every((s: any) => s.approved) : false;
      for (const agent of ORDER.slice(0, start)) await repo.persistAgent(agent, runId, runDir(runId), { auto: carriedAuto });
    }
  }

  try { // runs/latest -> this run (best effort; symlinks may be restricted on Windows)
    const latest = path.join(ROOT, 'runs', 'latest');
    fs.rmSync(latest, { recursive: true, force: true });
    fs.symlinkSync(runDir(runId), latest, 'dir');
  } catch { /* ignore */ }

  // agent console lines -> agent_events (inserted, NOTIFYed, streamed over SSE)
  let queue: Promise<unknown> = Promise.resolve();
  let current = 'orchestrator';
  const ev = (agent: string, status: 'started' | 'info' | 'done' | 'failed', msg = '') => { if (useDb) queue = queue.then(() => emitEvent(runId, agent, status, msg)).catch(() => {}); return queue; };
  if (resuming && from === 'generator') ev('planner', 'done', 'Scenarios approved'); // a run cut off later is resumed the same way, without this message
  const origLog = console.log;
  console.log = (...a: unknown[]) => { origLog(...a); const line = a.join(' ').replace(/\u001b\[[0-9;]*m/g, ''); if (/^\[[a-z]+\]/.test(line)) ev(current, 'info', line.replace(/^\[[a-z]+\]\s*/, '')); };

  console.log(`\n== run ${runId} | project=${project} | agents: ${todo.join(' > ')}${heal ? ' > healer' : ''} ==`);
  for (const name of [...todo, ...(heal ? ['healer'] : [])]) {
    current = name;
    origLog(`\n--- ${name} ---`);
    await ev(name, 'started');
    try {
      const mod = await import(`./agents/${name}`);
      await mod.run(ctx);
      await queue;
      if (useDb) { await repo.persistAgent(name as repo.AgentName, runId, runDir(runId), { auto }); await repo.syncUsage(runId, runDir(runId)); }
      await ev(name, 'done');
    } catch (e) {
      console.error(`\n✖ ${name} failed: ${(e as Error).message}`);
      await ev(name, 'failed', (e as Error).message.slice(0, 1000));
      await queue;
      if (useDb) { await repo.setRunStatus(runId, 'failed'); await closeDb(); }
      process.exit(1);
    }
    if (name === 'planner' && !auto && useDb) {
      const sc = readJson(runId, 'scenarios.json').scenarios as { approved: boolean }[];
      if (!sc.some((s) => s.approved)) {
        await repo.setRunStatus(runId, 'awaiting_approval');
        await ev('planner', 'info', 'Waiting for scenario approval (checkpoint "scenarios")');
        await queue;
        origLog(`\n⏸ Run ${runId} is awaiting scenario approval. Approve via POST /api/scenarios/:id/approve, then POST /api/runs {"from":"generator"}.`);
        await closeDb();
        return;
      }
    }
  }
  console.log = origLog;

  // ---- summary ----
  const results: Result[] = exists(runId, 'results.json') ? readJson(runId, 'results.json') : [];
  const analysis: AnalysisItem[] = exists(runId, 'analysis.json') ? readJson(runId, 'analysis.json') : [];
  const tickets: Ticket[] = exists(runId, 'tickets.json') ? readJson(runId, 'tickets.json') : [];
  const usage: any[] = exists(runId, 'llm-usage.json') ? readJson(runId, 'llm-usage.json') : [];
  const count = (s: Result['status']) => results.filter((r) => r.status === s).length;
  const byCat: Record<string, number> = {};
  for (const a of analysis) byCat[a.category] = (byCat[a.category] || 0) + 1;
  const tokens = usage.reduce((n, u) => n + u.inputTokens + u.outputTokens, 0);
  console.log(`\n================ SUMMARY (run ${runId}) ================`);
  if (results.length) console.log(`Tests:   ${count('passed')} passed, ${count('failed')} failed, ${count('flaky')} flaky (of ${results.length})`);
  if (analysis.length) console.log(`Failures by category: ${Object.entries(byCat).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  console.log(`Tickets: ${tickets.filter((t) => t.action === 'created').length} created in Jira, ${tickets.filter((t) => t.action === 'commented').length} commented, ${tickets.filter((t) => t.action === 'drafted').length} local drafts`);
  for (const t of tickets) console.log(`   - ${t.key ?? 'DRAFT'} [${t.severity}] ${t.title}`);
  console.log(`LLM:     ${tokens} tokens in ${usage.length} call(s)${usage.some((u) => u.offline) ? ' (offline heuristic mode: no model was called)' : ''}`);
  console.log(`Output:  runs/${runId}/${useDb ? '  (+ Postgres)' : ''}`);
  if (useDb) {
    await repo.setRunStatus(runId, 'done', { final: { passed: count('passed'), failed: count('failed'), flaky: count('flaky'), byCategory: byCat, tickets: tickets.length, tokens } });
    await closeDb();
  }
}
main().catch(async (e) => { console.error(`✖ ${e.message}`); await closeDb().catch(() => {}); process.exit(1); });
