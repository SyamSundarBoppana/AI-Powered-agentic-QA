import { closeDb, ensureDb } from './client';
ensureDb().then(() => console.log('[db] migrations applied')).then(closeDb).catch(async (e) => { console.error(e.message); await closeDb().catch(() => {}); process.exit(1); });
