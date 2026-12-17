import { test, expect } from '../fixtures';
import { creds } from '../support/creds';
import { LoginPage } from './pages/LoginPage';
import { NavPage } from './pages/NavPage';
import { SchoolFormPage } from './pages/SchoolFormPage';
import { SchoolDetailsPage } from './pages/SchoolDetailsPage';
import { UploadPage } from './pages/UploadPage';
import { buildSchool, invalidEmail, shortPhone } from './data/schools';
import { files } from './data/upload';

test.beforeEach(async ({ page }) => {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(creds.admin.username, creds.admin.password);
  await expect(page).toHaveURL(/\/$/);
});

test('S7 Full onboarding journey: create school then upload students', async ({ page, fixturePath }) => {
  const nav = new NavPage(page);
  const form = new SchoolFormPage(page);
  const details = new SchoolDetailsPage(page);
  const upload = new UploadPage(page);
  await nav.addSchool.click();
  await form.fill(buildSchool());
  await form.submit();
  await expect(page).toHaveURL(/\/schools\/\d+\/students\/upload/);
  await upload.viewSchoolLink.click();
  await expect(page).toHaveURL(/\/schools\/\d+$/);
  await details.openUpload();
  await expect(page).toHaveURL(/\/schools\/\d+\/students\/upload/);
  await upload.chooseFile(fixturePath(files.valid));
  await upload.submit();
  await expect(upload.importedText).toBeVisible();
  await expect(upload.rejectedText).toBeVisible();
});

test('S8 Create school with all required fields empty (UI)', async ({ page }) => {
  const form = new SchoolFormPage(page);
  await form.goto();
  await form.submit();
  await expect.poll(() => form.feedbackShown()).toBe(true);
  await expect(page).toHaveURL(/\/schools\/new$/);
});

test('S11 Create school with invalid email format', async ({ page }) => {
  const form = new SchoolFormPage(page);
  await form.goto();
  await form.fill(buildSchool({ email: invalidEmail }));
  await form.submit();
  await expect.poll(() => form.feedbackShown()).toBe(true);
  await expect(page).toHaveURL(/\/schools\/new$/);
});

test('S12 Create school with invalid phone (not 10 digits)', async ({ page }) => {
  const form = new SchoolFormPage(page);
  await form.goto();
  await form.fill(buildSchool({ phone: shortPhone }));
  await form.submit();
  await expect.poll(() => form.feedbackShown()).toBe(true);
  await expect(page).toHaveURL(/\/schools\/new$/);
});

test('S13 Create school without optional phone', async ({ page }) => {
  const form = new SchoolFormPage(page);
  await form.goto();
  await form.fill({ ...buildSchool(), phone: '' });
  await form.submit();
  await expect(page).toHaveURL(/\/schools\/\d+\/students\/upload/);
});
