import { PROJECT, RUN, expect, openDemo, test } from './helpers'

test.describe('Mission Control', () => {
  test('headline counters show the finished sample run', async ({ page }) => {
    await openDemo(page, RUN)
    await expect(page.getByTestId('counter-screens-found')).toContainText('6')
    await expect(page.getByTestId('counter-scenarios')).toContainText('7')
    await expect(page.getByTestId('counter-tests-passed')).toContainText('11')
    await expect(page.getByTestId('counter-tests-failed')).toContainText('3')
    await expect(page.getByTestId('counter-defects')).toContainText('1')
    await expect(page.getByTestId('counter-tickets')).toContainText('1')
    await expect(page.getByTestId('counter-llm-tokens')).toContainText('51,040')
    await expect(page.getByTestId('agent-healer')).toHaveAttribute('data-state', 'done')
    await expect(page.getByTestId('run-meta')).toContainText('Approval mode')
    // Decided checkpoints collapse to one line
    await expect(page.getByTestId('checkpoint-scenarios')).toHaveAttribute('data-status', 'approved')
  })

  test('Autopilot replays the whole pipeline without stopping', async ({ page }) => {
    test.setTimeout(60_000)
    await openDemo(page, PROJECT, 'speed=4')
    await page.getByTestId('autopilot').click()
    await expect(page.getByTestId('start-investigation')).toContainText('Runs end to end')
    await page.getByRole('button', { name: 'Start investigation' }).click()
    await expect(page.getByTestId('run-status')).toHaveText('Investigating')
    await expect(page.getByTestId('agent-explorer')).toHaveAttribute('data-state', 'running', { timeout: 8000 })
    await expect(page.getByTestId('agent-planner')).toHaveAttribute('data-state', 'idle')
    await expect(page.getByTestId('activity-feed')).toContainText('Discovered Login')
    await expect(page.getByTestId('agent-healer')).toHaveAttribute('data-state', 'done', { timeout: 30_000 })
    await expect(page.getByTestId('run-status')).toHaveText('Completed')
    await expect(page.getByTestId('counter-tests-failed')).toContainText('3')
    await expect(page.getByTestId('activity-feed')).toContainText("Updated AddSchoolPage.ts to getByTestId('save-school')")
    await expect(page.getByTestId('approvals')).toHaveCount(0)
  })

  test('rejecting the scripts checkpoint sends them back with your comment', async ({ page }) => {
    test.setTimeout(60_000)
    await openDemo(page, `${PROJECT}/settings`, 'speed=8')
    // Turn on the scripts checkpoint for this project
    const steps = page.getByRole('navigation', { name: 'Project setup steps' })
    await steps.getByRole('button', { name: 'Checkpoints' }).click()
    await page.getByTestId('checkpoint-settings').getByText('Scripts', { exact: true }).click()
    await steps.getByRole('button', { name: 'Review' }).click()
    await page.getByTestId('save-project').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Brightpath Schools (sample)' })).toBeVisible()

    await page.getByRole('button', { name: 'Start investigation' }).click()
    await expect(page.getByTestId('agent-planner')).toHaveAttribute('data-state', 'waiting', { timeout: 20_000 })
    // Nothing is approved yet, so the run can't continue from here
    await expect(page.getByTestId('approve-scenarios')).toBeDisabled()
    await page.getByTestId('agent-planner-review').click()
    await page.getByTestId('approve-all').click()
    await page.getByTestId('approve-scenarios').click()
    await page.getByRole('dialog').getByRole('button', { name: /Continue with 7 approved/ }).click()
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Mission Control' }).click()
    await expect(page.getByTestId('agent-generator')).toHaveAttribute('data-state', 'waiting', { timeout: 20_000 })

    await page.getByTestId('reject-scripts').click()
    await page.getByTestId('reject-comment').fill('Use data-testid locators only')
    await page.getByRole('dialog').getByRole('button', { name: 'Reject' }).click()
    await expect(page.getByTestId('activity-feed')).toContainText('Revising the scripts with your comment: “Use data-testid locators only”')
    await expect(page.getByTestId('agent-generator')).toHaveAttribute('data-state', 'waiting', { timeout: 10_000 })
    await expect(page.getByTestId('checkpoint-scripts')).toHaveAttribute('data-status', 'waiting')
  })

  test('live mode without a backend shows an honest state and never fakes a run', async ({ page }) => {
    await page.goto(`${RUN}?demo=0`)
    await expect(page.getByTestId('error-state').first()).toHaveAttribute('data-kind', 'not_configured')
    await expect(page.getByTestId('agent-reader')).toHaveAttribute('data-state', 'idle')
    await expect(page.locator('body')).not.toContainText('(sample)')
  })
})
