// Generates the CSV fixtures. Run: npm run fixtures
import fs from 'node:fs';
import path from 'node:path';

const dir = __dirname;
const HEADER = 'student_id,first_name,last_name,grade,dob';
const first = ['Ava', 'Liam', 'Noah', 'Emma', 'Mia', 'Ethan', 'Zoe', 'Arjun', 'Diya', 'Kabir'];
const last = ['Thompson', 'Carter', 'Reddy', 'Patel', 'Johnson', 'Brown', 'Sharma', 'Khan', 'Davis', 'Miller'];
const row = (i: number, id = `S${String(i).padStart(3, '0')}`) =>
  `${id},${first[(i - 1) % 10]},${last[(i - 1) % 10]},${5 + (i % 6)},20${String(10 - (i % 3)).padStart(2, '0')}-0${(i % 9) + 1}-1${i % 9}`;
const write = (name: string, lines: string[]) => fs.writeFileSync(path.join(dir, name), lines.join('\n') + '\n');

write('valid-students.csv', [HEADER, ...Array.from({ length: 10 }, (_, i) => row(i + 1))]);
write('missing-columns.csv', ['student_id,first_name,last_name', ...Array.from({ length: 4 }, (_, i) => `S${300 + i},${first[i]},${last[i]}`)]);
// 6 data rows, 2 of them repeat an earlier student_id -> 4 imported, 2 rejected
write('duplicate-ids.csv', [HEADER, row(1, 'S201'), row(2, 'S202'), row(3, 'S201'), row(4, 'S203'), row(5, 'S202'), row(6, 'S204')]);
fs.writeFileSync(path.join(dir, 'not-a-csv.txt'), 'This is not a CSV file.\nIt is plain text.\n');
// > 1 MB
const big = [HEADER];
for (let i = 1; big.join('\n').length < 1_200_000; i++) big.push(row(i, `L${String(i).padStart(6, '0')}`));
write('large-file.csv', big);
console.log('fixtures written to', dir);
