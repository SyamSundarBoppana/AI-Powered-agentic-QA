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

test.describe('upload (UI)', () => {
  test("S15 Admin uploads a valid students CSV", async ({ page, request, apiLogin, fixturePath }) => {
    const school = await createSchool(request, await apiLogin('admin'));
    await signIn(page, 'admin');
    const upload = new UploadStudentsPage(page);
    await upload.goto(school.id);
    await upload.chooseFile(fixturePath(csv.valid));
    await upload.uploadButton.click();
    await expect(page.getByTestId('upload-summary')).toHaveText('Imported 10 students, rejected 0');
  });
});
