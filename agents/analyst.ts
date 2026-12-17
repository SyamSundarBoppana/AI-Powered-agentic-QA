import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { AgentCtx, AnalysisItem, CATEGORIES, Category, Result, loadConfig, log, mask, readJson, runDir, writeJson, exists, ROOT } from './common';
import { askJSON } from './llm';

interface Net { method: string; url: string; status: number; correlationId?: string; at: string }

const readEvidence = <T>(runId: string, rel?: string, dflt?: T): T | undefined => {
  if (!rel) return dflt;
  const p = path.join(runDir(runId), rel);
  try { return JSON.parse(fs.readFileSync(p, 'utf8')) as T; } catch { return dflt; }
};

function loadLog(runId: string, serverLog?: string): string[] {
  const snap = path.join(runDir(runId), 'server.log');
  const f = fs.existsSync(snap) ? snap : serverLog && path.join(ROOT, serverLog);
  const raw = f && fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean) : [];
  return raw.flatMap(normaliseLogLine);
}

/** server.log is JSON lines {ts, level, correlationId, method, path, status, message, stack}. Rules below work on a flat text form. */
function normaliseLogLine(line: string): string[] {
  let e: { ts?: string; correlationId?: string; method?: string; path?: string; status?: number; message?: string; stack?: string };
  try { e = JSON.parse(line); } catch { return [line]; }
  const base = `${e.ts} cid=${e.correlationId} ${e.method ?? '-'} ${e.path ?? '-'} ${e.status ?? '-'}`;
  const out = [base];
  if (e.stack) { out.push(`${base} ERROR ${e.message}`); for (const l of e.stack.split('\n')) out.push(`${base} STACK ${l.trim()}`); }
  else if (e.status === undefined && e.message) out.push(`${base} INFO ${e.message}`);
  return e.status === undefined ? out.slice(1) : out;
}
const lineTime = (l: string) => Date.parse(l.split(' ')[0]);

const Verdict = z.object({ category: z.enum(CATEGORIES).optional(), explanation: z.string(), confidence: z.number().min(0).max(1) });

export async function run({ project, runId }: AgentCtx) {
  const cfg = loadConfig(project);
  const results: Result[] = readJson(runId, 'results.json');
  const logLines = loadLog(runId, cfg.serverLog);
  const failed = results.filter((r) => r.status === 'failed');
  const items: AnalysisItem[] = [];

  for (const r of failed) {
    const paired = results.find((x) => x.scenarioId === r.scenarioId && x.layer !== r.layer) ?? null;
    const net = readEvidence<Net[]>(runId, r.evidence.network, []) ?? [];
    const consoleErrors = readEvidence<string[]>(runId, r.evidence.console, []) ?? [];
    const apiNet = net.filter((n) => new URL(n.url).pathname.startsWith('/api/'));
    const ids = [...new Set(net.map((n) => n.correlationId).filter(Boolean))] as string[];

    // server.log lines: by correlation id, else ±5s around the test
    const start = Date.parse(r.startedAt), end = start + r.durationMs;
    let lines = ids.length ? logLines.filter((l) => ids.some((id) => l.includes(`cid=${id}`)))
      : logLines.filter((l) => lineTime(l) >= start - 5000 && lineTime(l) <= end + 5000);
    const stack = lines.filter((l) => l.includes(' STACK ')).map((l) => l.split(' STACK ')[1]);
    const interesting = lines.filter((l) => / (4|5)\d\d$/.test(l.split(' ERROR ')[0].split(' STACK ')[0]) || l.includes(' ERROR ') || l.includes(' STACK '));
    const quoted = (interesting.length ? interesting : lines).slice(0, 14).map(mask);

    const err = r.error || '';
    const statuses = apiNet.map((n) => n.status);
    const failingCall = apiNet.find((n) => n.status >= 500) ?? apiNet.find((n) => n.status >= 400 && !new RegExp(`Expected: ${n.status}\\b`).test(err));
    const callSig = failingCall ? `${failingCall.method} ${new URL(failingCall.url).pathname.replace(/\/(sch)?\d+/g, '/:id')} ${failingCall.status}` : undefined;

    let rule: Category | 'unknown' = 'unknown', why = '', confidence = 0.5, signature = `${r.layer}:${r.scenarioId}`;
    if (/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED/.test(err) || statuses.some((s) => [502, 503, 504].includes(s))) {
      rule = 'environment_issue'; why = 'connection refused / DNS failure / 502-503 from the gateway'; confidence = 0.9; signature = 'env';
    } else if ((statuses.includes(409) && !/Expected: 409/.test(err) && /already exists|duplicate/i.test(err + lines.join(' '))) || (statuses.includes(401) && !/Expected: 401/.test(err) && r.layer === 'api')) {
      rule = 'test_data_issue'; why = 'duplicate data or expired/invalid login in test setup'; confidence = 0.8; signature = `data:${r.scenarioId}`;
    } else if (/Expected: 40[13]\s+Received: 2\d\d/.test(err)) {
      rule = 'backend_defect'; why = 'a request that must be refused (401/403) succeeded: access control is not enforced'; confidence = 0.85; signature = 'backend:access-control-not-enforced';
    } else if (statuses.some((s) => s >= 500) || stack.length || paired?.status === 'failed' || (r.layer === 'api' && !/Timeout|locator/i.test(err))) {
      rule = 'backend_defect';
      why = statuses.some((s) => s >= 500) ? `API returned 5xx (${callSig})` : stack.length ? 'stack trace in server.log' : paired?.status === 'failed' ? 'paired API test failed for the same scenario' : 'API response did not match the expected behaviour';
      confidence = stack.length ? 0.95 : 0.8; signature = `backend:${callSig ?? r.layer + ':' + r.scenarioId}`;
    } else if (r.layer === 'ui' && consoleErrors.length && (paired ? paired.status === 'passed' : statuses.every((s) => s < 400))) {
      rule = 'frontend_defect'; why = 'API calls succeeded but the UI failed with browser console errors'; confidence = 0.8; signature = `frontend:${consoleErrors[0].slice(0, 80)}`;
    } else if (r.layer === 'ui' && /unexpected value|Received string:/.test(err) && /resolved to/.test(err) && statuses.every((s) => s < 400)) {
      rule = 'frontend_defect'; why = 'the element was found but the page shows different text than the data returned by the API'; confidence = 0.8;
      signature = `frontend:${/Locator: (getBy\w+\([^)]*\))/.exec(err)?.[1] ?? r.scenarioId}`;
    } else if (/locator|getBy|waiting for|strict mode violation|toBeVisible|toHaveCount|Timeout \d+ms exceeded/i.test(err)) {
      rule = 'script_issue'; why = 'locator not found / timed out waiting on a locator; server and API behaved normally'; confidence = 0.85;
      signature = `script:${/getBy\w+\([^)]*\)/.exec(err)?.[0] ?? r.scenarioId}`;
    }

    const fallbackVerdict = () => ({
      category: rule === 'unknown' ? ('needs_review' as const) : rule,
      explanation: rule === 'unknown' ? `No rule matched. Error: ${err.split('\n')[0]}` : `${why}. ${err.split('\n')[0]}`.trim(),
      confidence,
    });
    const v = await askJSON(
      'You are a QA triage lead. A rule engine already classified a failing automated test; confirm or correct it and explain the root cause in 1-3 plain sentences for a developer. Categories: backend_defect, frontend_defect, script_issue, environment_issue, test_data_issue, needs_review. Give a confidence between 0 and 1.',
      `Rule-based category: ${rule} (${why || 'no rule matched'})\nScenario ${r.scenarioId} [${r.layer}] ${r.title}\nError: ${err.slice(0, 1200)}\nAPI statuses seen: ${JSON.stringify(statuses)}\nConsole errors: ${JSON.stringify(consoleErrors.slice(0, 5))}\nServer log lines:\n${quoted.join('\n')}\nStack trace:\n${stack.slice(0, 8).join('\n')}\nPaired API result: ${paired ? paired.status : 'none'}\nReturn {"category":"...","explanation":"...","confidence":0.0}`,
      Verdict, { runId, task: 'analyst', maxTokens: 1000, fallback: fallbackVerdict },
    );
    const proposed: Category = rule !== 'unknown' ? rule : (v.category ?? 'needs_review');
    const category: Category = v.confidence < 0.6 ? 'needs_review' : proposed;
    items.push({
      scenarioId: r.scenarioId, title: r.title, layer: r.layer, category, ruleCategory: rule, confidence: v.confidence,
      explanation: mask(v.explanation), rule: why || 'no rule matched', signature,
      evidence: { error: r.error, logLines: quoted, stackTrace: stack.slice(0, 10).map(mask), correlationIds: ids, consoleErrors: consoleErrors.slice(0, 5), pairedApiResult: paired ? { status: paired.status, error: paired.error } : null, apiStatuses: statuses },
    });
    log('analyst', `${r.scenarioId} [${r.layer}] -> ${category} (${v.confidence.toFixed(2)}) ${why}`);
  }
  writeJson(runId, 'analysis.json', items);
  log('analyst', `${items.length} failure(s) analysed`);
}
