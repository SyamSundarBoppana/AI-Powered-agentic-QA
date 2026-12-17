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

test.describe('schools (UI)', () => {
  test("S4 Signed-in user sees the Schools list", async ({ page }) => {
    await signIn(page, 'admin');
    const schools = new SchoolsPage(page);
    await expect(schools.heading).toBeVisible();
    await expect(page.getByRole('table', { name: 'Schools' })).toBeVisible();
  });

  test("S9 Admin adds a school through the form and continues to student upload", async ({ page }) => {
    await signIn(page, 'admin');
    await new SchoolsPage(page).addSchoolLink.click();
    const form = new AddSchoolPage(page);
    await form.fill(newSchool());
    await form.submitButton.click();
    await expect(page).toHaveURL(/\/schools\/[^/]+\/students\/upload$/);
    await expect(new UploadStudentsPage(page).heading).toBeVisible();
  });

  test("S10 Add School form rejects empty required fields", async ({ page }) => {
    await signIn(page, 'admin');
    const form = new AddSchoolPage(page);
    await form.goto();
    await form.submitButton.click();
    await expect(page.getByTestId('error-name')).toHaveText('School name is required');
    await expect(page.getByTestId('error-contactEmail')).toHaveText('Contact email is required');
  });
});
