import { test, expect } from '../fixtures';
import { buildSchoolBody, createSchoolId, csvMultipart } from './helpers';

test('S25 Unauthenticated access to protected API', async ({ request, apiLogin, fixturePath }) => {
  const adminHeaders = await apiLogin('admin');
  const id = await createSchoolId(request, adminHeaders);

  const createRes = await request.post('/api/schools', { data: buildSchoolBody() });
  expect([401, 403]).toContain(createRes.status());

  const uploadRes = await request.post(`/api/schools/${id}/students`, {
    multipart: csvMultipart(fixturePath('valid-students.csv')),
  });
  expect([401, 403]).toContain(uploadRes.status());
});

test('S27 Non-admin user access denied', async ({ request, apiLogin, fixturePath }) => {
  const adminHeaders = await apiLogin('admin');
  const id = await createSchoolId(request, adminHeaders);
  const teacherHeaders = await apiLogin('teacher');

  const createRes = await request.post('/api/schools', {
    headers: teacherHeaders,
    data: buildSchoolBody(),
  });
  expect(createRes.status()).toBe(403);

  const uploadRes = await request.post(`/api/schools/${id}/students`, {
    headers: teacherHeaders,
    multipart: csvMultipart(fixturePath('valid-students.csv')),
  });
  expect(uploadRes.status()).toBe(403);
});
