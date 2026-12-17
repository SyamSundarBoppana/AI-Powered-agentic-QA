/** npx tsx backend/db/export.ts <runId> [outDir]  -> writes the run as JSON files for debugging. */
import { closeDb, ensureDb } from './client';
import { exportRun } from './repo';
(async () => {
  const id = process.argv[2];
  if (!id) throw new Error('usage: tsx backend/db/export.ts <runId> [outDir]');
  await ensureDb();
  console.log('exported to', await exportRun(id, process.argv[3]));
  await closeDb();
})().catch(async (e) => { console.error(e.message); await closeDb().catch(() => {}); process.exit(1); });
