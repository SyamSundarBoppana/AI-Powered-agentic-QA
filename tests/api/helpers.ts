import { APIRequestContext, expect } from '@playwright/test';
import { newSchool } from '../ui/data/school.data';

/** Create a school through the API; used as test setup. */
export async function createSchool(request: APIRequestContext, headers: { Authorization: string }) {
  const res = await request.post('/api/schools', { headers, data: newSchool() });
  expect(res.status(), 'setup: school creation should succeed').toBe(201);
  return (await res.json()).school as { id: string; name: string };
}
