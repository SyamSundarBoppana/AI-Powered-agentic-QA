import fs from 'node:fs';
import { test, expect } from '../fixtures';
import { newSchool, csv } from '../ui/data/school.data';
import { createSchool } from './helpers';

test.describe('upload (API)', () => {
  test("S16 CSV with a missing column is rejected and names the column", async ({ request, apiLogin, fixturePath }) => {
    const headers = await apiLogin('admin');
    const school = await createSchool(request, headers);
    const res = await request.post(`/api/schools/${school.id}/students`, { headers, multipart: { file: { name: csv.missingColumn, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(csv.missingColumn)) } } });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toContain("Missing columns: grade, dob");
  });

  test("S17 Duplicate student IDs are rejected and valid rows imported", async ({ request, apiLogin, fixturePath }) => {
    const headers = await apiLogin('admin');
    const school = await createSchool(request, headers);
    const res = await request.post(`/api/schools/${school.id}/students`, { headers, multipart: { file: { name: csv.duplicateId, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(csv.duplicateId)) } } });
    const body = await res.json();
    expect(body.imported).toBe(4);
    expect(body.rejected).toBe(2);
    expect(body.rejectedRows.map((r: { student_id: string }) => r.student_id)).toEqual(['S201', 'S202']);
    const list = await request.get(`/api/schools/${school.id}/students`, { headers });
    expect((await list.json()).total).toBe(4);
  });

  test("S18 Non-CSV file is rejected", async ({ request, apiLogin, fixturePath }) => {
    const headers = await apiLogin('admin');
    const school = await createSchool(request, headers);
    const res = await request.post(`/api/schools/${school.id}/students`, { headers, multipart: { file: { name: csv.notCsv, mimeType: 'text/csv', buffer: fs.readFileSync(fixturePath(csv.notCsv)) } } });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toContain("Please upload a CSV file under 1 MB");
  });

  test("S19 CSV larger than 1MB is rejected", async ({ request, apiLogin }) => {
    const headers = await apiLogin('admin');
    const school = await createSchool(request, headers);
    const res = await request.post(`/api/schools/${school.id}/students`, { headers, multipart: { file: { name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.alloc(1_200_000, 'a') } } });
    expect(res.status()).toBe(413);
    expect((await res.json()).error).toContain('Please upload a CSV file under 1 MB');
  });
});
