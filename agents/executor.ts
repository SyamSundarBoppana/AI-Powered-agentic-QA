import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { AgentCtx, ROOT, Result, loadConfig, log, mask, runDir, writeJson } from './common';

const ansi = /\u001b\[[0-9;]*m/g;
const TEXT_EXT = new Set(['.json', '.har', '.txt', '.md', '.log']);

function maskTree(dir: string) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) maskTree(p);
    else if (TEXT_EXT.has(path.extname(e.name))) fs.writeFileSync(p, mask(fs.readFileSync(p, 'utf8')));
  }
}

function collect(suite: any, out: any[] = [], file = ''): any[] {
  for (const s of suite.suites || []) collect(s, out, s.file || file);
  for (const spec of suite.specs || []) for (const t of spec.tests || []) out.push({ spec, test: t, file: spec.file || file });
  return out;
}

export async function run({ project, runId }: AgentCtx) {
  const cfg = loadConfig(project);
  const dir = runDir(runId);
  const evidenceDir = path.join(dir, 'evidence');
  const reportFile = path.join(dir, 'playwright-report.json');
  fs.rmSync(evidenceDir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  log('executor', 'npx playwright test --reporter=json');
  const proc = spawnSync('npx', ['playwright', 'test', '--reporter=json'], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, PW_OUTPUT_DIR: evidenceDir, PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile },
  });
  if (!fs.existsSync(reportFile)) throw new Error(`Playwright produced no JSON report.\n${mask(proc.stderr || proc.stdout || '').slice(0, 2000)}`);
  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));

  const results: Result[] = [];
  const rel = (p?: string) => (p ? path.relative(dir, p) : undefined);
  for (const { spec, test, file } of collect({ suites: report.suites })) {
    const id = /^(S\d+)\b/.exec(spec.title)?.[1];
    if (!id) continue;
    const layer = /(^|[\\/])api[\\/]/.test(file) ? 'api' : 'ui';
    const attempts: any[] = test.results || [];
    const status = test.status === 'expected' ? 'passed' : test.status === 'flaky' ? 'flaky' : test.status === 'skipped' ? 'skipped' : 'failed';
    // evidence/error come from the failing attempt (the last one for failed, the first for flaky)
    const failing = status === 'flaky' ? attempts.find((a) => a.status !== 'passed') : attempts[attempts.length - 1];
    const att = (name: string) => (failing?.attachments || []).find((a: any) => a.name === name)?.path as string | undefined;
    const testDir = [att('network.json'), att('trace'), att('screenshot'), att('video')].filter(Boolean).map((p) => path.dirname(p!))[0];
    const har = testDir && fs.existsSync(path.join(testDir, 'network.har')) ? path.join(testDir, 'network.har') : undefined;
    const err = failing?.error?.message || failing?.errors?.[0]?.message || null;
    results.push({
      scenarioId: id, title: spec.title.replace(/^S\d+\s*/, ''), layer, status,
      error: status === 'passed' ? null : err ? mask(String(err).replace(ansi, '')).slice(0, 4000) : null,
      durationMs: attempts.reduce((n, a) => n + (a.duration || 0), 0),
      startedAt: attempts[0]?.startTime || new Date().toISOString(),
      retries: Math.max(0, attempts.length - 1),
      evidence: status === 'passed' ? {} : {
        trace: rel(att('trace')), video: rel(att('video')), screenshot: rel(att('screenshot')), har: rel(har),
        network: rel(att('network.json')), console: rel(att('console.json')),
      },
    });
    if (status === 'passed' && testDir) fs.rmSync(testDir, { recursive: true, force: true }); // keep evidence only for non-green tests
  }
  results.sort((a, b) => Number(a.scenarioId.slice(1)) - Number(b.scenarioId.slice(1)) || a.layer.localeCompare(b.layer));

  if (fs.existsSync(evidenceDir)) maskTree(evidenceDir);
  if (cfg.serverLog && fs.existsSync(path.join(ROOT, cfg.serverLog))) {
    fs.writeFileSync(path.join(dir, 'server.log'), mask(fs.readFileSync(path.join(ROOT, cfg.serverLog), 'utf8')));
  }
  writeJson(runId, 'results.json', results);
  const n = (s: string) => results.filter((r) => r.status === s).length;
  log('executor', `${results.length} results: ${n('passed')} passed, ${n('failed')} failed, ${n('flaky')} flaky`);
}
