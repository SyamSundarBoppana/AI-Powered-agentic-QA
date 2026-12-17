import { test, expect } from '../fixtures';
import { creds } from '../support/creds';
import { LoginPage } from './pages/LoginPage';
import { NavPage } from './pages/NavPage';
import { wrongPassword } from './data/login';

test('S1 Login with valid admin credentials', async ({ page }) => {
  const login = new LoginPage(page);
  const nav = new NavPage(page);
  await login.goto();
  await login.login(creds.admin.username, creds.admin.password);
  await expect(page).toHaveURL(/\/$/);
  await expect(nav.dashboard).toBeVisible();
  await expect(nav.schools).toBeVisible();
  await expect(nav.addSchool).toBeVisible();
  await expect(nav.logout).toBeVisible();
});

test('S2 Login with empty required fields', async ({ page }) => {
  const login = new LoginPage(page);
  await login.goto();
  await login.submitEmpty();
  await expect.poll(() => login.feedbackShown()).toBe(true);
  await expect(page).toHaveURL(/\/login/);
});

test('S3 Login with wrong password', async ({ page }) => {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(creds.admin.username, wrongPassword);
  await expect(login.errorMessage).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('S26 Unauthenticated access to protected screens', async ({ page }) => {
  await page.goto('/schools/new');
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/schools');
  await expect(page).toHaveURL(/\/login/);
});

test('S28 Logout ends the session', async ({ page }) => {
  const login = new LoginPage(page);
  const nav = new NavPage(page);
  await login.goto();
  await login.login(creds.admin.username, creds.admin.password);
  await expect(nav.logout).toBeVisible();
  await nav.logout.click();
  await page.goto('/schools');
  await expect(page).toHaveURL(/\/login/);
});
