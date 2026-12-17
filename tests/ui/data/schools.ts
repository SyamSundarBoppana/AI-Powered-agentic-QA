import type { SchoolFormData } from '../pages/SchoolFormPage';

function suffix(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 10000)}`;
}

function randomPhone(): string {
  return `98765${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}`;
}

export function buildSchool(overrides: Partial<SchoolFormData> = {}): SchoolFormData {
  const s = suffix();
  return {
    name: `Auto School ${s}`,
    city: 'Pune',
    board: 'CBSE',
    email: `admin${s}@greenfieldschool.edu`,
    phone: randomPhone(),
    ...overrides,
  };
}

export const invalidEmail = 'not-an-email';
export const shortPhone = '12345';
