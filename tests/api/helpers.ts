import fs from 'fs';
import path from 'path';
import { APIRequestContext, expect } from '@playwright/test';

export type Headers = Record<string, string>;

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 10000)}`;
}

export function buildSchoolBody(overrides: Record<string, unknown> = {}) {
  const s = uniqueSuffix();
  return {
    name: `Greenfield Public School ${s}`,
    city: 'Pune',
    board: 'CBSE',
    contactEmail: `admin${s}@greenfieldschool.edu`,
    phone: `98765${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}`,
    ...overrides,
  };
}

export async function createSchoolId(request: APIRequestContext, headers: Headers): Promise<string> {
  const res = await request.post('/api/schools', { headers, data: buildSchoolBody() });
  expect(res.status()).toBe(201);
  const body = await res.json();
  const id = body.id ?? body.school?.id ?? body.data?.id;
  expect(id, 'created school id in response').toBeDefined();
  return String(id);
}

export function csvMultipart(absolutePath: string) {
  return {
    file: {
      name: path.basename(absolutePath),
      mimeType: 'text/csv',
      buffer: fs.readFileSync(absolutePath),
    },
  };
}
