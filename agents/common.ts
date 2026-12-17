import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

export const ROOT = path.resolve(__dirname, '..');
export const runDir = (runId: string) => path.join(ROOT, 'runs', runId);
export interface AgentCtx { project: string; runId: string; auto?: boolean }

// ---------------- schemas (also the data contract for the dashboard) ----------------
export const FeatureSchema = z.object({ id: z.string(), title: z.string(), expectedBehaviours: z.array(z.string()) });
export const FeaturesSchema = z.object({ features: z.array(FeatureSchema) });
export type Feature = z.infer<typeof FeatureSchema>;

export const ScreenSchema = z.object({
  url: z.string(), title: z.string(),
  fields: z.array(z.object({ label: z.string(), name: z.string(), type: z.string(), testId: z.string().optional(), required: z.boolean().optional() })),
  buttons: z.array(z.object({ text: z.string(), testId: z.string().optional() })),
  links: z.array(z.object({ text: z.string(), href: z.string(), testId: z.string().optional() })).default([]),
  hasFileInput: z.boolean().default(false),
});
export const ApiCallSchema = z.object({
  method: z.string(), path: z.string(), status: z.number(),
  requestBody: z.unknown().optional(), responseShape: z.unknown().optional(),
  asUser: z.string().optional(), screen: z.string().optional(),
});
export const AppMapSchema = z.object({
  baseUrl: z.string(), exploredAt: z.string(),
  screens: z.array(ScreenSchema),
  apiCalls: z.array(ApiCallSchema),
  transitions: z.array(z.object({ from: z.string(), to: z.string(), via: z.string(), kind: z.enum(['nav', 'link', 'submit']) })),
  journeys: z.array(z.object({ name: z.string(), steps: z.array(z.string()) })),
  featureCoverage: z.array(z.object({ featureId: z.string(), status: z.enum(['found', 'not found']), evidence: z.string() })),
  stats: z.object({ pagesVisited: z.number(), durationMs: z.number(), stoppedBy: z.string() }),
});
export type AppMap = z.infer<typeof AppMapSchema>;
export type Screen = z.infer<typeof ScreenSchema>;

export const ScenarioSchema = z.object({
  id: z.string(), title: z.string(), type: z.enum(['positive', 'negative', 'edge']),
  layer: z.enum(['ui', 'api']).default('ui'),
  steps: z.array(z.string()), expected: z.string(), requirementId: z.string(),
  kind: z.string().optional(), // stable template key used by the offline generator
  approved: z.boolean().default(false),
  comment: z.string().optional(), // reviewer's comment, e.g. why it was rejected
});
export const ScenariosSchema = z.object({ scenarios: z.array(ScenarioSchema) });
export type Scenario = z.infer<typeof ScenarioSchema>;
export interface ScenariosFile { scenarios: Scenario[]; coverage: { requirementId: string; title: string; scenarioIds: string[]; covered: boolean }[] }

export const ResultSchema = z.object({
  scenarioId: z.string(), title: z.string(), layer: z.enum(['ui', 'api']),
  status: z.enum(['passed', 'failed', 'flaky', 'skipped']),
  error: z.string().nullable(), durationMs: z.number(), startedAt: z.string(),
  retries: z.number().default(0),
  evidence: z.object({ trace: z.string().optional(), video: z.string().optional(), screenshot: z.string().optional(), har: z.string().optional(), network: z.string().optional(), console: z.string().optional() }),
});
export type Result = z.infer<typeof ResultSchema>;

export const CATEGORIES = ['backend_defect', 'frontend_defect', 'script_issue', 'environment_issue', 'test_data_issue', 'needs_review'] as const;
export type Category = (typeof CATEGORIES)[number];
export interface AnalysisItem {
  scenarioId: string; title: string; layer: 'ui' | 'api'; category: Category; ruleCategory: Category | 'unknown';
  confidence: number; explanation: string; rule: string; signature: string;
  evidence: { error: string | null; logLines: string[]; stackTrace: string[]; correlationIds: string[]; consoleErrors: string[]; pairedApiResult?: { status: string; error: string | null } | null; apiStatuses: number[] };
}
export interface Ticket {
  key?: string; url?: string; mode: 'jira' | 'draft'; action: 'created' | 'commented' | 'drafted';
  title: string; stepsToReproduce: string[]; expected: string; actual: string; rootCause: string;
  severity: 'critical' | 'high' | 'medium' | 'low'; category: Category; jiraError?: string; scenarioIds: string[]; evidence: string[]; logExcerpt: string[];
}

// ---------------- io ----------------
export function readJson<T = any>(runId: string, file: string): T {
  return JSON.parse(fs.readFileSync(path.join(runDir(runId), file), 'utf8')) as T;
}
export function exists(runId: string, file: string) { return fs.existsSync(path.join(runDir(runId), file)); }
export function writeJson(runId: string, file: string, data: unknown) {
  const p = path.join(runDir(runId), file);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
}
export function latestRunId(exclude?: string): string | undefined {
  const dir = path.join(ROOT, 'runs');
  if (!fs.existsSync(dir)) return undefined;
  return fs.readdirSync(dir)
    .filter((d) => d !== 'sample' && d !== 'latest' && d !== exclude && !d.endsWith('-export') && fs.statSync(path.join(dir, d)).isDirectory())
    .sort((a, b) => fs.statSync(path.join(dir, a)).mtimeMs - fs.statSync(path.join(dir, b)).mtimeMs).pop(); // run ids are uuids: order by mtime
}

// ---------------- project config ----------------
export interface ProjectConfig {
  name: string; baseUrlEnv: string; defaultBaseUrl: string; loginPath: string; loginApiPath: string;
  credentials: Record<string, { usernameEnv: string; passwordEnv: string }>;
  allowedPaths: string[]; blockedActions: string[]; limits: { maxPages: number; maxMinutes: number };
  uploadFixture?: string; fixturesDir?: string; serverLog?: string; requirementsFile: string;
}
export function loadConfig(project: string): ProjectConfig {
  const p = path.join(ROOT, 'projects', project, 'config.json');
  if (!fs.existsSync(p)) throw new Error(`Project "${project}" not found: expected ${p}`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
export const baseUrl = (cfg: ProjectConfig) => (process.env[cfg.baseUrlEnv] || cfg.defaultBaseUrl).replace(/\/$/, '');
export function credsFor(cfg: ProjectConfig, role: string) {
  const c = cfg.credentials[role];
  if (!c) return undefined;
  const username = process.env[c.usernameEnv], password = process.env[c.passwordEnv];
  return username && password ? { username, password } : undefined;
}

// ---------------- masking ----------------
/** Names of students in fixture CSVs are treated as PII and masked in stored evidence/logs. */
let namesCache: string[] | undefined;
const sensitiveNames = () => (namesCache ??= readSensitiveNames());
function readSensitiveNames(): string[] {
  const dir = path.join(ROOT, 'target-app', 'fixtures');
  if (!fs.existsSync(dir)) return [];
  const names = new Set<string>();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.csv'))) {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).filter(Boolean);
    const head = lines[0]?.split(',').map((h) => h.trim().toLowerCase()) ?? [];
    const [f1, l1, full] = ['first_name', 'last_name', 'name'].map((h) => head.indexOf(h));
    for (const l of lines.slice(1)) {
      const c = l.split(',').map((x) => x.trim());
      if (full >= 0 && c[full]) names.add(c[full]);
      if (f1 >= 0 && l1 >= 0 && c[f1] && c[l1]) names.add(`${c[f1]} ${c[l1]}`).add(`${c[f1]},${c[l1]}`); // page text and raw CSV; single names are too common to blank out
    }
  }
  return [...names];
}
export function mask(text: string): string {
  let out = text
    .replace(/("(?:password|token|authorization|cookie|set-cookie|guardian_email)"\s*:\s*)"[^"]*"/gi, '$1"***"')
    .replace(/(password|token|passwd|secret)=([^&\s"]+)/gi, '$1=***')
    .replace(/Bearer [A-Za-z0-9._-]+/g, 'Bearer ***')
    .replace(/((?:session|sid)=)[A-Za-z0-9]+/g, '$1***');
  for (const n of sensitiveNames()) out = out.split(n).join('***');
  return out;
}

export function log(agent: string, msg: string) { console.log(`[${agent}] ${msg}`); }
