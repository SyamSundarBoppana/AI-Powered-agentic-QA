import { EventEmitter } from 'node:events';
import { db, sql } from './client';
import { agentEvents } from './schema';
import type { AgentEventRow } from '../../shared/types';

export const eventBus = new EventEmitter();
eventBus.setMaxListeners(0);
export const CHANNEL = 'agent_events';

/**
 * Insert an agent event, push it to in-process SSE listeners and NOTIFY Postgres so an API process
 * in a *different* process (the orchestrator runs separately) can stream it too — all in one function.
 */
export async function emitEvent(runId: string, agent: string, status: AgentEventRow['status'], message = ''): Promise<AgentEventRow> {
  const [row] = await db.insert(agentEvents).values({ runId, agent, status, message }).returning();
  const ev = row as unknown as AgentEventRow;
  eventBus.emit(`run:${runId}`, ev);
  // NOTIFY payloads are capped at ~8000 bytes: send ids only for oversized messages
  const payload = JSON.stringify(ev);
  await sql.notify(CHANNEL, payload.length < 7500 ? payload : JSON.stringify({ ...ev, message: message.slice(0, 500) }));
  return ev;
}

/** Called once by the API process: forwards events written by other processes onto the local bus. */
export async function listenForEvents() {
  await sql.listen(CHANNEL, (payload) => {
    try { const ev = JSON.parse(payload) as AgentEventRow; eventBus.emit(`run:${ev.runId}`, ev); } catch { /* ignore malformed */ }
  });
}
