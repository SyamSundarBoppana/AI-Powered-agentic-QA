import { test, expect } from '../fixtures';
import { creds } from '../support/creds';

test('S4 POST /api/login with valid credentials', async ({ request }) => {
  const res = await request.post('/api/login', {
    data: { username: creds.admin.username, password: creds.admin.password },
  });
  expect(res.status()).toBe(200);
});

test('S5 POST /api/login with invalid credentials', async ({ request }) => {
  const res = await request.post('/api/login', {
    data: { username: creds.admin.username, password: 'definitely-wrong-password' },
  });
  expect(res.status()).toBe(401);
  const body = await res.text();
  expect(body).not.toMatch(/token/i);
});
