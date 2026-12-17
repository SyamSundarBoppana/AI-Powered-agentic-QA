import { test, expect } from '../fixtures';
import { buildSchoolBody } from './helpers';

test('S9 POST /api/schools with empty body values', async ({ request, apiLogin }) => {
  const headers = await apiLogin('admin');
  const res = await request.post('/api/schools', {
    headers,
    data: { name: '', city: '', board: '', contactEmail: '', phone: '' },
  });
  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(typeof body.error).toBe('string');
  expect(body.fields).toHaveProperty('name');
  expect(body.fields).toHaveProperty('city');
  expect(body.fields).toHaveProperty('board');
  expect(body.fields).toHaveProperty('contactEmail');
});

test('S10 POST /api/schools with valid data', async ({ request, apiLogin }) => {
  const headers = await apiLogin('admin');
  const data = buildSchoolBody();
  const res = await request.post('/api/schools', { headers, data });
  expect(res.status()).toBe(201);
  const list = await request.get('/api/schools', { headers });
  if (list.ok()) {
    expect(await list.text()).toContain(data.name);
  }
});

test('S14 Create school with duplicate name', async ({ request, apiLogin }) => {
  const headers = await apiLogin('admin');
  const data = buildSchoolBody();
  const first = await request.post('/api/schools', { headers, data });
  expect(first.status()).toBe(201);
  const second = await request.post('/api/schools', { headers, data });
  expect(second.status()).toBeGreaterThanOrEqual(400);
  expect(second.status()).toBeLessThan(500);
  const text = await second.text();
  expect(text).toMatch(/duplicate|exists|already|name/i);
});

test('S15 POST /api/schools with very long name', async ({ request, apiLogin }) => {
  const headers = await apiLogin('admin');
  const data = buildSchoolBody({ name: 'A'.repeat(500) });
  const res = await request.post('/api/schools', { headers, data });
  expect([201, 400]).toContain(res.status());
  if (res.status() === 400) {
    const body = await res.json();
    expect(body.fields).toHaveProperty('name');
  }
});
