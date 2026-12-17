import { test, expect } from '../fixtures';
import { createSchoolId, csvMultipart } from './helpers';

test('S18 POST /api/schools/:id/students with no file', async ({ request, apiLogin }) => {
  const headers = await apiLogin('admin');
  const id = await createSchoolId(request, headers);
  const res = await request.post(`/api/schools/${id}/students`, {
    headers,
    multipart: { note: 'no file attached' },
  });
  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(typeof body.error).toBe('string');
  expect(body.fields).toHaveProperty('file');
});

test('S19 POST /api/schools/:id/students with valid CSV', async ({ request, apiLogin, fixturePath }) => {
  const headers = await apiLogin('admin');
  const id = await createSchoolId(request, headers);
  const res = await request.post(`/api/schools/${id}/students`, {
    headers,
    multipart: csvMultipart(fixturePath('valid-students.csv')),
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  expect(typeof body.imported).toBe('number');
  expect(typeof body.rejected).toBe('number');
  expect(Array.isArray(body.rejectedRows)).toBe(true);
});

test('S21 Upload CSV with duplicate student IDs', async ({ request, apiLogin, fixturePath }) => {
  const headers = await apiLogin('admin');
  const id = await createSchoolId(request, headers);
  const res = await request.post(`/api/schools/${id}/students`, {
    headers,
    multipart: csvMultipart(fixturePath('duplicate-ids.csv')),
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  expect(body.rejected).toBeGreaterThan(0);
  expect(body.rejectedRows.length).toBeGreaterThan(0);
});

test('S23 Upload very large CSV file', async ({ request, apiLogin, fixturePath }) => {
  test.setTimeout(90000);
  const headers = await apiLogin('admin');
  const id = await createSchoolId(request, headers);
  const res = await request.post(`/api/schools/${id}/students`, {
    headers,
    multipart: csvMultipart(fixturePath('large-file.csv')),
    timeout: 60000,
  });
  expect(res.status()).toBeLessThan(500);
});

test('S24 Upload to non-existent school id', async ({ request, apiLogin, fixturePath }) => {
  const headers = await apiLogin('admin');
  const res = await request.post('/api/schools/999999/students', {
    headers,
    multipart: csvMultipart(fixturePath('valid-students.csv')),
  });
  expect(res.status()).toBeGreaterThanOrEqual(400);
  expect(res.status()).toBeLessThan(500);
});
