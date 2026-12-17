import { AgentCtx, baseUrl, credsFor, loadConfig, log, writeJson } from './common';

export async function run({ project, runId }: AgentCtx) {
  const cfg = loadConfig(project);
  const url = baseUrl(cfg);
  log('setup', `project=${project} target=${url}`);
  try {
    const r = await fetch(url + cfg.loginPath, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    if (r.status >= 500) throw new Error(`HTTP ${r.status}`);
  } catch (e) {
    throw new Error(`Target app is not reachable at ${url} (${(e as Error).message}). Start it first, e.g. "npm run app".`);
  }
  const admin = credsFor(cfg, 'admin');
  if (!admin) {
    throw new Error(`Admin credentials missing: set ${cfg.credentials.admin?.usernameEnv} and ${cfg.credentials.admin?.passwordEnv} in .env`);
  }
  const res = await fetch(url + cfg.loginApiPath, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) });
  if (!res.ok) throw new Error(`Login failed for the configured admin user (HTTP ${res.status}). Check the credentials in .env.`);
  const teacher = credsFor(cfg, 'teacher');
  writeJson(runId, 'setup.json', { project, baseUrl: url, reachable: true, adminLogin: 'ok', teacherConfigured: !!teacher, checkedAt: new Date().toISOString() });
  log('setup', 'target reachable, admin login ok');
}
