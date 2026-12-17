import type { Page } from '@playwright/test'
import { expect, test } from './helpers'

const USER = { email: 'admin@example.test', role: 'admin' }

/** Mocks the API: one account, signed out at first. */
async function mockApi(page: Page) {
  let signedIn = false
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/session') return route.fulfill({ json: { user: signedIn ? USER : null } })
    if (path === '/api/auth/logout') {
      signedIn = false
      return route.fulfill({ json: { ok: true } })
    }
    if (path === '/api/auth/login') {
      signedIn = route.request().postDataJSON().password === 'right-password'
      return signedIn ? route.fulfill({ json: { user: USER } }) : route.fulfill({ status: 401, json: { message: 'Wrong email or password' } })
    }
    return route.fulfill({ json: [] })
  })
}

async function signIn(page: Page, password: string) {
  await page.getByLabel('Email').fill(USER.email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test.describe('Portal login', () => {
  test('a wrong password shows an error; the right one opens the page that was asked for', async ({ page }) => {
    await mockApi(page)
    await page.goto('/projects/new')
    await signIn(page, 'wrong')
    await expect(page.getByRole('alert')).toContainText('Wrong email or password')
    await expect(page.getByLabel('Password')).toHaveValue('')

    await signIn(page, 'right-password')
    await expect(page.getByRole('heading', { level: 1, name: 'Add a project' })).toBeVisible()

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  })

  test('Demo mode needs no login', async ({ page }) => {
    await mockApi(page)
    await page.goto('/projects?demo=1')
    await expect(page.getByTestId('demo-banner')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible()
  })
})
