import { chromium, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { AgentCtx, AppMap, Feature, ROOT, Screen, baseUrl, credsFor, loadConfig, log, mask, readJson, writeJson } from './common';
import { askJSON } from './llm';

type ApiCall = AppMap['apiCalls'][number];
type Transition = AppMap['transitions'][number];

const normPath = (p: string) => p.split('/').map((s) => (/^(\d+|sch\d+|[0-9a-f]{8,})$/i.test(s) ? ':id' : s)).join('/') || '/';

function shapeOf(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) return v.length ? [shapeOf(v[0], depth + 1)] : [];
  if (v && typeof v === 'object') return depth > 3 ? 'object' : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shapeOf(x, depth + 1)]));
  return v === null ? 'null' : typeof v;
}

async function extract(page: Page): Promise<Screen & { rawLinks: { text: string; href: string; testId?: string; inNav: boolean }[] }> {
  const data = await page.evaluate(() => {
    const txt = (e: Element | null) => (e?.textContent || '').trim().replace(/\s+/g, ' ');
    const labelFor = (el: HTMLInputElement) =>
      txt(document.querySelector(`label[for="${el.id}"]`)) || el.getAttribute('aria-label') || el.placeholder || el.name;
    const fields = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]), select, textarea')].map((e) => {
      const el = e as HTMLInputElement;
      return { label: labelFor(el), name: el.name || el.id, type: el.type || el.tagName.toLowerCase(), testId: el.getAttribute('data-testid') || undefined, required: el.required || el.getAttribute('aria-required') === 'true' };
    });
    const buttons = [...document.querySelectorAll('button, input[type=submit]')].map((e) => ({ text: txt(e) || (e as HTMLInputElement).value, testId: e.getAttribute('data-testid') || undefined }));
    const rawLinks = [...document.querySelectorAll('a[href]')].map((e) => ({
      text: txt(e), href: (e as HTMLAnchorElement).getAttribute('href') || '', testId: e.getAttribute('data-testid') || undefined, inNav: !!e.closest('nav'),
    }));
    return { title: txt(document.querySelector('h1')) || document.title, fields, buttons, rawLinks, hasFileInput: !!document.querySelector('input[type=file]') };
  });
  return { url: normPath(new URL(page.url()).pathname), links: data.rawLinks.map(({ inNav, ...l }) => l), ...data };
}

const FillSchema = z.object({ values: z.record(z.string(), z.string()) });
async function dataFor(runId: string, screen: Screen): Promise<Record<string, string>> {
  const textFields = screen.fields.filter((f) => f.type !== 'file');
  const suffix = Math.floor(Math.random() * 9000 + 1000);
  const heuristic = () => ({
    values: Object.fromEntries(textFields.map((f) => {
      const k = `${f.name} ${f.label}`.toLowerCase();
      const v = /e-?mail/.test(k) || f.type === 'email' ? `office${suffix}@riverside-academy.example`
        : /city|town/.test(k) ? 'Springfield'
        : /name/.test(k) ? `Riverside Academy ${suffix}`
        : /phone/.test(k) ? '9876543210' : `Sample ${suffix}`;
      return [f.name, v];
    })),
  });
  const out = await askJSON(
    'You generate realistic, unique form test data for a school-administration web app. Keys must be the field names given.',
    `Form "${screen.title}" fields: ${JSON.stringify(textFields)}\nReturn {"values":{"<field name>":"<realistic value>"}}. Make names unique by including the number ${suffix}.`,
    FillSchema, { runId, task: 'explorer-formdata', maxTokens: 1000, fallback: heuristic },
  );
  return out.values;
}

export async function run({ project, runId }: AgentCtx) {
  const cfg = loadConfig(project);
  const base = baseUrl(cfg);
  const admin = credsFor(cfg, 'admin')!;
  const started = Date.now();
  const deadline = started + cfg.limits.maxMinutes * 60_000;
  const allowed = (p: string) => !cfg.allowedPaths.length || cfg.allowedPaths.some((a) => p === a || p.startsWith(a + '/'));
  const blocked = (t: string) => cfg.blockedActions.some((b) => t.toLowerCase().includes(b.toLowerCase()));

  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL: base });
  await context.addInitScript('window.__name = (f) => f;'); // tsx/esbuild keepNames helper used inside page.evaluate
  const page = await context.newPage();

  const apiCalls: ApiCall[] = [];
  let currentScreen = 'login';
  page.on('response', async (res) => {
    const u = new URL(res.url());
    if (!u.pathname.startsWith('/api/') || u.origin !== new URL(base).origin) return;
    const req = res.request();
    let requestBody: unknown;
    const post = req.postData();
    if (post) {
      if ((req.headers()['content-type'] || '').includes('multipart')) {
        const fn = /filename="([^"]+)"/.exec(post)?.[1];
        requestBody = { multipart: true, file: fn ?? null };
      } else { try { requestBody = JSON.parse(mask(post)); } catch { requestBody = mask(post).slice(0, 200); } }
    }
    let responseShape: unknown;
    try { responseShape = shapeOf(await res.json()); } catch { responseShape = undefined; }
    const p = normPath(u.pathname);
    if (!apiCalls.some((c) => c.method === req.method() && c.path === p && c.status === res.status() && JSON.stringify(c.requestBody) === JSON.stringify(requestBody))) {
      apiCalls.push({ method: req.method(), path: p, status: res.status(), requestBody, responseShape, asUser: 'admin', screen: currentScreen });
    }
  });

  const screens = new Map<string, Screen>();
  const transitions: Transition[] = [];
  const addT = (t: Transition) => { if (t.from !== t.to && !transitions.some((x) => x.from === t.from && x.to === t.to && x.kind === t.kind)) transitions.push(t); };
  const queue: { path: string; from?: string }[] = [];
  const seen = new Set<string>();
  const submitted = new Set<string>();
  let stoppedBy = 'queue exhausted';

  // ---- login (crawler discovers the form itself) ----
  await page.goto(cfg.loginPath);
  const loginShot = await extract(page);
  screens.set(loginShot.url, loginShot);
  seen.add(loginShot.url);
  await page.locator('input[type=password]').fill(admin.password);
  await page.locator('input:not([type=password]):not([type=hidden]):not([type=submit])').first().fill(admin.username);
  await Promise.all([page.waitForURL((u) => normPath(u.pathname) !== loginShot.url, { timeout: 10_000 }).catch(() => {}), page.locator('button[type=submit], input[type=submit]').first().click()]);
  if (normPath(new URL(page.url()).pathname) === loginShot.url) throw new Error('Explorer could not log in: still on the login page after submit.');
  queue.push({ path: new URL(page.url()).pathname, from: loginShot.url });
  addT({ from: loginShot.url, to: normPath(queue[0].path), via: 'Submit login form', kind: 'submit' });
  log('explorer', 'logged in');

  while (queue.length) {
    if (screens.size >= cfg.limits.maxPages) { stoppedBy = `page limit (${cfg.limits.maxPages})`; break; }
    if (Date.now() > deadline) { stoppedBy = `time limit (${cfg.limits.maxMinutes} min)`; break; }
    const { path: p } = queue.shift()!;
    const key = normPath(p);
    if (seen.has(key)) continue;
    seen.add(key);
    currentScreen = key;
    await page.goto(p, { waitUntil: 'networkidle' });
    if (!allowed(new URL(page.url()).pathname)) continue;
    const s = await extract(page);
    if (s.url !== key) { if (seen.has(s.url)) continue; seen.add(s.url); }
    const { rawLinks, ...screen } = s;
    screens.set(s.url, screen);
    log('explorer', `visited ${s.url} (${s.title})`);

    for (const l of rawLinks) {
      const href = new URL(l.href, page.url());
      if (href.origin !== new URL(base).origin || !allowed(href.pathname) || blocked(l.text)) continue;
      const to = normPath(href.pathname);
      addT({ from: s.url, to, via: l.text || href.pathname, kind: l.inNav ? 'nav' : 'link' });
      if (!seen.has(to)) queue.push({ path: href.pathname + href.search, from: s.url });
    }

    // forms: first an empty submit (captures validation responses), then realistic data
    const submitBtn = screen.buttons.find((b) => !blocked(b.text));
    if (screen.fields.length && submitBtn && !submitted.has(s.url)) {
      submitted.add(s.url);
      const btn = page.locator('button[type=submit], input[type=submit]').first();
      await btn.click();
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(300);
      const values = screen.hasFileInput ? {} : await dataFor(runId, screen);
      for (const f of screen.fields) {
        const loc = f.testId ? page.getByTestId(f.testId) : page.locator(`[name="${f.name}"]`);
        if (f.type === 'file') {
          const fx = cfg.uploadFixture && path.join(ROOT, cfg.uploadFixture);
          if (fx && fs.existsSync(fx)) await loc.setInputFiles(fx);
        } else if (f.type.startsWith('select')) await loc.selectOption({ index: 1 });
        else if (values[f.name] !== undefined) await loc.fill(values[f.name]);
      }
      const before = page.url();
      await Promise.all([btn.click(), page.waitForResponse((r) => r.url().includes('/api/'), { timeout: 5000 }).catch(() => {})]);
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(500);
      if (page.url() !== before) {
        const to = normPath(new URL(page.url()).pathname);
        addT({ from: s.url, to, via: `Submit "${submitBtn.text}"`, kind: 'submit' });
        if (!seen.has(to)) queue.push({ path: new URL(page.url()).pathname, from: s.url });
      }
    }
  }
  await browser.close();

  // ---- journeys: simple paths through non-nav edges, root = login ----
  const titleOf = (k: string) => screens.get(k)?.title || k;
  const edges = transitions.filter((t) => t.kind !== 'nav');
  const journeys: AppMap['journeys'] = [];
  const dfs = (node: string, trail: string[]) => {
    const next = edges.filter((e) => e.from === node && !trail.includes(e.to));
    if (!next.length) { if (trail.length > 1) journeys.push({ name: trail.map(titleOf).join(' > '), steps: trail.map(titleOf) }); return; }
    for (const e of next) dfs(e.to, [...trail, e.to]);
  };
  dfs(loginShot.url, [loginShot.url]);

  // ---- feature coverage ("not found" if the crawler never reached it) ----
  const features: Feature[] = readJson(runId, 'requirements.json').features;
  const mapText = [...screens.values()].map((s) => `${s.url} ${s.title} ${s.fields.map((f) => f.label).join(' ')} ${s.buttons.map((b) => b.text).join(' ')} ${s.links.map((l) => l.text).join(' ')}`).join(' ').toLowerCase() + ' ' + apiCalls.map((a) => a.path).join(' ');
  const SYN: Record<string, string[]> = { authentication: ['login', 'password', 'sign in'], access: ['add school', 'upload students'] /* role-restricted screens exist */ };
  const STOP = new Set(['and', 'the', 'only', 'list', 'for', 'with', 'admin', 'view', 'page', 'add', 'control']);
  const heuristic = () => ({
    coverage: features.map((f) => {
      const kws = f.title.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
      const hit = kws.filter((k) => [k, k.replace(/s$/, ''), ...(SYN[k] || [])].some((t) => mapText.includes(t)));
      const ok = kws.length > 0 && hit.length / kws.length >= 0.5;
      return { featureId: f.id, status: ok ? ('found' as const) : ('not found' as const), evidence: ok ? `matched: ${hit.join(', ')}` : `crawler never reached a screen/API matching "${f.title}" (matched ${hit.length}/${kws.length} keywords)` };
    }),
  });
  const cov = await askJSON(
    'You are a QA analyst. Decide for each feature whether the crawled app map shows it exists. "not found" means no screen, control or API call implements it.',
    `FEATURES: ${JSON.stringify(features)}\nAPP MAP SUMMARY: ${mapText.slice(0, 6000)}\nReturn {"coverage":[{"featureId":"R1","status":"found"|"not found","evidence":"short reason"}]}`,
    z.object({ coverage: z.array(z.object({ featureId: z.string(), status: z.enum(['found', 'not found']), evidence: z.string() })) }),
    { runId, task: 'explorer-coverage', fallback: heuristic },
  );

  const map: AppMap = {
    baseUrl: base, exploredAt: new Date().toISOString(),
    screens: [...screens.values()], apiCalls, transitions, journeys, featureCoverage: cov.coverage,
    stats: { pagesVisited: screens.size, durationMs: Date.now() - started, stoppedBy },
  };
  writeJson(runId, 'app-map.json', map);
  log('explorer', `${screens.size} screens, ${apiCalls.length} API calls, journeys: ${journeys.map((j) => j.name).join(' | ')}`);
  for (const c of cov.coverage.filter((c) => c.status === 'not found')) log('explorer', `feature ${c.featureId} NOT FOUND — ${c.evidence}`);
}
