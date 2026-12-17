import fs from 'node:fs';
import { test, expect } from '../fixtures';
import { newSchool, csv } from '../ui/data/school.data';
import { createSchool } from './helpers';

test.describe('schools (API)', () => {
  test("S5 GET /api/schools returns the seeded school", async ({ request, apiLogin }) => {
    const res = await request.get('/api/schools', { headers: await apiLogin('admin') });
    expect(res.status()).toBe(200);
    expect((await res.json()).schools.map((x: { name: string }) => x.name)).toContain('Greenwood High');
  });

  test("S11 POST /api/schools creates a school", async ({ request, apiLogin }) => {
    const headers = await apiLogin('admin');
    const data = newSchool();
    const res = await request.post('/api/schools', { headers, data });
    expect(res.status()).toBe(201);
    expect((await res.json()).school.name).toBe(data.name);
    const list = await request.get('/api/schools', { headers });
    expect((await list.json()).schools.map((x: { name: string }) => x.name)).toContain(data.name);
  });

  test("S12 Duplicate school name is rejected with 409", async ({ request, apiLogin }) => {
    const headers = await apiLogin('admin');
    const data = newSchool();
    expect((await request.post('/api/schools', { headers, data })).status()).toBe(201);
    const dup = await request.post('/api/schools', { headers, data });
    expect(dup.status()).toBe(409);
    expect((await dup.json()).error).toContain('already exists');
  });
});
