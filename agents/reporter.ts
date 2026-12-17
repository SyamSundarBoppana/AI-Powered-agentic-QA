import fs from 'node:fs';
import path from 'node:path';
import { AgentCtx, AnalysisItem, Result, Scenario, ScenariosFile, Ticket, log, mask, readJson, runDir, writeJson, exists } from './common';

const adf = (paras: (string | { code: string })[]) => ({
  type: 'doc', version: 1,
  content: paras.map((p) => typeof p === 'string'
    ? { type: 'paragraph', content: [{ type: 'text', text: p || ' ' }] }
    : { type: 'codeBlock', content: [{ type: 'text', text: p.code || ' ' }] }),
});

function buildTicket(group: AnalysisItem[], scenarios: Scenario[], results: Result[]): Ticket {
  const first = group.find((g) => !/setup:/.test(g.evidence.error ?? '')) ?? group[0]; // prefer the test that hit the bug itself over ones that only failed in their setup
  const sc = scenarios.find((s) => s.id === first.scenarioId);
  const call = /^backend:(.+)$/.exec(first.signature)?.[1];
  const errorLine = first.evidence.logLines.find((l) => l.includes(' ERROR '))?.split(' ERROR ')[1];
  const prefix = first.category === 'backend_defect' ? 'Backend' : 'Frontend';
  const title = `[${prefix}] ${call ? `${call} fails` : first.title}${errorLine ? `: ${errorLine.slice(0, 90)}` : ''}`;
  const sev = group.length >= 5 && first.evidence.apiStatuses.some((s) => s >= 500) ? 'critical' : first.evidence.apiStatuses.some((s) => s >= 500) ? 'high' : 'medium';
  const evidence = [...new Set(group.flatMap((g) => {
    const r = results.find((x) => x.scenarioId === g.scenarioId && x.layer === g.layer);
    return [r?.evidence.screenshot, r?.evidence.trace, r?.evidence.har].filter(Boolean) as string[];
  }))].map((p) => path.join('runs', 'RUN', p));
  return {
    mode: 'draft', action: 'drafted', title,
    stepsToReproduce: sc?.steps ?? [first.title],
    expected: sc?.expected ?? 'Operation succeeds',
    actual: first.evidence.error?.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 3).join(' · ') ?? 'Test failed',
    rootCause: first.explanation, severity: sev, category: first.category,
    scenarioIds: [...new Set(group.map((g) => g.scenarioId))], evidence,
    logExcerpt: [...first.evidence.logLines.filter((l) => !l.includes(' STACK ')).slice(0, 4), ...first.evidence.stackTrace.slice(0, 6)],
  };
}

export const jiraConfigured = (env = process.env) => !!(env.JIRA_BASE_URL && env.JIRA_EMAIL && env.JIRA_API_TOKEN && env.JIRA_PROJECT_KEY);
/** Creates the issue, or comments when it already exists (t.key from an earlier send, else a title search). */
export async function sendToJira(t: Ticket, runId: string, results: Result[], env = process.env) {
  const base = env.JIRA_BASE_URL!.replace(/\/$/, '');
  const auth = 'Basic ' + Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString('base64');
  const call = async (p: string, init: RequestInit = {}) => {
    const res = await fetch(base + p, { ...init, headers: { Authorization: auth, Accept: 'application/json', ...(init.body && typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...init.headers } });
    if (!res.ok) throw new Error(`Jira ${init.method || 'GET'} ${p} -> ${res.status} ${(await res.text()).slice(0, 300)}`);
    return res.status === 204 ? null : res.json();
  };
  const body = [`Root cause: ${t.rootCause}`, `Severity: ${t.severity}`, `Expected: ${t.expected}`, `Actual: ${t.actual}`, 'Steps to reproduce:', ...t.stepsToReproduce.map((s, i) => `${i + 1}. ${s}`), 'Server log excerpt:', { code: t.logExcerpt.join('\n') }, `Affected scenarios: ${t.scenarioIds.join(', ')} (run ${runId})`];
  const jql = `project = "${env.JIRA_PROJECT_KEY}" AND statusCategory != Done AND summary ~ "\\"${t.title.replace(/["\\]/g, ' ').slice(0, 120)}\\""`;
  let found: any;
  if (t.key) found = { issues: [{ key: t.key }] };
  else try { found = await call(`/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&fields=summary&maxResults=1`); }
  catch { found = await call(`/rest/api/3/search?jql=${encodeURIComponent(jql)}&fields=summary&maxResults=1`); }
  const existing = found?.issues?.[0];
  if (existing) {
    await call(`/rest/api/3/issue/${existing.key}/comment`, { method: 'POST', body: JSON.stringify({ body: adf([`Seen again in run ${runId}.`, ...body]) }) });
    return { ...t, mode: 'jira' as const, action: 'commented' as const, key: existing.key, url: `${base}/browse/${existing.key}` };
  }
  const created = await call('/rest/api/3/issue', { method: 'POST', body: JSON.stringify({ fields: { project: { key: env.JIRA_PROJECT_KEY }, summary: t.title.slice(0, 250), issuetype: { name: 'Bug' }, description: adf(body), labels: ['agentic-qa'] } }) });
  const shot = results.map((r) => r.evidence.screenshot).find((s) => s && t.evidence.some((e) => e.endsWith(s)));
  if (shot && fs.existsSync(path.join(runDir(runId), shot))) {
    const form = new FormData();
    form.append('file', new Blob([fs.readFileSync(path.join(runDir(runId), shot))]), path.basename(shot));
    await call(`/rest/api/3/issue/${created.key}/attachments`, { method: 'POST', body: form, headers: { 'X-Atlassian-Token': 'no-check' } });
  }
  return { ...t, mode: 'jira' as const, action: 'created' as const, key: created.key, url: `${base}/browse/${created.key}` };
}

export function ticketMarkdown(t: Ticket): string {
  return [`# ${t.title}`, '', `**Severity:** ${t.severity}  `, `**Category:** ${t.category}  `, `**Scenarios:** ${t.scenarioIds.join(', ')}`, ...(t.key ? [`**Jira:** ${t.key} ${t.url ?? ''}`] : []),
    '', '## Root cause', t.rootCause, '', '## Steps to reproduce', ...t.stepsToReproduce.map((s, i) => `${i + 1}. ${s}`), '', '## Expected', t.expected, '', '## Actual', t.actual,
    '', '## Server log', '```', ...t.logExcerpt, '```', '', '## Evidence', ...(t.evidence.length ? t.evidence.map((e) => `- ${e}`) : ['- none']), ''].join('\n');
}

export async function run({ runId }: AgentCtx) {
  const analysis: AnalysisItem[] = exists(runId, 'analysis.json') ? readJson(runId, 'analysis.json') : [];
  const results: Result[] = readJson(runId, 'results.json');
  const { scenarios }: ScenariosFile = readJson(runId, 'scenarios.json');
  const defects = analysis.filter((a) => a.category === 'backend_defect' || a.category === 'frontend_defect');

  // one ticket per root cause signature, not per failing test
  const groups = new Map<string, AnalysisItem[]>();
  for (const d of defects) groups.set(d.category + '|' + d.signature, [...(groups.get(d.category + '|' + d.signature) ?? []), d]);

  const env = process.env;
  const jiraOn = jiraConfigured(env) && env.AUTO_CREATE_JIRA !== 'false';
  const tickets: Ticket[] = [];
  for (const g of groups.values()) {
    let t = buildTicket(g, scenarios, results);
    t.evidence = t.evidence.map((e) => e.replace('RUN', runId));
    t = { ...t, title: mask(t.title), logExcerpt: t.logExcerpt.map(mask) };
    if (jiraOn) {
      try { t = await sendToJira(t, runId, results, env); } catch (e) { t.jiraError = (e as Error).message; log('reporter', `Jira failed, keeping draft: ${t.jiraError}`); }
    }
    tickets.push(t);
    log('reporter', `${t.action} ${t.key ?? '(local draft)'}: ${t.title}`);
  }
  writeJson(runId, 'tickets.json', tickets);
  log('reporter', `${tickets.length} ticket(s); ${analysis.length - defects.length} non-defect failure(s) skipped${jiraOn ? '' : ' (Jira not configured or AUTO_CREATE_JIRA=false: drafts only)'}`);
}
