import { test, expect } from '../fixtures';
import { creds } from '../support/creds';
import { LoginPage } from './pages/LoginPage';
import { NavPage } from './pages/NavPage';
import { SchoolsPage } from './pages/SchoolsPage';
import { SchoolDetailsPage } from './pages/SchoolDetailsPage';

test.beforeEach(async ({ page }) => {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(creds.admin.username, creds.admin.password);
  await expect(page).toHaveURL(/\/$/);
});

test('S6 Navigate the main menu and recorded screens', async ({ page }) => {
  const nav = new NavPage(page);
  await nav.schools.click();
  await expect(page).toHaveURL(/\/schools$/);
  await expect(nav.heading('Schools')).toBeVisible();
  await nav.addSchool.click();
  await expect(page).toHaveURL(/\/schools\/new$/);
  await expect(nav.heading('Add School')).toBeVisible();
  await nav.dashboard.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nav.heading('Dashboard')).toBeVisible();
});

test('S16 Schools list shows created school and links to details', async ({ page }) => {
  const schools = new SchoolsPage(page);
  const details = new SchoolDetailsPage(page);
  await schools.goto();
  await schools.openSchool(1);
  await expect(page).toHaveURL(/\/schools\/1$/);
  await expect(details.uploadLink).toBeVisible();
});
