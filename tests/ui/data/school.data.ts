// Test data lives here, separate from test steps.
let seq = 0;
const unique = () => `${Date.now()}${(seq++).toString().padStart(2, '0')}${Math.floor(Math.random() * 100)}`;

export const newSchool = () => {
  const u = unique();
  return { name: `Riverside Academy ${u}`, city: 'Springfield', board: 'CBSE', contactEmail: `office${u}@riverside.example`, phone: '9876543210' };
};
export const csv = { valid: 'valid-students.csv', missingColumn: 'missing-columns.csv', duplicateId: 'duplicate-ids.csv', notCsv: 'not-a-csv.txt' };
export const badPassword = 'definitely-not-the-password';
