import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PROJECT, RUN, expect, openDemo, test } from './helpers'

const ROUTES = ['/projects', '/projects/new', PROJECT, `${PROJECT}/settings`, `${PROJECT}/runs`, '/runs', RUN, `${RUN}/map`, `${RUN}/scenarios`, `${RUN}/code`, `${RUN}/results`, `${RUN}/cases/S1`]

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

test('demo mode makes no API calls and keeps only UI flags in storage', async ({ page, baseURL }) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (['xhr', 'fetch', 'eventsource'].includes(r.resourceType())) requests.push(r.url())
  })
  for (const route of ROUTES) {
    await openDemo(page, route)
    await expect(page.locator('main h1').first()).toBeVisible()
  }
  expect(requests.filter((u) => !u.startsWith(baseURL!)), 'no backend requests in demo mode').toEqual([])
  expect(requests.filter((u) => u.includes('/api/')), 'no /api calls in demo mode').toEqual([])
  const keys = await page.evaluate(() => Object.keys(localStorage))
  expect(keys).toEqual(['qa.demoMode'])
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([])
})

test('live mode without a backend shows "Backend not connected" and no sample data', async ({ page }) => {
  for (const route of ROUTES) {
    await page.goto(`${route}?demo=0`)
    await expect(page.getByTestId('error-state').first()).toBeVisible()
    await expect(page.getByTestId('demo-banner')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText('(sample)')
    await expect(page.locator('body')).not.toContainText('Brightpath')
  }
})

test('source code: no console logging, services never import demo data', async () => {
  const files = walk('src').filter((f) => /\.(ts|tsx)$/.test(f))
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    expect(src, `${f} must not log`).not.toMatch(/\bconsole\.(log|info|warn|error|debug)\(/)
    if (f.includes(`src${'/'}services`)) expect(src, `${f} must not import demo data`).not.toMatch(/from ['"]@\/demo|\.\.\/demo/)
  }
})
