import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { AgentCtx, AppMap, ROOT, Scenario, Screen, loadConfig, log, mask, readJson, ScenariosFile } from './common';
import { askJSON } from './llm';

const FilesSchema = z.object({ files: z.array(z.object({ path: z.string(), content: z.string() })) });
type Files = z.infer<typeof FilesSchema>['files'];

const pascal = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, ' ').trim().split(' ').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const camel = (s: string) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1); };

// ---------------------------------------------------------------- page objects from the app map
function pageObject(s: Screen): { file: string; cls: string; code: string } {
  const cls = `${pascal(s.title)}Page`;
  const param = s.url.includes(':id');
  const props: string[] = [];
  const decls: string[] = [];
  const add = (name: string, expr: string) => { decls.push(`  readonly ${name}: Locator;`); props.push(`    this.${name} = ${expr};`); };
  add('heading', `page.getByRole('heading', { name: ${JSON.stringify(s.title)} })`);
  const used = new Set(['heading']);
  const uniq = (n: string) => { let x = n, i = 2; while (used.has(x)) x = n + i++; used.add(x); return x; };
  const locatorFor = (testId: string | undefined, role: string, name: string) =>
    testId ? `page.getByTestId(${JSON.stringify(testId)})` : `page.getByRole(${JSON.stringify(role)}, { name: ${JSON.stringify(name)} })`;
  const fieldNames: string[] = [];
  const propOf = new Map<string, string>();
  let fileProp: string | undefined, loginProps: { user?: string; pass?: string; btn?: string } = {};
  for (const f of s.fields) {
    const p = uniq(`${camel(f.label || f.name)}Field`);
    add(p, f.testId ? `page.getByTestId(${JSON.stringify(f.testId)})` : `page.getByLabel(${JSON.stringify(f.label)})`);
    propOf.set(f.name, p);
    if (f.type === 'file') fileProp = p; else fieldNames.push(f.name);
    if (f.type === 'password') loginProps.pass = p; else if (f.type === 'text' && !loginProps.user) loginProps.user = p;
  }
  const FORBID = /logout|delete|remove/i;
  for (const b of s.buttons) { const p = uniq(`${camel(b.text)}Button`); add(p, locatorFor(b.testId, 'button', b.text)); if (loginProps.pass && !loginProps.btn) loginProps.btn = p; }
  if (s.buttons.length) add('submitButton', locatorFor(s.buttons[0].testId, 'button', s.buttons[0].text));
  for (const l of s.links.filter((l) => l.text && !FORBID.test(l.text) && !l.href.includes('/:id'))) add(uniq(`${camel(l.text)}Link`), locatorFor(l.testId, 'link', l.text));
  const methods: string[] = [];
  methods.push(param
    ? `  async goto(id: string) {\n    await this.page.goto(${JSON.stringify(s.url)}.replace(':id', id));\n  }`
    : `  async goto() {\n    await this.page.goto(${JSON.stringify(s.url)});\n  }`);
  if (fieldNames.length) {
    const lines = s.fields.filter((f) => f.type !== 'file').map((f) => `    if (values.${f.name} !== undefined) await this.${propOf.get(f.name)}.${f.type.startsWith('select') ? 'selectOption' : 'fill'}(values.${f.name});`);
    methods.push(`  async fill(values: { ${fieldNames.map((n) => `${n}?: string`).join('; ')} }) {\n${lines.join('\n')}\n  }`);
  }
  if (fileProp) methods.push(`  async chooseFile(filePath: string) {\n    await this.${fileProp}.setInputFiles(filePath);\n  }`);
  if (loginProps.user && loginProps.pass && loginProps.btn) {
    methods.push(`  async login(username: string, password: string) {\n    await this.${loginProps.user}.fill(username);\n    await this.${loginProps.pass}.fill(password);\n    await this.${loginProps.btn}.click();\n  }`);
  }
  const code = `import { Locator, Page } from '@playwright/test';\n\n// Generated from the app map (screen ${s.url}). Locators prefer test ids / labels / roles.\nexport class ${cls} {\n${decls.join('\n')}\n\n  constructor(readonly page: Page) {\n${props.join('\n')}\n  }\n\n${methods.join('\n\n')}\n}\n`;
  return { file: `tests/ui/pages/${cls}.ts`, cls, code };
}

// ---------------------------------------------------------------- templates (offline stand-in for the LLM)
const T = (s: Scenario) => JSON.stringify(`${s.id} ${s.title}`);
const BODY: Record<string, (s: Scenario) => { spec: 'auth' | 'schools' | 'upload' | 'dashboard' | 'detail' | 'access'; code: string }> = {
  login_ok: (s) => ({ spec: 'auth', code: `test(${T(s)}, async ({ page }) => {\n  const login = new LoginPage(page);\n  await login.goto();\n  await login.login(creds.admin.username, creds.admin.password);\n  await expect(page).toHaveURL(/\\/$/);\n  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();\n});` }),
  login_bad: (s) => ({ spec: 'auth', code: `test(${T(s)}, async ({ page }) => {\n  const login = new LoginPage(page);\n  await login.goto();\n  await login.login(creds.admin.username, badPassword);\n  await expect(page.getByRole('alert')).toContainText(/invalid username or password/i);\n  await expect(page).toHaveURL(/\\/login$/);\n});` }),
  schools_list: (s) => ({ spec: 'schools', code: `test(${T(s)}, async ({ page }) => {\n  await signIn(page, 'admin');\n  const schools = new SchoolsPage(page);\n  await expect(schools.heading).toBeVisible();\n  await expect(page.getByRole('table', { name: 'Schools' })).toBeVisible();\n});` }),
  add_school_ui: (s) => ({ spec: 'schools', code: `test(${T(s)}, async ({ page }) => {\n  await signIn(page, 'admin');\n  await new SchoolsPage(page).addSchoolLink.click();\n  const form = new AddSchoolPage(page);\n  await form.fill(newSchool());\n  await form.submitButton.click();\n  await expect(page).toHaveURL(/\\/schools\\/[^/]+\\/students\\/upload$/);\n  await expect(new UploadStudentsPage(page).heading).toBeVisible();\n});` }),
  add_school_validation_ui: (s) => ({ spec: 'schools', code: `test(${T(s)}, async ({ page }) => {\n  await signIn(page, 'admin');\n  const form = new AddSchoolPage(page);\n  await form.goto();\n  await form.submitButton.click();\n  await expect(page.getByTestId('error-name')).toHaveText('School name is required');\n  await expect(page.getByTestId('error-contactEmail')).toHaveText('Contact email is required');\n});` }),
  add_school_teacher_ui: (s) => ({ spec: 'access', code: `test(${T(s)}, async ({ page }) => {\n  await signIn(page, 'teacher');\n  const res = await page.goto('/schools/new');\n  expect(res?.status()).toBe(403);\n  await expect(page.getByTestId('access-denied')).toHaveText('Access denied');\n  await new SchoolsPage(page).goto();\n  await expect(new SchoolsPage(page).addSchoolLink).toHaveCount(0);\n});` }),
  upload_valid_ui: (s) => ({ spec: 'upload', code: `test(${T(s)}, async ({ page, request, apiLogin, fixturePath }) => {\n  const school = await createSchool(request, await apiLogin('admin'));\n  await signIn(page, 'admin');\n  const upload = new UploadStudentsPage(page);\n  await upload.goto(school.id);\n  await upload.chooseFile(fixturePath(csv.valid));\n  await upload.uploadButton.click();\n  await expect(page.getByTestId('upload-summary')).toHaveText('Imported 10 students, rejected 0');\n});` }),
  api_unauth: (s) => ({ spec: 'auth', code: `test(${T(s)}, async ({ request }) => {\n  const res = await request.get('/api/schools');\n  expect(res.status()).toBe(401);\n  expect((await res.json()).error).toMatch(/not logged in/i);\n});` }),
  add_school_api: (s) => ({ spec: 'schools', code: `test(${T(s)}, async ({ request, apiLogin }) => {\n  const headers = await apiLogin('admin');\n  const data = newSchool();\n  const res = await request.post('/api/schools', { headers, data });\n  expect(res.status()).toBe(201);\n  expect((await res.json()).school.name).toBe(data.name);\n  const list = await request.get('/api/schools', { headers });\n  expect((await list.json()).schools.map((x: { name: string }) => x.name)).toContain(data.name);\n});` }),
  add_school_dup_api: (s) => ({ spec: 'schools', code: `test(${T(s)}, async ({ request, apiLogin }) => {\n  const headers = await apiLogin('admin');\n  const data = newSchool();\n  expect((await request.post('/api/schools', { headers, data })).status()).toBe(201);\n  const dup = await request.post('/api/schools', { headers, data });\n  expect(dup.status()).toBe(409);\n  expect((await dup.json()).error).toContain('already exists');\n});` }),
  add_school_teacher_api: (s) => ({ spec: 'access', code: `test(${T(s)}, async ({ request, apiLogin }) => {\n  const res = await request.post('/api/schools', { headers: await apiLogin('teacher'), data: newSchool() });\n  expect(res.status()).toBe(403);\n});` }),
  upload_teacher_api: (s) => ({ spec: 'access', code: `test(${T(s)}, async ({ request, apiLogin, fixturePath }) => {\n  const school = await createSchool(request, await apiLogin('admin'));\n  const res = await request.post(\`/api/schools/\${school.id}/students\`, { headers: await apiLogin('teacher'), multipart: { file: { name: csv.valid, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(csv.valid)) } } });\n  expect(res.status()).toBe(403);\n  expect((await res.json()).error).toBe('Access denied');\n});` }),
  upload_missing_col_api: (s) => ({ spec: 'upload', code: uploadApi(s, 'csv.missingColumn', 400, 'Missing columns: grade, dob') }),
  upload_dup_ids_api: (s) => ({ spec: 'upload', code: `test(${T(s)}, async ({ request, apiLogin, fixturePath }) => {\n  const headers = await apiLogin('admin');\n  const school = await createSchool(request, headers);\n  const res = await request.post(\`/api/schools/\${school.id}/students\`, { headers, multipart: { file: { name: csv.duplicateId, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(csv.duplicateId)) } } });\n  const body = await res.json();\n  expect(body.imported).toBe(4);\n  expect(body.rejected).toBe(2);\n  expect(body.rejectedRows.map((r: { student_id: string }) => r.student_id)).toEqual(['S201', 'S202']);\n  const list = await request.get(\`/api/schools/\${school.id}/students\`, { headers });\n  expect((await list.json()).total).toBe(4);\n});` }),
  schools_list_api: (s) => ({ spec: 'schools', code: `test(${T(s)}, async ({ request, apiLogin }) => {\n  const res = await request.get('/api/schools', { headers: await apiLogin('admin') });\n  expect(res.status()).toBe(200);\n  expect((await res.json()).schools.map((x: { name: string }) => x.name)).toContain('Greenwood High');\n});` }),
  dashboard_counts_ui: (s) => ({ spec: 'dashboard', code: `test(${T(s)}, async ({ page, request, apiLogin }) => {\n  const headers = await apiLogin('admin');\n  await signIn(page, 'admin');\n  await page.goto('/');\n  const { schools } = await (await request.get('/api/schools', { headers })).json();\n  await expect(page.getByTestId('count-schools')).toHaveText(String(schools.length));\n  const total = schools.reduce((n: number, x: { studentCount: number }) => n + x.studentCount, 0);\n  await expect(page.getByTestId('count-students')).toHaveText(String(total));\n});` }),
  school_detail_count_ui: (s) => ({ spec: 'detail', code: `test(${T(s)}, async ({ page, request, apiLogin, fixturePath }) => {\n  const headers = await apiLogin('admin');\n  const school = await createSchool(request, headers);\n  const up = await request.post(\`/api/schools/\${school.id}/students\`, { headers, multipart: { file: { name: csv.valid, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(csv.valid)) } } });\n  expect(up.status()).toBe(201);\n  const api = (await (await request.get(\`/api/schools/\${school.id}\`, { headers })).json()).school;\n  await signIn(page, 'admin');\n  await page.goto(\`/schools/\${school.id}\`);\n  await expect(page.getByTestId('student-row')).toHaveCount(api.studentCount);\n  await expect(page.getByTestId('total-students')).toHaveText(\`Total students: \${api.studentCount}\`);\n});` }),
  upload_not_csv_api: (s) => ({ spec: 'upload', code: uploadApi(s, 'csv.notCsv', 400, 'Please upload a CSV file under 1 MB') }),
  upload_too_large_api: (s) => ({ spec: 'upload', code: `test(${T(s)}, async ({ request, apiLogin }) => {\n  const headers = await apiLogin('admin');\n  const school = await createSchool(request, headers);\n  const res = await request.post(\`/api/schools/\${school.id}/students\`, { headers, multipart: { file: { name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.alloc(1_200_000, 'a') } } });\n  expect(res.status()).toBe(413);\n  expect((await res.json()).error).toContain('Please upload a CSV file under 1 MB');\n});` }),
};
function uploadApi(s: Scenario, file: string, status: number, msg: string) {
  return `test(${T(s)}, async ({ request, apiLogin, fixturePath }) => {\n  const headers = await apiLogin('admin');\n  const school = await createSchool(request, headers);\n  const res = await request.post(\`/api/schools/\${school.id}/students\`, { headers, multipart: { file: { name: ${file}, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(${file})) } } });\n  expect(res.status()).toBe(${status});\n  expect((await res.json()).error).toContain(${JSON.stringify(msg)});\n});`;
}

function templateFiles(scenarios: Scenario[], map: AppMap): Files {
  const files: Files = [];
  const pages = new Map(map.screens.map((s) => [s.title, pageObject(s)]));
  for (const p of pages.values()) files.push({ path: p.file, content: p.code });
  const need = (t: string) => { if (!pages.has(t)) throw new Error(`App map has no "${t}" screen; cannot generate page object`); return pages.get(t)!.cls; };
  const Login = need('Login'), Schools = need('Schools'), Add = need('Add School'), Upload = need('Upload Students');
  files.push({ path: 'tests/ui/data/school.data.ts', content: `// Test data lives here, separate from test steps.\nlet seq = 0;\nconst unique = () => \`\${Date.now()}\${(seq++).toString().padStart(2, '0')}\${Math.floor(Math.random() * 100)}\`;\n\nexport const newSchool = () => {\n  const u = unique();\n  return { name: \`Riverside Academy \${u}\`, city: 'Springfield', board: 'CBSE', contactEmail: \`office\${u}@riverside.example\`, phone: '9876543210' };\n};\nexport const csv = { valid: 'valid-students.csv', missingColumn: 'missing-columns.csv', duplicateId: 'duplicate-ids.csv', notCsv: 'not-a-csv.txt' };\nexport const badPassword = 'definitely-not-the-password';\n` });
  files.push({ path: 'tests/ui/pages/flows.ts', content: `import { Page } from '@playwright/test';\nimport { creds, Role } from '../../support/creds';\nimport { ${Login} } from './${Login}';\n\n/** Log in through the real login page and wait for the post-login redirect. */\nexport async function signIn(page: Page, role: Role) {\n  const login = new ${Login}(page);\n  await login.goto();\n  await login.login(creds[role].username, creds[role].password);\n  await page.waitForURL((u) => u.pathname === '/');\n  await page.goto('/schools'); // tests start from the Schools list\n}\n` });
  files.push({ path: 'tests/api/helpers.ts', content: `import { APIRequestContext, expect } from '@playwright/test';\nimport { newSchool } from '../ui/data/school.data';\n\n/** Create a school through the API; used as test setup. */\nexport async function createSchool(request: APIRequestContext, headers: { Authorization: string }) {\n  const res = await request.post('/api/schools', { headers, data: newSchool() });\n  expect(res.status(), 'setup: school creation should succeed').toBe(201);\n  return (await res.json()).school as { id: string; name: string };\n}\n` });

  const groups: Record<string, { ui: string[]; api: string[] }> = {};
  for (const s of scenarios) {
    const mk = BODY[s.kind || ''];
    if (!mk) { log('generator', `skip ${s.id}: no offline template for kind "${s.kind}" (needs an LLM)`); continue; }
    const { spec, code } = mk(s);
    (groups[spec] ??= { ui: [], api: [] })[s.layer].push(code);
  }
  const uiHead = `import fs from 'node:fs';\nimport { test, expect } from '../fixtures';\nimport { creds } from '../support/creds';\nimport { signIn } from './pages/flows';\nimport { newSchool, csv, badPassword } from './data/school.data';\nimport { createSchool } from '../api/helpers';\nimport { ${Login} } from './pages/${Login}';\nimport { ${Schools} } from './pages/${Schools}';\nimport { ${Add} } from './pages/${Add}';\nimport { ${Upload} } from './pages/${Upload}';\n`;
  const apiHead = `import fs from 'node:fs';\nimport { test, expect } from '../fixtures';\nimport { newSchool, csv } from '../ui/data/school.data';\nimport { createSchool } from './helpers';\n`;
  for (const [name, g] of Object.entries(groups)) {
    if (g.ui.length) files.push({ path: `tests/ui/${name}.spec.ts`, content: `${uiHead}\ntest.describe('${name} (UI)', () => {\n${g.ui.map((c) => c.replace(/^/gm, '  ')).join('\n\n')}\n});\n` });
    if (g.api.length) files.push({ path: `tests/api/${name}.spec.ts`, content: `${apiHead}\ntest.describe('${name} (API)', () => {\n${g.api.map((c) => c.replace(/^/gm, '  ')).join('\n\n')}\n});\n` });
  }
  return files;
}

// ---------------------------------------------------------------- write + typecheck
function writeFiles(files: Files) {
  for (const f of files) {
    const rel = path.normalize(f.path);
    if (!/^tests[\\/](ui|api)[\\/]/.test(rel) || rel.includes('..')) throw new Error(`Generator may only write under tests/ui or tests/api: ${f.path}`);
    fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, rel), f.content);
  }
}
function clean() { for (const d of ['tests/ui', 'tests/api']) fs.rmSync(path.join(ROOT, d), { recursive: true, force: true }); }
function tscErrors(): string[] {
  try { execFileSync('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json'], { cwd: ROOT, stdio: 'pipe' }); return []; }
  catch (e: any) { return String(e.stdout || e.message).split('\n').filter((l) => /^tests[\\/]/.test(l)); }
}

/** Upload files the tests may use, with their content, so the model doesn't guess names or columns. Names are masked. */
function fixtureFiles(dir?: string) {
  const abs = dir && path.join(ROOT, dir);
  if (!abs || !fs.existsSync(abs)) return [];
  return fs.readdirSync(abs).filter((f) => !/\.[jt]s$/.test(f)).map((f) => {
    const text = fs.readFileSync(path.join(abs, f), 'utf8');
    return { file: f, bytes: text.length, content: text.length < 2000 ? mask(text) : `${mask(text.slice(0, 200))}...` };
  });
}

export async function run({ project, runId }: AgentCtx) {
  const sc: ScenariosFile = readJson(runId, 'scenarios.json');
  const map: AppMap = readJson(runId, 'app-map.json');
  const approved = sc.scenarios.filter((s) => s.approved);
  if (!approved.length) throw new Error('No approved scenarios. Approve some (POST /api/scenarios/:id/approve on the dashboard API, or edit scenarios.json) or run with --auto.');

  let files: Files = (await askJSON(
    `You write Playwright (TypeScript, @playwright/test) tests. Rules:
- Import { test, expect } from the shared fixtures file: tests/ui/*.spec.ts use '../fixtures'; tests/api/*.spec.ts use '../fixtures'; pages use '@playwright/test' only.
- Fixtures available: page, request (baseURL preconfigured), apiLogin(role?: 'admin'|'teacher') -> {Authorization} headers, fixturePath(file) -> absolute path of target-app/fixtures/<file>. Credentials: import { creds } from '../support/creds' (creds.admin / creds.teacher with .username/.password).
- Structure: page objects in tests/ui/pages/<Name>Page.ts, specs in tests/ui/<area>.spec.ts, test data in tests/ui/data/*.ts (never inline data in steps), API tests in tests/api/<area>.spec.ts using the request fixture and the recorded API calls. Shared API helpers may go in tests/api/helpers.ts.
- Locators: prefer getByRole / getByLabel / getByTestId. NEVER XPath or CSS chains. Use test ids recorded in the app map.
- Title every test with its scenario id first: test('S1 <title>', ...). One test per scenario, in the layer given by the scenario.
- Make data unique per run (the app keeps state; school names must be unique).
- Only write files under tests/ui or tests/api. Return {"files":[{"path":"tests/ui/pages/LoginPage.ts","content":"..."}]}.`,
    `SCENARIOS: ${JSON.stringify(approved)}\nAPP MAP: ${JSON.stringify(map)}\nFIXTURE FILES (for fixturePath): ${JSON.stringify(fixtureFiles(loadConfig(project).fixturesDir))}`,
    FilesSchema, { runId, task: 'generator', maxTokens: 48000, fallback: () => ({ files: templateFiles(approved, map) }) },
  )).files;

  clean(); writeFiles(files);
  for (let round = 1; round <= 2; round++) {
    const errs = tscErrors();
    if (!errs.length) break;
    log('generator', `tsc found ${errs.length} error(s) (round ${round})`);
    errs.slice(0, 5).forEach((e) => log('generator', '  ' + e));
    const fixes = (await askJSON(
      'You fix TypeScript compile errors in generated Playwright tests. Return ONLY the files that need changes, in full, as {"files":[{"path","content"}]}.',
      `ERRORS:\n${errs.join('\n')}\n\nCURRENT FILES:\n${JSON.stringify(files)}`,
      FilesSchema, { runId, task: `generator-fix-${round}`, maxTokens: 32000, fallback: () => ({ files: [] }) },
    )).files;
    if (!fixes.length) break;
    files = [...new Map([...files, ...fixes].map((f) => [f.path, f])).values()];
    writeFiles(fixes);
  }
  const remaining = tscErrors();
  if (remaining.length) throw new Error(`Generated tests still fail tsc:\n${remaining.join('\n')}`);
  const count = (d: string) => (fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.spec.ts')).length : 0);
  log('generator', `wrote ${count('tests/ui')} UI spec file(s), ${count('tests/api')} API spec file(s); tsc clean`);
}
