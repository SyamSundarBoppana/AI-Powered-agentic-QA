import { test as base, expect, type Page } from '@playwright/test'

export const RUN = '/runs/run-0142'
export const PROJECT = '/projects/prj-brightpath'

/** Opens a path with Demo mode on (sample data, scripted replay). Extra query params are appended. */
export async function openDemo(page: Page, path = '/projects', params = '') {
  const sep = path.includes('?') ? '&' : '?'
  await page.goto(`${path}${sep}demo=1${params ? `&${params}` : ''}`)
}

/** Fails the test on uncaught page errors and React console errors. */
export const test = base.extend<{ failOnPageError: void }>({
  failOnPageError: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error' && /Warning:|Error:/.test(m.text())) errors.push(m.text().slice(0, 300))
      })
      await use()
      expect(errors, 'uncaught page errors').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
