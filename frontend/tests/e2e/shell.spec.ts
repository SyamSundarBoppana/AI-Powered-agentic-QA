import { PROJECT, RUN, expect, openDemo, test } from './helpers'

test.describe('App shell', () => {
  test('home is the project list; the sidebar reaches every screen of a project', async ({ page }) => {
    await openDemo(page)
    await expect(page).toHaveURL(/\/projects\?/)
    await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible()
    await expect(page.getByTestId('demo-banner')).toBeVisible()
    // No project chosen yet: run screens are unavailable, not broken
    await expect(page.getByTestId('nav-disabled-App Map')).toHaveAttribute('aria-disabled', 'true')

    await page.getByTestId('project-card-prj-brightpath').getByRole('link', { name: 'Open' }).click()
    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    for (const [label, heading] of [
      ['Mission Control', 'Investigation'],
      ['App Map', 'What the Explorer found'],
      ['Scenarios', 'Scenarios and coverage'],
      ['Test Code', 'Generated Playwright tests'],
      ['Run Results', 'UI and API, side by side'],
      ['Case Files', 'Onboard a school with valid details and a valid student CSV'],
      ['Runs History', 'Past runs'],
      ['Overview', 'Brightpath Schools (sample)'],
    ]) {
      await nav.getByRole('link', { name: label }).click()
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await expect(page.getByTestId('demo-banner')).toBeVisible()
    }
  })

  test('header shows the project, run status and the demo toggle', async ({ page }) => {
    await openDemo(page, RUN)
    await expect(page.getByTestId('project-name')).toHaveText('Brightpath Schools (sample)')
    await expect(page.getByTestId('header-run')).toContainText('run-0142')
    await expect(page.getByTestId('run-status')).toHaveText('Completed')
    await expect(page.getByRole('switch', { name: 'Demo mode' })).toBeChecked()
  })

  test('project switcher moves between projects and offers Add project', async ({ page }) => {
    await openDemo(page, PROJECT)
    await page.getByTestId('project-switcher').click()
    const menu = page.getByTestId('project-menu')
    await expect(menu).toContainText('Brightpath Schools (sample)')
    await menu.getByRole('menuitem', { name: /Northwind Clinic Portal/ }).click()
    await expect(page).toHaveURL(/\/projects\/prj-northwind/)
    await expect(page.getByTestId('project-name')).toHaveText('Northwind Clinic Portal (sample)')
    // A summary-only sample project can't be replayed
    await expect(page.getByRole('button', { name: 'Start investigation' })).toBeDisabled()

    await page.getByTestId('project-switcher').click()
    await page.getByTestId('project-menu').getByRole('link', { name: 'Add project' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Add a project' })).toBeVisible()
  })

  test('Ctrl+K command palette jumps to a case', async ({ page }) => {
    await openDemo(page, `${RUN}/results`)
    await expect(page.getByTestId('results-list')).toBeVisible()
    await page.keyboard.press('Control+k')
    const palette = page.getByTestId('command-palette')
    await expect(palette).toBeVisible()
    await palette.getByRole('combobox').fill('case s2')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/cases\/S2$/)
    await expect(page.getByTestId('verdict-stamp')).toContainText('Script issue')
  })

  test('presentation mode: P hides the sidebar, enlarges type and steps through the demo', async ({ page }) => {
    await openDemo(page, PROJECT)
    await expect(page.getByRole('heading', { level: 1, name: 'Brightpath Schools (sample)' })).toBeVisible()
    const fontBefore = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
    await page.locator('body').press('p')
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeHidden()
    const stepper = page.getByTestId('present-stepper')
    await expect(stepper).toBeVisible()
    const fontAfter = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
    expect(parseFloat(fontAfter) / parseFloat(fontBefore)).toBeCloseTo(1.15, 2)

    await expect(stepper.getByRole('button', { name: /Project/ })).toHaveAttribute('aria-current', 'step')
    await stepper.getByRole('button', { name: 'Next step' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Investigation' })).toBeVisible()
    await stepper.getByRole('button', { name: /Ticket/ }).click()
    await expect(page.getByTestId('jira-key')).toContainText('SCH-142')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await stepper.getByRole('button', { name: /Self-heal/ }).click()
    await expect(page.getByTestId('heal-script')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Present' }).click()
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
  })

  test('section shortcuts redirect to the latest run', async ({ page }) => {
    await openDemo(page, '/results')
    await expect(page).toHaveURL(/\/runs\/run-0142\/results/)
  })
})
