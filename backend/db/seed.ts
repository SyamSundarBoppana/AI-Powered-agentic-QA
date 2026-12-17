/** Load runs/sample/*.json into Postgres as a "sample" run (idempotent). */
import path from 'node:path';
import { closeDb, db, ensureDb } from './client';
import { createRun, persistAgent, syncUsage, upsertProject } from './repo';
import { runs } from './schema';
import { sql } from 'drizzle-orm';

export async function seed() {
  const dir = path.resolve(__dirname, '..', '..', 'runs', 'sample');
  const cfg = require('../../projects/school/config.json');
  const project = await upsertProject('school', cfg, cfg.defaultBaseUrl, 'projects/school/requirements.md');
  await db.delete(runs).where(sql`${runs.summary}->>'sample' = 'true'`);
  const run = await createRun({ projectId: project.id, summary: { sample: true, folder: 'sample' } });
  for (const a of ['requirements', 'explorer', 'planner', 'executor', 'analyst', 'reporter'] as const) await persistAgent(a, run.id, dir);
  await syncUsage(run.id, dir);
  await db.update(runs).set({ status: 'done', finishedAt: new Date() }).where(sql`${runs.id} = ${run.id}`);
  console.log(`[db] seeded sample run ${run.id} from runs/sample/`);
  return run.id;
}

if (require.main === module) {
  ensureDb().then(seed).then(closeDb).catch(async (e) => { console.error(e.message); await closeDb().catch(() => {}); process.exit(1); });
}
