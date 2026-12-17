/** Stretch: for UI script_issue failures, ask the LLM for a replacement locator using the live DOM,
 *  patch the page object, re-run that test and (if the folder is a git repo) commit it on heal/<runId>. */
import { chromium } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { AgentCtx, AnalysisItem, ROOT, baseUrl, credsFor, loadConfig, log, readJson, writeJson } from './common';
import { askJSON } from './llm';

const tokens = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export async function run({ project, runId }: AgentCtx) {
  const cfg = loadConfig(project);
  const analysis: AnalysisItem[] = readJson(runId, 'analysis.json');
  const targets = analysis.filter((a) => a.category === 'script_issue' && a.layer === 'ui');
  const healed: { scenarioId: string; file: string; from: string; to: string; rerun: 'passed' | 'failed' }[] = [];
  if (!targets.length) { log('healer', 'nothing to heal'); writeJson(runId, 'healing.json', healed); return; }

  const pagesDir = path.join(ROOT, 'tests/ui/pages');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ baseURL: baseUrl(cfg) });
  await ctx.request.post(cfg.loginApiPath, { data: credsFor(cfg, 'admin') });
  const done = new Set<string>();
  for (const a of targets) {
    const seenInLog = /(getBy\w+\((?:'[^']*'|"[^"]*")(?:,\s*\{[^}]*\})?\))/.exec(a.evidence.error || '')?.[1];
    if (!seenInLog) continue;
    const old = seenInLog.replace(/'([^']*)'/g, '"$1"'); // Playwright logs single quotes; generated code uses double quotes
    if (done.has(old)) continue;
    const file = fs.readdirSync(pagesDir).map((f) => path.join(pagesDir, f)).find((f) => fs.readFileSync(f, 'utf8').includes(old));
    if (!file) { log('healer', `${old} not found in any page object`); continue; }
    done.add(old);
    const src = fs.readFileSync(file, 'utf8');
    const screenUrl = /screen (\/[^\s)]*)/.exec(src)?.[1];
    if (!screenUrl || screenUrl.includes(':id')) { log('healer', `cannot open ${screenUrl} without a record id; skipping`); continue; }
    const page = await ctx.newPage();
    await page.goto(screenUrl);
    const dom = (await page.content()).slice(0, 12000);
    const candidates = await page.evaluate(() => [...document.querySelectorAll('[data-testid],button,a,input')].map((e) => ({ tag: e.tagName.toLowerCase(), testId: e.getAttribute('data-testid'), text: (e.textContent || '').trim(), label: e.getAttribute('aria-label') })));
    await page.close();
    const oldVal = /\((?:'|")([^'"]*)/.exec(old)![1];
    const fallback = () => {
      const want = tokens(oldVal);
      const best = candidates.filter((c) => c.testId).map((c) => ({ c, score: tokens(`${c.testId} ${c.text}`).filter((t) => want.includes(t)).length })).sort((x, y) => y.score - x.score)[0];
      return best && best.score > 0 ? { locator: `getByTestId(${JSON.stringify(best.c.testId)})`, reason: 'closest test id by token overlap' } : { locator: '', reason: 'no plausible candidate' };
    };
    const r = await askJSON(
      'A Playwright locator in a page object no longer matches. Using the current DOM, return the replacement locator expression using getByRole/getByLabel/getByTestId only (no XPath), as a call like getByTestId("x") without a "page." prefix. If no element plausibly matches, return an empty locator.',
      `Broken locator: ${old}\nPage: ${screenUrl}\nDOM:\n${dom}\nReturn {"locator":"getByTestId(\\"x\\")","reason":"..."}`,
      z.object({ locator: z.string(), reason: z.string() }), { runId, task: 'healer', maxTokens: 500, fallback },
    );
    if (!r.locator || /xpath|\/\//.test(r.locator)) { log('healer', `no fix for ${old}`); continue; }
    fs.writeFileSync(file, src.split(old).join(r.locator));
    const scenario = a.scenarioId;
    const rerun = spawnSync('npx', ['playwright', 'test', '-g', `${scenario} `, '--retries=0'], { cwd: ROOT, env: { ...process.env, PW_OUTPUT_DIR: path.join(ROOT, 'runs', runId, 'evidence-heal') }, encoding: 'utf8' });
    const ok = rerun.status === 0;
    if (!ok) fs.writeFileSync(file, src); // revert a fix that doesn't work
    healed.push({ scenarioId: scenario, file: path.relative(ROOT, file), from: old, to: r.locator, rerun: ok ? 'passed' : 'failed' });
    log('healer', `${scenario}: ${old} -> ${r.locator}: rerun ${ok ? 'passed (kept)' : 'failed (reverted)'}`);
  }
  await browser.close();

  const kept = healed.filter((h) => h.rerun === 'passed');
  if (kept.length) {
    try {
      execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: ROOT, stdio: 'pipe' });
      execFileSync('git', ['checkout', '-B', `heal/${runId}`], { cwd: ROOT, stdio: 'pipe' });
      execFileSync('git', ['add', ...kept.map((h) => h.file)], { cwd: ROOT, stdio: 'pipe' });
      execFileSync('git', ['commit', '-m', `heal: update locators (${runId})\n\n${kept.map((h) => `${h.from} -> ${h.to}`).join('\n')}`], { cwd: ROOT, stdio: 'pipe' });
      log('healer', `committed on branch heal/${runId}`);
    } catch { log('healer', 'not a git repository (or commit failed): patches left in the working tree, nothing committed'); }
  }
  writeJson(runId, 'healing.json', healed);
}
