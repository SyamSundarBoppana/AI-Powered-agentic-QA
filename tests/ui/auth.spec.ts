import fs from 'node:fs';
import { test, expect } from '../fixtures';
import { creds } from '../support/creds';
import { signIn } from './pages/flows';
import { newSchool, csv, badPassword } from './data/school.data';
import { createSchool } from '../api/helpers';
import { LoginPage } from './pages/LoginPage';
import { SchoolsPage } from './pages/SchoolsPage';
import { AddSchoolPage } from './pages/AddSchoolPage';
import { UploadStudentsPage } from './pages/UploadStudentsPage';

test.describe('auth (UI)', () => {
  test("S1 Login with valid credentials lands on the Dashboard", async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(creds.admin.username, creds.admin.password);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });

  test("S2 Login with a wrong password shows an error", async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login(creds.admin.username, badPassword);
    await expect(page.getByRole('alert')).toContainText(/invalid username or password/i);
    await expect(page).toHaveURL(/\/login$/);
  });
});
