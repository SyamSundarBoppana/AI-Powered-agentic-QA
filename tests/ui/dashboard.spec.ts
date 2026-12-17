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

test.describe('dashboard (UI)', () => {
  test("S6 Dashboard counts match the data", async ({ page, request, apiLogin }) => {
    const headers = await apiLogin('admin');
    await signIn(page, 'admin');
    await page.goto('/');
    const { schools } = await (await request.get('/api/schools', { headers })).json();
    await expect(page.getByTestId('count-schools')).toHaveText(String(schools.length));
    const total = schools.reduce((n: number, x: { studentCount: number }) => n + x.studentCount, 0);
    await expect(page.getByTestId('count-students')).toHaveText(String(total));
  });
});
