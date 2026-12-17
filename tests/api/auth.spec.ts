import fs from 'node:fs';
import { test, expect } from '../fixtures';
import { newSchool, csv } from '../ui/data/school.data';
import { createSchool } from './helpers';

test.describe('auth (API)', () => {
  test("S3 Unauthenticated API call is rejected with 401", async ({ request }) => {
    const res = await request.get('/api/schools');
    expect(res.status()).toBe(401);
    expect((await res.json()).error).toMatch(/not logged in/i);
  });
});
