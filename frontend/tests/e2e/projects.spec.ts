import type { Page } from '@playwright/test'
import { PROJECT, expect, openDemo, test } from './helpers'

const next = (page: Page) => page.getByTestId('next-step').click()
const step = (page: Page) => page.getByTestId('project-form')

/** Fill the two test-login passwords and walk from step 2 to Review. */
async function passwordsThenReview(page: Page) {
  await expect(step(page)).toHaveAttribute('data-step', 'Test logins')
  await page.getByTestId('password-0').fill('admin-pass-1')
  await page.getByTestId('password-1').fill('teacher-pass-2')
  for (let i = 0; i < 5; i++) await next(page)
  await expect(step(page)).toHaveAttribute('data-step', 'Review')
}

test.describe('Projects', () => {
  test('lists projects with pass rate and runs; Add project opens the wizard', async ({ page }) => {
    await openDemo(page, '/projects')
    await expect(page.getByTestId('project-list').locator('li[data-testid^="project-card-"]')).toHaveCount(2)
    const bp = page.getByTestId('project-card-prj-brightpath')
    await expect(bp).toContainText('Brightpath Schools (sample)')
    await expect(bp).toContainText('79%')
    await expect(page.getByTestId('project-card-prj-northwind')).toContainText('Sample: run summaries only')
    await page.getByTestId('add-project').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Add a project' })).toBeVisible()
  })

  test('wizard validates each step: URL, not-production, logins, paths and file types', async ({ page }) => {
    await openDemo(page, '/projects/new')
    await page.getByLabel('Project name').fill('')
    await page.getByLabel('App URL').fill('not a url')
    await next(page)
    await expect(page.getByText('Give the project a name')).toBeVisible()
    await expect(page.getByText('Enter a full URL starting with http:// or https://')).toBeVisible()
    await expect(page.getByText('Confirm this is a test or staging environment')).toBeVisible()

    await page.getByLabel('Project name').fill('Payroll')
    await page.getByLabel('App URL').fill('https://payroll.acme.com')
    await expect(page.getByTestId('production-warning')).toBeVisible()
    await page.getByLabel('App URL').fill('https://staging.brightpath.example')
    await expect(page.getByTestId('production-warning')).toHaveCount(0)
    await page.getByTestId('not-production').click()
    await next(page)

    // Test logins: password is required, hidden by default and never stored by the browser
    await expect(step(page)).toHaveAttribute('data-step', 'Test logins')
    await next(page)
    await expect(page.getByText('Enter this user’s password').first()).toBeVisible()
    const pw = page.getByTestId('password-0')
    await pw.fill('s3cret-value')
    await expect(pw).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Show password' }).first().click()
    await expect(pw).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Hide password' }).first().click()
    await page.getByTestId('password-1').fill('second-pass')
    await next(page)

    // Requirements: documents only
    await expect(step(page)).toHaveAttribute('data-step', 'Requirements')
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles([
        { name: 'requirements.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
        { name: 'notes.doc', mimeType: 'application/msword', buffer: Buffer.from('x') },
      ])
    await expect(page.getByText('requirements.pdf')).toBeVisible()
    await expect(page.getByText(/notes\.doc: only \.pdf, \.docx, \.md, \.markdown, \.txt files/)).toBeVisible()
    await next(page)

    // Scope: paths must start with /
    const paths = page.getByLabel('Allowed URL paths')
    await paths.fill('reports')
    await paths.press('Enter')
    await expect(page.getByText('Paths start with “/”')).toBeVisible()
    await paths.fill('/reports')
    await paths.press('Enter')
    await expect(page.getByText('/reports', { exact: true })).toBeVisible()
    await page.getByLabel('Exploration time limit (minutes)').fill('90')
    await next(page)
    await expect(page.getByText('Between 1 and 60 minutes')).toBeVisible()

    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie)
    expect(stored).not.toContain('s3cret-value')
  })

  test('saving checks the URL and logins first; a failed check saves nothing', async ({ page }) => {
    await openDemo(page, '/projects/new')
    await page.getByLabel('App URL').fill('https://staging.other-app.example')
    await page.getByTestId('not-production').click()
    await next(page)
    await passwordsThenReview(page)
    await page.getByTestId('save-project').click()
    const check = page.getByTestId('connection-check')
    await expect(check).toHaveAttribute('data-ok', 'false')
    await expect(check).toContainText('Unreachable')
    await expect(page.getByText('Nothing was saved.')).toBeVisible()
    await expect(page).toHaveURL(/\/projects\/new/)

    await page.goto('/projects')
    await expect(page.getByTestId('project-list').locator('li[data-testid^="project-card-"]')).toHaveCount(2)
  })

  test('wrong test login fails the connection check with a clear reason', async ({ page }) => {
    await openDemo(page, '/projects/new')
    await page.getByTestId('not-production').click()
    await next(page)
    await page.getByLabel('Username').first().fill('nobody@brightpath.example')
    await page.getByTestId('password-0').fill('x')
    await page.getByTestId('password-1').fill('y')
    await page.getByRole('button', { name: 'Check connection' }).click()
    const check = page.getByTestId('connection-check')
    await expect(check).toHaveAttribute('data-ok', 'false')
    // The username is masked even in the error
    await expect(check).toContainText('Login failed: the sample app has no user n•••@brightpath.example')
  })

  test('from scratch: create a project, pause at checkpoints, approve, then rerun regression', async ({ page }) => {
    test.setTimeout(120_000)
    await openDemo(page, '/projects', 'sample=fresh&speed=8')
    await expect(page.getByTestId('project-list').locator('li[data-testid^="project-card-"]')).toHaveCount(1)
    await page.getByTestId('add-project').click()
    await page.getByTestId('not-production').click()
    await next(page)
    await passwordsThenReview(page)
    await expect(page.getByTestId('project-review')).toContainText('qa.admin@brightpath.example')
    await page.getByTestId('save-project').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Brightpath Schools (sample)' })).toBeVisible()
    await expect(page.getByTestId('toast').first()).toContainText('Nothing was saved to a backend')
    // Passwords are write-only: the summary only says they are set
    await expect(page.getByTestId('project-summary')).not.toContainText('admin-pass-1')

    // Approval mode (Autopilot off): the Planner stops at the scenarios checkpoint
    await page.getByRole('button', { name: 'Start investigation' }).click()
    await expect(page.getByTestId('run-status')).toHaveText('Investigating')
    await expect(page.getByTestId('agent-planner')).toHaveAttribute('data-state', 'waiting', { timeout: 20_000 })
    await expect(page.getByTestId('agent-generator')).toHaveAttribute('data-state', 'idle')
    await page.getByTestId('agent-planner-review').click()

    await expect(page.getByTestId('scenarios-checkpoint')).toBeVisible()
    await page.getByTestId('scenario-S6').getByRole('button', { name: 'Reject' }).click()
    await page.getByRole('dialog').getByRole('textbox').fill('Duplicate names are covered by the API test')
    await page.getByRole('dialog').getByRole('button', { name: 'Reject scenario' }).click()
    await expect(page.getByTestId('scenario-S6')).toHaveAttribute('data-status', 'rejected')
    await page.getByTestId('approve-all').click()
    await expect(page.getByTestId('coverage-summary')).toContainText('of 5 requirements covered')
    await page.getByTestId('approve-scenarios').click()
    await page.getByRole('dialog').getByRole('button', { name: /Continue with 6 approved/ }).click()
    await expect(page.getByTestId('scenarios-locked')).toBeVisible()

    // Jira auto-creation is off by default: the Reporter's draft waits for approval (US-08 AC3)
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Mission Control' }).click()
    await expect(page.getByTestId('agent-reporter')).toHaveAttribute('data-state', 'waiting', { timeout: 40_000 })
    await expect(page.getByTestId('checkpoint-tickets')).toHaveAttribute('data-status', 'waiting')
    await page.getByTestId('approve-tickets').click()
    await expect(page.getByRole('dialog')).toContainText('nothing is sent to Jira')
    await page.getByRole('dialog').getByRole('button', { name: 'Approve and file' }).click()

    // …and again before the Healer opens pull requests
    await expect(page.getByTestId('agent-healer')).toHaveAttribute('data-state', 'waiting', { timeout: 30_000 })
    await expect(page.getByTestId('checkpoint-fixes')).toHaveAttribute('data-status', 'waiting')
    await page.getByTestId('approve-fixes').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Approve pull requests' }).click()
    await expect(page.getByTestId('agent-healer')).toHaveAttribute('data-state', 'done', { timeout: 15_000 })
    await expect(page.getByTestId('run-status')).toHaveText('Completed')

    // Rerun the saved suite and compare
    await page.getByRole('link', { name: /Brightpath Schools \(sample\)/ }).first().click()
    await page.getByTestId('rerun-regression').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Regression run' })).toBeVisible()
    await expect(page.getByTestId('agent-explorer')).toHaveAttribute('data-state', 'skipped')
    await expect(page.getByTestId('agent-healer')).toHaveAttribute('data-state', 'done', { timeout: 30_000 })
    await page.getByRole('link', { name: /Compare results with/ }).click()
    await expect(page.getByTestId('run-compare')).toContainText('Regression vs')
  })

  test('project settings never show saved secrets', async ({ page }) => {
    await openDemo(page, `${PROJECT}/settings`)
    await expect(page.getByTestId('project-review')).toBeVisible()
    await page.getByRole('button', { name: /Test logins/ }).click()
    await expect(page.getByTestId('password-0-set')).toContainText('Set')
    await page.getByRole('button', { name: 'Replace password' }).first().click()
    await expect(page.getByTestId('password-0')).toHaveValue('')
  })

  test('live mode without a backend: the wizard works but nothing can be checked or saved', async ({ page }) => {
    await page.goto('/projects/new?demo=0')
    await expect(page.getByTestId('error-state')).toHaveAttribute('data-kind', 'not_configured')
    await expect(page.getByLabel('Project name')).toHaveValue('')
    await page.getByLabel('Project name').fill('Payroll')
    await page.getByLabel('App URL').fill('https://staging.payroll.example')
    await page.getByTestId('not-production').click()
    await next(page)
    await expect(page.getByRole('button', { name: 'Check connection' })).toBeDisabled()
  })
})
