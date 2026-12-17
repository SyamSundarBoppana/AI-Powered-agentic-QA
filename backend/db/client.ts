import dotenv from 'dotenv';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import path from 'node:path';
import postgres from 'postgres';
import * as schema from './schema';

dotenv.config({ quiet: true });

export const DATABASE_URL = process.env.DATABASE_URL || 'postgres://qa:qa@localhost:5433/agentic_qa';
export const sql = postgres(DATABASE_URL, { max: 8, onnotice: () => {}, connect_timeout: 5 });
export const db = drizzle(sql, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const where = () => { try { const u = new URL(DATABASE_URL); return `${u.hostname}:${u.port || 5432}`; } catch { return 'DATABASE_URL'; } };

/** Wait for Postgres (10 tries, 1s apart), then run migrations. Throws an actionable error if the DB never comes up. */
export async function ensureDb(): Promise<void> {
  let last: unknown;
  for (let i = 1; i <= 10; i++) {
    try { await sql`select 1`; last = undefined; break; } catch (e) {
      last = e;
      if (i === 1) console.log(`[db] waiting for Postgres at ${where()} ...`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  if (last) {
    throw new Error(`Cannot reach Postgres at ${where()} after 10 attempts (${(last as Error).message || (last as any).code}).\n` +
      `  -> Is Docker running? Start the database with:  npm run db:up\n  -> Check DATABASE_URL (and DB_PORT) in .env`);
  }
  await migrate(db, { migrationsFolder: path.resolve(__dirname, 'migrations') });
}
export const closeDb = () => sql.end({ timeout: 5 });
