import { test as base, expect, APIRequestContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { creds, Role } from './support/creds';

/** Attach JSON as a file (not inline) so reporters expose a path the agents can read. */
async function attachJson(testInfo: import('@playwright/test').TestInfo, name: string, data: unknown) {
  const p = testInfo.outputPath(name);
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
  await testInfo.attach(name, { path: p, contentType: 'application/json' });
}

type NetRecord = { method: string; url: string; status: number; durationMs: number; correlationId?: string; at: string };
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'fetch'];

/**
 * Shared fixtures used by every generated test:
 *  - contextOptions: records a HAR per test
 *  - page: captures console errors + responses (with x-correlation-id) -> attachments
 *  - request: same network capture for API tests
 *  - fixturePath: absolute path to target-app/fixtures/<file>
 *  - apiLogin: logs in through the API and returns bearer headers
 */
export const test = base.extend<{
  netLog: NetRecord[];
  fixturePath: (file: string) => string;
  apiLogin: (role?: Role) => Promise<{ Authorization: string }>;
}>({
  // one shared network log per test (browser + API-setup calls) -> a single network.json attachment
  netLog: async ({}, use, testInfo) => {
    const net: NetRecord[] = [];
    await use(net);
    await attachJson(testInfo, 'network.json', net);
  },
  contextOptions: async ({}, use, testInfo) => {
    await use({ recordHar: { path: testInfo.outputPath('network.har'), content: 'omit' } });
  },
  page: async ({ page, netLog: net }, use, testInfo) => {
    const consoleErrors: string[] = [];
    page.on('response', (r) =>
      net.push({ method: r.request().method(), url: r.url(), status: r.status(), durationMs: Math.max(0, Math.round(r.request().timing().responseStart)), correlationId: r.headers()['x-correlation-id'], at: new Date().toISOString() }));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push(String(e)));
    await use(page);
    await attachJson(testInfo, 'console.json', consoleErrors);
  },
  request: async ({ request, netLog: net }, use) => {
    const proxy = new Proxy(request, {
      get(target, prop: string) {
        const value = (target as any)[prop];
        if (METHODS.includes(prop)) {
          return async (...args: any[]) => {
            const t0 = Date.now();
            const res = await value.apply(target, args);
            net.push({ method: prop === 'fetch' ? (args[1]?.method || 'GET').toUpperCase() : prop.toUpperCase(), url: res.url(), status: res.status(), durationMs: Date.now() - t0, correlationId: res.headers()['x-correlation-id'], at: new Date().toISOString() });
            return res;
          };
        }
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }) as APIRequestContext;
    await use(proxy);
  },
  fixturePath: async ({}, use) => use((file) => path.resolve(__dirname, '..', 'target-app', 'fixtures', file)),
  apiLogin: async ({ request }, use) => {
    await use(async (role: Role = 'admin') => {
      const res = await request.post('/api/login', { data: creds[role] });
      expect(res.status(), 'API login should succeed').toBe(200);
      return { Authorization: `Bearer ${(await res.json()).token}` };
    });
  },
});
export { expect };
