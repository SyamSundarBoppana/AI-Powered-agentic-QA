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

test.describe('access (UI)', () => {
  test("S14 Teacher has no Add School access in the UI", async ({ page }) => {
    await signIn(page, 'teacher');
    const res = await page.goto('/schools/new');
    expect(res?.status()).toBe(403);
    await expect(page.getByTestId('access-denied')).toHaveText('Access denied');
    await new SchoolsPage(page).goto();
    await expect(new SchoolsPage(page).addSchoolLink).toHaveCount(0);
  });
});
