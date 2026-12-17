import { PROJECT, RUN, expect, openDemo, test } from './helpers'

test.describe('Case File', () => {
  test('backend defect: stamp, confidence, explanation, next step and correlated evidence', async ({ page }) => {
    await openDemo(page, `${RUN}/cases`)
    await expect(page).toHaveURL(/\/cases\/S1$/)
    await expect(page.getByTestId('verdict-stamp')).toContainText('Backend defect')
    await expect(page.getByRole('meter', { name: 'Confidence' })).toHaveAttribute('aria-valuenow', '92')
    await expect(page.getByTestId('explanation')).toContainText('The server crashes while creating the school')
    await expect(page.getByTestId('next-action')).toContainText('Raise a Jira bug for the backend team')

    const timeline = page.getByTestId('evidence-timeline')
    await expect(timeline).toContainText("Click 'Save school'")
    await expect(timeline).toContainText('/api/schools')
    await expect(timeline).toContainText('500')
    // UI step, network request and server log all carry the same correlation id
    await expect(timeline.getByTitle('Correlation id')).toHaveCount(3)
    await expect(timeline.getByTitle('Correlation id').first()).toHaveText('c0rr-7f3a9e21')
    await expect(page.getByTestId('server-log')).toContainText('school.service.ts:58')
  })

  test('evidence tabs mask secrets and personal data; the HAR file is downloadable', async ({ page }) => {
    await openDemo(page, `${RUN}/cases/S1`)
    const tabs = page.getByTestId('evidence-tabs')
    await tabs.getByRole('tab', { name: 'Network' }).click()
    await expect(page.getByTestId('har-download')).toHaveAttribute('href', '/demo/evidence/s1-network.har')
    const har = page.getByTestId('har-table')
    await har.getByRole('row').filter({ hasText: '500' }).first().click()
    await expect(har).toContainText('a•••@brightpath.example')
    await expect(har).not.toContainText('anita.rao@')
    await expect(har).not.toContainText('eyJhbGciOiJIUzI1NiJ9')
    await expect(har).not.toContainText('7946 0958')

    await tabs.getByRole('tab', { name: 'Console' }).click()
    await expect(page.getByTestId('console-log')).toContainText('500 (Internal Server Error)')

    await tabs.getByRole('tab', { name: 'Video' }).click()
    await expect(tabs).toContainText('The sample data has no video')

    await tabs.getByRole('tab', { name: 'Screenshot' }).click()
    await page.getByRole('button', { name: 'Open screenshot full size' }).click()
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect(page.getByRole('dialog')).toContainText('150%')
  })

  test('sample HAR file is valid and masked', async ({ request }) => {
    const res = await request.get('/demo/evidence/s1-network.har')
    expect(res.ok()).toBe(true)
    const body = await res.text()
    const har = JSON.parse(body)
    expect(har.log.version).toBe('1.2')
    expect(har.log.comment).toContain('SAMPLE DATA')
    expect(body).not.toContain('anita.rao@')
  })

  test('ticket preview shows the sample Jira key and never offers a real submit', async ({ page }) => {
    await openDemo(page, `${RUN}/cases/S1`)
    await page.getByRole('button', { name: /View ticket SCH-142/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByTestId('ticket-preview')).toContainText('POST /api/schools returns 500')
    await expect(dialog).toContainText('Steps to reproduce')
    await expect(dialog).toContainText('Root cause')
    await expect(dialog).toContainText(/critical/i)
    await expect(dialog).toContainText('Demo mode never files anything in Jira')
    await expect(dialog.getByTestId('jira-key')).toContainText('SCH-142')
    await expect(dialog.getByTestId('jira-key')).toContainText('sample ticket')
    await expect(dialog.getByRole('button', { name: /Open in Jira/ })).toBeDisabled()
  })

  test('backend defect: the proposed code fix is linked to the ticket and never merged', async ({ page }) => {
    await openDemo(page, `${RUN}/cases/S1`)
    await page.getByTestId('open-fix').click()
    const fix = page.getByTestId('heal-app')
    await expect(fix).toContainText('Linked to SCH-142')
    await expect(fix).toContainText('district.timezone?.name ?? DEFAULT_TIMEZONE')
    await expect(fix).toContainText('fix/sch-142-missing-timezone')
    await expect(fix).toContainText('Never merged automatically')
    await expect(fix.getByTestId('pr-status')).toContainText('awaiting review (sample)')
    await expect(page).toHaveURL(/heal=1/)
  })

  test('script issue: self-heal shows the locator diff, branch and the passing re-run', async ({ page }) => {
    await openDemo(page, `${RUN}/cases/S2`)
    await expect(page.getByTestId('verdict-stamp')).toContainText('Script issue')
    await expect(page.getByTestId('next-action')).toContainText('Self-heal the script. No bug raised.')
    await page.getByTestId('open-heal').click()
    const heal = page.getByTestId('heal-script')
    await expect(heal).toContainText("page.getByRole('button', { name: 'Submit' })")
    await expect(heal).toContainText("page.getByTestId('save-school')")
    await expect(heal).toContainText('heal/s2-submit-locator')
    await expect(heal.getByTestId('heal-rerun')).toContainText('passed')
  })

  test('regression: a repeat failure comments on the open ticket instead of a duplicate', async ({ page }) => {
    test.setTimeout(60_000)
    await openDemo(page, PROJECT, 'speed=8')
    await page.getByTestId('rerun-regression').click()
    await expect(page.getByTestId('agent-reporter')).toHaveAttribute('data-state', 'done', { timeout: 30_000 })
    // Stay in the app: a reload would reset the in-memory demo
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Case Files' }).click()
    await expect(page).toHaveURL(/\/cases\/S1/)
    await page.getByTestId('open-ticket').click()
    await expect(page.getByTestId('ticket-comment')).toContainText('no duplicate created')
    await expect(page.getByTestId('ticket-comment')).toContainText('SCH-142')
  })

  test('live mode without a backend shows an honest state', async ({ page }) => {
    await page.goto(`${RUN}/cases/S1?demo=0`)
    await expect(page.getByTestId('error-state')).toContainText('Backend not connected')
    await expect(page.getByTestId('verdict-stamp')).toHaveCount(0)
  })
})
