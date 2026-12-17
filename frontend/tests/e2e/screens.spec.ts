import { PROJECT, RUN, expect, openDemo, test } from './helpers'

test.describe('App Map', () => {
  test('renders screens with API badges; a journey highlights its path', async ({ page }) => {
    await openDemo(page, `${RUN}/map`)
    const map = page.getByTestId('app-map')
    await expect(map.locator('[data-testid^="screen-node-"]')).toHaveCount(6)
    await expect(page.getByTestId('screen-node-sc-add-school')).toContainText('POST')
    await expect(page.getByTestId('screen-node-sc-add-school')).toContainText('7 fields')
    await expect(page.getByTestId('time-limit')).toContainText('15 min')

    await page.getByTestId('journey-j-onboarding').click()
    await expect(page.getByTestId('journey-j-onboarding')).toHaveAttribute('aria-pressed', 'true')
    for (const id of ['sc-login', 'sc-schools', 'sc-add-school', 'sc-upload']) {
      await expect(page.getByTestId(`screen-node-${id}`)).toHaveAttribute('data-highlighted', 'true')
    }
    await expect(page.getByTestId('screen-node-sc-dashboard')).toHaveAttribute('data-dimmed', 'true')
    await expect(page.getByTestId('not-found')).toContainText('REQ-05')
  })

  test('a screen shows its fields, API calls and the actions the agent did not take', async ({ page }) => {
    await openDemo(page, `${RUN}/map`)
    await page.getByTestId('screen-node-sc-add-school').click()
    const details = page.getByTestId('screen-details')
    await expect(details).toContainText('Add School')
    await expect(details).toContainText('Principal email')
    await expect(details).toContainText('/api/schools')
    await details.getByRole('button', { name: 'Close screen details' }).click()

    await page.getByTestId('screen-sc-schools').click()
    await expect(page.getByTestId('skipped-actions')).toContainText('Delete school')
  })

  test('nodes appear as the explorer discovers them during a live replay', async ({ page }) => {
    await openDemo(page, PROJECT, 'speed=4')
    await page.getByTestId('autopilot').click()
    await page.getByRole('button', { name: 'Start investigation' }).click()
    await expect(page.getByTestId('run-status')).toHaveText('Investigating')
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'App Map' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'What the Explorer found' })).toBeVisible()
    const nodes = page.getByTestId('app-map').locator('[data-testid^="screen-node-"]')
    await expect(nodes.first()).toBeVisible({ timeout: 8000 })
    await expect(nodes).toHaveCount(6, { timeout: 10_000 })
  })
})

test.describe('Run Results', () => {
  test('UI and API side by side with origin, checks, flaky badge and filters', async ({ page }) => {
    await openDemo(page, `${RUN}/results`)
    const s1 = page.getByTestId('result-S1')
    await expect(s1.getByTestId('ui-result')).toHaveAttribute('data-status', 'failed')
    await expect(s1.getByTestId('api-result')).toHaveAttribute('data-status', 'failed')
    await expect(s1).toContainText('Starts in backend')
    await expect(s1.getByTestId('api-checks')).toBeVisible()
    await expect(page.getByTestId('result-S2')).toContainText('UI only')
    await expect(page.getByTestId('result-S4')).toContainText('Flaky')

    await page.getByTestId('filter-script_issue').click()
    await expect(page.getByTestId('results-list').locator('li[data-testid^="result-"]')).toHaveCount(1)
    await expect(page.getByTestId('result-S2')).toBeVisible()
    await page.getByTestId('filter-all').click()
    await expect(page.getByTestId('results-list').locator('li[data-testid^="result-"]')).toHaveCount(7)
    await expect(page.getByTestId('run-compare')).toContainText('first run')
  })

  test('regression rerun compares with the run it came from', async ({ page }) => {
    test.setTimeout(60_000)
    await openDemo(page, PROJECT, 'speed=8')
    await page.getByTestId('rerun-regression').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Regression run' })).toBeVisible()
    for (const a of ['reader', 'explorer', 'planner', 'generator']) await expect(page.getByTestId(`agent-${a}`)).toHaveAttribute('data-state', 'skipped')
    await expect(page.getByTestId('agent-healer')).toHaveAttribute('data-state', 'done', { timeout: 30_000 })
    await expect(page.getByTestId('activity-feed')).toContainText('instead of a duplicate')
    await expect(page.getByTestId('counter-llm-tokens')).toContainText('2,940')

    await page.getByRole('link', { name: /Compare results with run-0142/ }).click()
    await expect(page.getByTestId('run-compare')).toContainText('run-0142')
    await expect(page.getByTestId('compare-new')).toContainText('S7')
    await expect(page.getByTestId('compare-fixed')).toContainText('S2')
    await expect(page.getByTestId('compare-still')).toContainText('S1')
    await expect(page.getByTestId('compare-flaky')).toContainText('0')
    await expect(page.getByTestId('result-S2')).toContainText('healed locator')
    // Low-confidence verdict is flagged for review
    await expect(page.getByTestId('result-S7')).toContainText('Needs review')
  })
})

test.describe('Scenarios and coverage', () => {
  test('finished run: scenarios grouped by journey, locked, with approved coverage', async ({ page }) => {
    await openDemo(page, `${RUN}/scenarios`)
    await expect(page.getByRole('heading', { name: /School onboarding journey/ })).toBeVisible()
    await expect(page.locator('article[data-testid^="scenario-S"]')).toHaveCount(7)
    await expect(page.getByTestId('scenario-S4')).toContainText('edge')
    await expect(page.getByTestId('scenarios-locked')).toContainText('Changes apply to the next run')
    await expect(page.getByTestId('locked-S1')).toBeDisabled()

    await expect(page.getByTestId('coverage-REQ-05')).toHaveAttribute('data-uncovered', 'true')
    await expect(page.getByTestId('coverage-REQ-01')).toHaveAttribute('data-uncovered', 'false')
    await expect(page.getByTestId('coverage-summary')).toContainText('4 of 5 requirements covered')
    await expect(page.getByTestId('coverage-matrix')).toContainText('Not found in the app')
  })

  test('while the Planner waits: approve, reject with a comment and edit inline', async ({ page }) => {
    test.setTimeout(60_000)
    await openDemo(page, PROJECT, 'speed=8')
    await page.getByRole('button', { name: 'Start investigation' }).click()
    await expect(page.getByTestId('agent-planner')).toHaveAttribute('data-state', 'waiting', { timeout: 20_000 })
    await page.getByTestId('agent-planner-review').click()
    await expect(page.getByTestId('coverage-summary')).toContainText('7 scenarios waiting for review')

    await page.getByTestId('scenario-S1').getByRole('button', { name: 'Approve' }).click()
    await expect(page.getByTestId('toast').first()).toContainText('Nothing was saved to a backend')
    await expect(page.getByTestId('scenario-S1')).toHaveAttribute('data-status', 'approved')

    await page.getByTestId('scenario-S6').getByRole('button', { name: 'Reject' }).click()
    await page.getByRole('dialog').getByRole('textbox').fill('Covered by the API test')
    await page.getByRole('dialog').getByRole('button', { name: 'Reject scenario' }).click()
    await expect(page.getByTestId('scenario-S6')).toHaveAttribute('data-status', 'rejected')
    await expect(page.getByTestId('scenario-S6')).toContainText('Covered by the API test')

    const card = page.getByTestId('scenario-S2')
    await card.getByRole('button', { name: 'Edit S2' }).click()
    await card.getByRole('textbox', { name: 'Title' }).fill('Submit the school form with required fields empty (edited)')
    await card.getByRole('button', { name: 'Save' }).click()
    await expect(card).toContainText('(edited)')
    await expect(page.getByTestId('approve-scenarios')).toContainText('Continue with 1 approved')
  })

  test('live mode without a backend shows an honest state', async ({ page }) => {
    await page.goto(`${RUN}/scenarios?demo=0`)
    await expect(page.getByTestId('error-state')).toBeVisible()
  })
})

test.describe('Test Code', () => {
  test('file tree, read-only Monaco, locator check and masked test data', async ({ page }) => {
    await openDemo(page, `${RUN}/code`)
    await expect(page.getByTestId('runs-without-ai')).toContainText('npx playwright test')
    await expect(page.getByTestId('locator-check')).toHaveAttribute('data-ok', 'true')
    await expect(page.getByTestId('open-file')).toHaveText('tests/specs/school-onboarding.spec.ts')
    await expect(page.getByTestId('monaco').locator('.view-lines')).toContainText('School onboarding', { timeout: 15_000 })

    await page.getByTestId('file-tree').getByRole('button', { name: 'students.csv', exact: true }).click()
    await expect(page.getByTestId('open-file')).toHaveText('tests/data/students.csv')
    const lines = page.getByTestId('monaco').locator('.view-lines')
    await expect(lines).toContainText('A•••• M••••')
    await expect(lines).not.toContainText('Aarav Mehta')
  })

  test('save to repository asks first and shows the branch (demo: nothing pushed)', async ({ page }) => {
    await openDemo(page, `${RUN}/code`)
    await page.getByTestId('save-to-repo').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('nothing is pushed to Git')
    await dialog.getByRole('button', { name: 'Commit to a branch' }).click()
    await expect(page.getByTestId('saved-branch')).toContainText('qa/run-0142-generated-tests')
    await expect(page.getByTestId('saved-branch')).toContainText('nothing pushed')
  })
})

test.describe('Runs History', () => {
  test('lists runs with pass rate, trend, tokens and type', async ({ page }) => {
    await openDemo(page, '/runs')
    const table = page.getByTestId('runs-table')
    await expect(table.locator('tbody tr')).toHaveCount(5)
    const bp = page.getByTestId('run-row-run-0142')
    await expect(bp).toContainText('79%')
    await expect(bp).toContainText('Exploration')
    await expect(bp).toContainText('51,040')
    // Summary-only sample runs are listed but not openable
    await expect(page.getByTestId('run-row-run-0095').getByRole('link')).toHaveCount(0)
    await bp.getByRole('link', { name: 'run-0142', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Investigation' })).toBeVisible()
  })

  test('project history lists only that project', async ({ page }) => {
    await openDemo(page, `${PROJECT}/runs`)
    await expect(page.getByTestId('runs-table').locator('tbody tr')).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1, name: 'Past runs' })).toBeVisible()
  })
})
