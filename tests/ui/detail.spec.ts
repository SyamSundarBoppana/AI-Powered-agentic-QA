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

test.describe('detail (UI)', () => {
  test("S7 School detail \"Total students\" matches the API", async ({ page, request, apiLogin, fixturePath }) => {
    const headers = await apiLogin('admin');
    const school = await createSchool(request, headers);
    const up = await request.post(`/api/schools/${school.id}/students`, { headers, multipart: { file: { name: csv.valid, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(csv.valid)) } } });
    expect(up.status()).toBe(201);
    const api = (await (await request.get(`/api/schools/${school.id}`, { headers })).json()).school;
    await signIn(page, 'admin');
    await page.goto(`/schools/${school.id}`);
    await expect(page.getByTestId('student-row')).toHaveCount(api.studentCount);
    await expect(page.getByTestId('total-students')).toHaveText(`Total students: ${api.studentCount}`);
  });
});
