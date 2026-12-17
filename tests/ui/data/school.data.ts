// Test data lives here, separate from test steps.
let seq = 0;
const unique = () => `${Date.now()}${(seq++).toString().padStart(2, '0')}${Math.floor(Math.random() * 100)}`;

export const newSchool = () => {
  const u = unique();
  return { name: `Riverside Academy ${u}`, city: 'Springfield', contactEmail: `office${u}@riverside.example` };
};
export const csv = { valid: 'valid-students.csv', missingColumn: 'missing-column.csv', duplicateId: 'duplicate-id.csv', notCsv: 'not-a-csv.txt' };
export const badPassword = 'definitely-not-the-password';
