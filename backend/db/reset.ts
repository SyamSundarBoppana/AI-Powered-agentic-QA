/** Drop everything, re-apply migrations, re-seed. */
import { closeDb, ensureDb, sql } from './client';
import { seed } from './seed';

(async () => {
  await ensureDb(); // waits for the DB (and migrates, which the drop below then undoes)
  await sql`drop schema if exists public cascade`;
  await sql`drop schema if exists drizzle cascade`;
  await sql`create schema public`;
  await ensureDb();
  console.log('[db] schema dropped and re-migrated');
  await seed();
  await closeDb();
})().catch(async (e) => { console.error(e.message); await closeDb().catch(() => {}); process.exit(1); });
