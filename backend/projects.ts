/**
 * Onboarded projects. The DB row holds the setup (credentials encrypted); projects/<id>/ holds what the agents read:
 * config.json (no secrets) and requirements.md (text extracted from the uploads). Credentials reach the agents only
 * through the environment of the spawned orchestrator process.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import mammoth from 'mammoth';
import multer from 'multer';
import { PDFParse } from 'pdf-parse';
import { z } from 'zod';
import { ROOT } from '../agents/common';
import * as repo from './db/repo';
import { decryptJson, encryptJson } from './secrets';

class BadRequest extends Error { status = 400; }
interface Login { role: string; username: string; password: string }
interface Secrets { users: Login[]; jiraToken?: string; repoToken?: string; logsKey?: string }

const opt = z.string().trim().optional();
const list = z.array(z.string().trim().min(1)).default([]);
const Input = z.object({
  name: z.string().trim().min(1, 'is required').max(120), appUrl: z.string().trim().regex(/^https?:\/\/[^\s/]+/, 'must start with http:// or https://'),
  environment: z.enum(['test', 'staging']).default('test'),
  users: z.array(z.object({ role: z.string().trim().min(1).default('User'), username: z.string().trim().min(1), password: z.string().min(1) })).min(1, 'needs at least one login'),
  requirementLinks: list, openApiUrl: opt, allowedPaths: list, blockedActions: list,
  timeLimitMin: z.number().min(1).max(60).default(15), retries: z.number().int().min(0).max(3).default(1),
  loginPath: z.string().startsWith('/').default('/login'), loginApiPath: z.string().startsWith('/').default('/api/login'),
  jira: z.object({ site: opt, projectKey: opt, token: opt }).default({}), repo: z.object({ url: opt, branch: opt, sourceUrl: opt, token: opt }).default({}),
  logs: z.object({ connector: z.enum(['none', 'app_insights', 'elk', 'files']).default('none'), endpoint: opt, key: opt }).default({ connector: 'none' }),
  checkpoints: z.object({ scenarios: z.boolean(), scripts: z.boolean(), tickets: z.boolean(), fixes: z.boolean() }).default({ scenarios: true, scripts: false, tickets: true, fixes: true }),
});
type Input = z.infer<typeof Input>;

/** Accepts either a `project` JSON field (dashboard) or plain form fields: name, url, users (JSON). */
function parseInput(body: Record<string, any>): Input {
  let raw: Record<string, any>;
  try {
    raw = typeof body.project === 'string' ? JSON.parse(body.project) : { ...body };
    for (const k of ['users', 'allowedPaths', 'blockedActions', 'requirementLinks']) if (typeof raw[k] === 'string') raw[k] = JSON.parse(raw[k]);
  } catch { throw new BadRequest('Invalid JSON in the form data'); }
  raw.appUrl ??= raw.url;
  const p = Input.safeParse(raw);
  if (!p.success) throw new BadRequest(p.error.issues.map((i) => `${i.path.join('.') || 'project'}: ${i.message}`).join('; ')); // messages never include values
  return { ...p.data, appUrl: p.data.appUrl.replace(/\/+$/, '') };
}

async function extractText(f: Express.Multer.File): Promise<{ type: 'md' | 'pdf' | 'docx'; text: string }> {
  const ext = path.extname(f.originalname).toLowerCase();
  let text = '', type: 'md' | 'pdf' | 'docx' = 'md';
  try {
    if (['.md', '.markdown', '.txt'].includes(ext)) text = f.buffer.toString('utf8');
    else if (ext === '.pdf') { type = 'pdf'; const p = new PDFParse({ data: new Uint8Array(f.buffer) }); text = (await p.getText({ pageJoiner: '' })).text; await p.destroy(); }
    else if (ext === '.docx') { type = 'docx'; text = (await mammoth.extractRawText({ buffer: f.buffer })).value; }
    else throw new BadRequest(`${f.originalname}: unsupported type. Use .md, .txt, .pdf or .docx`);
  } catch (e) { if (e instanceof BadRequest) throw e; throw new BadRequest(`${f.originalname}: the file could not be read`); }
  if (!text.trim()) throw new BadRequest(`${f.originalname}: no text found (a scanned PDF has no text layer)`);
  return { type, text: text.trim() };
}

export interface ValidationResult { reachable: boolean; loginOk: boolean; ok: boolean; checks: { id: string; label: string; ok: boolean; message: string }[] }
/** Checks the URL and every login. Messages carry status codes only, never credentials. */
async function validate(o: Pick<Input, 'appUrl' | 'loginPath' | 'loginApiPath' | 'users'>): Promise<ValidationResult> {
  const checks: ValidationResult['checks'] = [];
  let reachable = false;
  try {
    const r = await fetch(o.appUrl + o.loginPath, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    reachable = r.status < 400;
    checks.push({ id: 'url', label: 'Application URL', ok: reachable, message: `${o.loginPath} answered with HTTP ${r.status}` });
  } catch { checks.push({ id: 'url', label: 'Application URL', ok: false, message: 'Could not connect' }); }
  for (const [i, u] of o.users.entries()) {
    let ok = false, message = 'Skipped: the application is not reachable';
    if (reachable) try {
      const r = await fetch(o.appUrl + o.loginApiPath, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: u.password }), signal: AbortSignal.timeout(8000) });
      ok = r.ok; message = r.ok ? 'Signed in' : r.status === 404 ? `No login API at ${o.loginApiPath}` : `Sign-in refused (HTTP ${r.status})`;
    } catch { message = 'The sign-in request failed'; }
    checks.push({ id: `user-${i}`, label: `Login: ${u.role}`, ok, message });
  }
  const loginOk = checks.length > 1 && checks.slice(1).every((c) => c.ok);
  return { reachable, loginOk, ok: reachable && loginOk, checks };
}

type Row = Awaited<ReturnType<typeof repo.listProjects>>[number];
const secretsOf = (row: Row): Secrets | undefined => (row.credentialsEnc ? decryptJson<Secrets>(row.credentialsEnc) : undefined);

/** Public view: never contains a password, token or key. Also covers CLI projects (projects/<name>/config.json). */
function toPublic(row: Row) {
  const cfg = row.config as any, p = cfg.portal ?? {};
  return {
    id: row.id, createdAt: row.createdAt, name: row.name, appUrl: row.url, environment: p.environment ?? 'test',
    users: p.users ?? Object.keys(cfg.credentials ?? {}).map((role) => ({ role, username: 'from .env', hasPassword: true })),
    requirements: p.requirements ?? (row.requirementsSource ? [{ id: 'file-0', kind: 'file', name: path.basename(row.requirementsSource) }] : []),
    openApi: p.openApi, allowedPaths: cfg.allowedPaths ?? [], blockedActions: cfg.blockedActions ?? [],
    timeLimitMin: cfg.limits?.maxMinutes ?? 5, retries: p.retries ?? 1,
    logs: p.logs ?? { connector: cfg.serverLog ? 'files' : 'none', endpoint: cfg.serverLog, hasKey: false },
    jira: p.jira ?? { hasToken: false }, repo: p.repo ?? { hasToken: false },
    checkpoints: p.checkpoints ?? { scenarios: true, scripts: false, tickets: true, fixes: false },
  };
}

/** Environment for the orchestrator: target URL + decrypted test logins. undefined for CLI projects, which use .env. */
export function runEnv(row: Row): Record<string, string> | undefined {
  const s = secretsOf(row);
  if (!s) return undefined;
  const main = s.users.find((u) => /admin/i.test(u.role)) ?? s.users[0];
  const other = s.users.find((u) => /teacher/i.test(u.role)) ?? s.users.find((u) => u !== main);
  return { TARGET_URL: row.url, TARGET_USER: main.username, TARGET_PASSWORD: main.password, TEACHER_USER: other?.username ?? '', TEACHER_PASSWORD: other?.password ?? '' };
}
/** Name of the folder under projects/: the id for onboarded projects, the name for CLI projects. */
export const projectKey = (row: Row) => (row.credentialsEnc ? row.id : row.name);

function insideRoot(rel: string): string {
  const abs = path.resolve(ROOT, rel);
  if (!abs.startsWith(ROOT + path.sep) || path.extname(abs) !== '.log') throw new BadRequest('logs.endpoint: must be a .log file inside this repository');
  return path.relative(ROOT, abs);
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 11 } }).fields([{ name: 'requirements', maxCount: 10 }, { name: 'openapi', maxCount: 1 }]);
export const projectsRouter = Router();

projectsRouter.get('/', async (_req, res) => void res.json((await repo.listProjects()).map(toPublic)));
projectsRouter.get('/:id', async (req, res) => {
  const row = await repo.getProject(req.params.id);
  row ? res.json(toPublic(row)) : res.status(404).json({ error: 'Project not found', message: 'Project not found' });
});

projectsRouter.post('/check', upload, async (req, res) => void res.json(await validate(parseInput(req.body ?? {}))));

projectsRouter.post('/:id/validate', async (req, res) => {
  const row = await repo.getProject(String(req.params.id));
  if (!row) return void res.status(404).json({ error: 'Project not found', message: 'Project not found' });
  const s = secretsOf(row), cfg = row.config as any;
  if (!s) return void res.status(400).json({ error: 'No stored logins', message: 'This project takes its logins from .env, so there is nothing stored to check.' });
  res.json(await validate({ appUrl: row.url, loginPath: cfg.loginPath, loginApiPath: cfg.loginApiPath, users: s.users }));
});

projectsRouter.post('/', upload, async (req, res) => {
  const p = parseInput(req.body ?? {});
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  const docs = files.requirements ?? [];
  if (!docs.length) throw new BadRequest('requirements: upload at least one document (links are stored for reference but not read)');
  if (await repo.getProjectByName(p.name)) return void res.status(409).json({ error: 'Duplicate name', message: `A project named "${p.name}" already exists` });
  const texts = [];
  for (const f of docs) texts.push({ ...(await extractText(f)), name: path.basename(f.originalname), size: f.size });

  const id = crypto.randomUUID(), dir = path.join(ROOT, 'projects', id);
  const isDemoApp = /^https?:\/\/(localhost|127\.0\.0\.1):4000$/.test(p.appUrl); // the bundled target app: its log and fixtures are on this disk
  const serverLog = p.logs.connector === 'files' && p.logs.endpoint ? insideRoot(p.logs.endpoint) : isDemoApp ? 'target-app/server.log' : undefined;
  const oa = files.openapi?.[0];
  const config = {
    name: p.name, baseUrlEnv: 'TARGET_URL', defaultBaseUrl: p.appUrl, loginPath: p.loginPath, loginApiPath: p.loginApiPath,
    credentials: { admin: { usernameEnv: 'TARGET_USER', passwordEnv: 'TARGET_PASSWORD' }, teacher: { usernameEnv: 'TEACHER_USER', passwordEnv: 'TEACHER_PASSWORD' } },
    allowedPaths: p.allowedPaths, blockedActions: [...new Set([...p.blockedActions, 'Logout', 'Delete', 'Remove'])], limits: { maxPages: 25, maxMinutes: p.timeLimitMin },
    ...(isDemoApp ? { uploadFixture: 'target-app/fixtures/valid-students.csv', fixturesDir: 'target-app/fixtures' } : {}), serverLog, requirementsFile: 'requirements.md',
    portal: {
      environment: p.environment, retries: p.retries, checkpoints: p.checkpoints,
      users: p.users.map((u) => ({ role: u.role, username: u.username, hasPassword: true })),
      requirements: [...texts.map((t, i) => ({ id: `file-${i}`, kind: 'file', name: t.name, size: t.size, textLength: t.text.length })), ...p.requirementLinks.map((url, i) => ({ id: `link-${i}`, kind: 'link', name: url, url }))],
      openApi: oa ? { id: 'openapi', kind: 'file', name: path.basename(oa.originalname), size: oa.size } : p.openApiUrl ? { id: 'openapi', kind: 'link', name: p.openApiUrl, url: p.openApiUrl } : undefined,
      logs: { connector: p.logs.connector, endpoint: p.logs.endpoint, hasKey: !!p.logs.key }, jira: { site: p.jira.site, projectKey: p.jira.projectKey, hasToken: !!p.jira.token },
      repo: { url: p.repo.url, branch: p.repo.branch, sourceUrl: p.repo.sourceUrl, hasToken: !!p.repo.token },
    },
  };
  fs.mkdirSync(dir, { recursive: true });
  try {
    fs.writeFileSync(path.join(dir, 'requirements.md'), texts.map((t) => t.text).join('\n\n') + '\n');
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config, null, 2));
    const openapiPath = oa ? `projects/${id}/openapi${path.extname(oa.originalname).toLowerCase().replace(/[^.a-z]/g, '')}` : p.openApiUrl;
    if (oa) fs.writeFileSync(path.join(ROOT, openapiPath!), oa.buffer);
    const secrets: Secrets = { users: p.users, jiraToken: p.jira.token, repoToken: p.repo.token, logsKey: p.logs.key };
    const row = await repo.insertProject({ id, name: p.name, url: p.appUrl, config, credentialsEnc: encryptJson(secrets), requirementsSource: `projects/${id}/requirements.md`, requirementsType: texts[0].type, openapiPath });
    res.status(201).json(toPublic(row));
  } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw e; }
});
