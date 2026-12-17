import fs from 'node:fs';
import { test, expect } from '../fixtures';
import { newSchool, csv } from '../ui/data/school.data';
import { createSchool } from './helpers';

test.describe('access (API)', () => {
  test("S8 Teacher cannot upload students (403)", async ({ request, apiLogin, fixturePath }) => {
    const school = await createSchool(request, await apiLogin('admin'));
    const res = await request.post(`/api/schools/${school.id}/students`, { headers: await apiLogin('teacher'), multipart: { file: { name: csv.valid, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(csv.valid)) } } });
    expect(res.status()).toBe(403);
    expect((await res.json()).error).toBe('Access denied');
  });

  test("S13 Teacher cannot create a school (403)", async ({ request, apiLogin }) => {
    const res = await request.post('/api/schools', { headers: await apiLogin('teacher'), data: newSchool() });
    expect(res.status()).toBe(403);
  });
});
