import { test, expect } from '../fixtures';
import { creds } from '../support/creds';
import { LoginPage } from './pages/LoginPage';
import { SchoolFormPage } from './pages/SchoolFormPage';
import { UploadPage } from './pages/UploadPage';
import { buildSchool } from './data/schools';
import { files } from './data/upload';

test.beforeEach(async ({ page }) => {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(creds.admin.username, creds.admin.password);
  await expect(page).toHaveURL(/\/$/);
  const form = new SchoolFormPage(page);
  await form.createAndGetId(buildSchool());
});

test('S17 Upload without selecting a file (UI)', async ({ page }) => {
  const upload = new UploadPage(page);
  await upload.submit();
  await expect(upload.fileError(/required|select|choose|must|no file/i)).toBeVisible();
  await expect(upload.importedText).toBeHidden();
});

test('S20 Upload CSV with missing columns', async ({ page, fixturePath }) => {
  const upload = new UploadPage(page);
  await upload.chooseFile(fixturePath(files.missingColumns));
  await upload.submit();
  await expect(upload.fileError(/reject|missing|invalid|error|column/i)).toBeVisible();
});

test('S22 Upload non-CSV file', async ({ page, fixturePath }) => {
  const upload = new UploadPage(page);
  await upload.chooseFile(fixturePath(files.notCsv));
  await upload.submit();
  await expect(upload.fileError(/csv|file type|invalid|unsupported|not allowed/i)).toBeVisible();
});
