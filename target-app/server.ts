import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.APP_PORT || 4000);
const BUG_500 = process.env.BUG_500 === '1';
const BUG_SELECTOR = process.env.BUG_SELECTOR === '1';
const LOG_FILE = path.join(__dirname, 'server.log');
fs.writeFileSync(LOG_FILE, '');

type Role = 'admin' | 'teacher';
const USERS: Record<string, { password: string; role: Role }> = {
  admin: { password: 'admin123', role: 'admin' },
  teacher: { password: 'teacher123', role: 'teacher' },
};
const REQUIRED_COLUMNS = ['student_id', 'name', 'grade', 'guardian_email'];

interface Student { student_id: string; name: string; grade: string; guardian_email: string }
interface School { id: string; name: string; city: string; contactEmail: string; students: Student[] }
const schools: School[] = [];
const sessions = new Map<string, { username: string; role: Role }>();
let schoolSeq = 0;

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ---------- correlation id + logging ----------
app.use((req, res, next) => {
  const cid = (req.headers['x-correlation-id'] as string) || crypto.randomBytes(6).toString('hex');
  res.locals.cid = cid;
  res.setHeader('x-correlation-id', cid);
  res.on('finish', () => {
    const base = `${new Date().toISOString()} cid=${cid} ${req.method} ${req.path} ${res.statusCode}`;
    const lines = [base];
    const err = res.locals.err as Error | undefined;
    if (err) {
      lines.push(`${base} ERROR ${err.message}`);
      for (const l of (err.stack || '').split('\n')) lines.push(`${base} STACK ${l.trim()}`);
    }
    fs.appendFileSync(LOG_FILE, lines.join('\n') + '\n');
  });
  next();
});

// ---------- auth helpers ----------
function currentUser(req: Request) {
  const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
  const cookie = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || '')?.[1];
  return sessions.get(bearer || cookie || '');
}
function requireApiUser(req: Request, res: Response, next: NextFunction) {
  const u = currentUser(req);
  if (!u) return void res.status(401).json({ error: 'Authentication required' });
  res.locals.user = u;
  next();
}
function requireApiAdmin(req: Request, res: Response, next: NextFunction) {
  if (res.locals.user.role !== 'admin') return void res.status(403).json({ error: 'Forbidden: only admins can onboard schools and students' });
  next();
}

// ---------- HTML ----------
const layout = (title: string, body: string, user?: { username: string; role: Role }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:system-ui;max-width:760px;margin:24px auto;padding:0 16px}label{display:block;margin-top:12px}
input{padding:6px;width:100%;box-sizing:border-box}button,.btn{margin-top:16px;padding:8px 14px}table{border-collapse:collapse;width:100%}
td,th{border:1px solid #ccc;padding:6px;text-align:left}.err{color:#b00020}.ok{color:#116611}nav a{margin-right:12px}</style></head>
<body>${user ? `<nav aria-label="Main"><a href="/schools">Schools</a><a href="/logout">Logout</a> <span>(${user.username})</span></nav>` : ''}
<main><h1>${title}</h1>${body}</main></body></html>`;

const formScript = (endpoint: string, success: string, fileMode = false) => `<script>
document.querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target; const err = document.querySelector('[data-testid="form-error"]'); const ok = document.querySelector('[data-testid="form-success"]');
  err.textContent = ''; ok.textContent = '';
  let res;
  ${fileMode
    ? `res = await fetch('${endpoint}', { method: 'POST', body: new FormData(form) });`
    : `const data = Object.fromEntries(new FormData(form).entries());
  res = await fetch('${endpoint}', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(data) });`}
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { err.textContent = body.error || ('Request failed with status ' + res.status); return; }
  ${success}
});
</script>`;

const msgBoxes = `<p role="alert" class="err" data-testid="form-error"></p><p role="status" class="ok" data-testid="form-success"></p>`;

app.get('/', (req, res) => res.redirect(currentUser(req) ? '/schools' : '/login'));

app.get('/login', (_req, res) => {
  res.send(layout('Login', `<form novalidate aria-label="Login form">
  <label for="username">Username</label><input id="username" name="username" data-testid="login-username" autocomplete="username">
  <label for="password">Password</label><input id="password" name="password" type="password" data-testid="login-password" autocomplete="current-password">
  <button type="submit" data-testid="login-submit">Sign in</button></form>${msgBoxes}
  ${formScript('/api/login', `window.location.href = '/schools';`)}`));
});

app.get('/logout', (req, res) => {
  const m = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || '');
  if (m) sessions.delete(m[1]);
  res.setHeader('Set-Cookie', 'session=; Path=/; Max-Age=0');
  res.redirect('/login');
});

function requirePage(admin: boolean) {
  return (req: Request, res: Response, next: NextFunction) => {
    const u = currentUser(req);
    if (!u) return void res.redirect('/login');
    if (admin && u.role !== 'admin') {
      return void res.status(403).send(layout('403 Forbidden', `<p role="alert" data-testid="forbidden">You do not have permission to onboard schools or students.</p>`, u));
    }
    res.locals.user = u;
    next();
  };
}

app.get('/schools', requirePage(false), (_req, res) => {
  const u = res.locals.user;
  const rows = schools.map((s) => `<tr data-testid="school-row"><td>${esc(s.name)}</td><td>${esc(s.city)}</td><td>${s.students.length}</td>
    <td>${u.role === 'admin' ? `<a href="/schools/${s.id}/students">Upload Students</a>` : ''}</td></tr>`).join('');
  res.send(layout('Schools', `${u.role === 'admin' ? `<a class="btn" href="/schools/new" data-testid="add-school-link">Add School</a>` : ''}
  <table aria-label="Schools"><thead><tr><th>Name</th><th>City</th><th>Students</th><th></th></tr></thead><tbody data-testid="schools-body">${rows || '<tr><td colspan="4">No schools yet</td></tr>'}</tbody></table>`, u));
});

app.get('/schools/new', requirePage(true), (_req, res) => {
  const submitId = BUG_SELECTOR ? 'save-school-btn' : 'submit-school';
  const submitLabel = BUG_SELECTOR ? 'Save School' : 'Submit';
  res.send(layout('Add School', `<form novalidate aria-label="Add school form">
  <label for="name">School name</label><input id="name" name="name" data-testid="school-name" aria-required="true">
  <label for="city">City</label><input id="city" name="city" data-testid="school-city" aria-required="true">
  <label for="contactEmail">Contact email</label><input id="contactEmail" name="contactEmail" type="email" data-testid="school-email" aria-required="true">
  <button type="submit" data-testid="${submitId}">${submitLabel}</button></form>${msgBoxes}
  ${formScript('/api/schools', `window.location.href = '/schools/' + body.school.id + '/students';`)}`, res.locals.user));
});

app.get('/schools/:id/students', requirePage(true), (req, res) => {
  const s = schools.find((x) => x.id === req.params.id);
  if (!s) return void res.status(404).send(layout('Not found', '<p>School not found</p>', res.locals.user));
  res.send(layout('Upload Students', `<p data-testid="school-name-label">School: ${esc(s.name)}</p>
  <form novalidate aria-label="Upload students form" enctype="multipart/form-data">
  <label for="file">Students CSV file</label><input id="file" name="file" type="file" data-testid="students-file">
  <button type="submit" data-testid="upload-submit">Upload</button></form>${msgBoxes}
  ${formScript(`/api/schools/${s.id}/students`, `ok.textContent = 'Imported ' + body.imported + ' students';`, true)}`, res.locals.user));
});

// ---------- API ----------
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const missing = ['username', 'password'].filter((f) => !req.body?.[f]);
  if (missing.length) return void res.status(400).json({ error: `Missing required fields: ${missing.join(', ')}` });
  const u = USERS[username];
  if (!u || u.password !== password) return void res.status(401).json({ error: 'Invalid username or password' });
  const token = crypto.randomBytes(16).toString('hex');
  sessions.set(token, { username, role: u.role });
  res.setHeader('Set-Cookie', `session=${token}; Path=/; HttpOnly`);
  res.json({ token, username, role: u.role });
});

const pub = (s: School) => ({ id: s.id, name: s.name, city: s.city, contactEmail: s.contactEmail, studentCount: s.students.length });

app.get('/api/schools', requireApiUser, (_req, res) => res.json({ schools: schools.map(pub) }));

app.post('/api/schools', requireApiUser, requireApiAdmin, (req, res) => {
  const { name, city, contactEmail } = req.body || {};
  const missing = ['name', 'city', 'contactEmail'].filter((f) => !String(req.body?.[f] ?? '').trim());
  if (missing.length) return void res.status(400).json({ error: `Missing required fields: ${missing.join(', ')}` });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) return void res.status(400).json({ error: 'Contact email is not a valid email address' });
  if (schools.some((s) => s.name.toLowerCase() === String(name).trim().toLowerCase())) {
    return void res.status(409).json({ error: `A school named "${String(name).trim()}" already exists` });
  }
  if (BUG_500) throw new Error('Simulated database failure: connection pool exhausted while inserting into schools');
  const school: School = { id: `sch${++schoolSeq}`, name: String(name).trim(), city: String(city).trim(), contactEmail, students: [] };
  schools.push(school);
  res.status(201).json({ school: pub(school) });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024 } });

function parseCsv(text: string): string[][] {
  return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
}

app.post('/api/schools/:id/students', requireApiUser, requireApiAdmin, (req, res, next) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') return void res.status(413).json({ error: 'File too large: maximum size is 1MB' });
    if (err) return next(err);
    const school = schools.find((s) => s.id === req.params.id);
    if (!school) return void res.status(404).json({ error: 'School not found' });
    const file = req.file;
    if (!file) return void res.status(400).json({ error: 'No file uploaded: attach a CSV in the "file" field' });
    if (!/\.csv$/i.test(file.originalname)) return void res.status(415).json({ error: 'Only .csv files are accepted' });
    const rows = parseCsv(file.buffer.toString('utf8'));
    if (rows.length === 0) return void res.status(400).json({ error: 'CSV file is empty' });
    const header = rows[0].map((h) => h.toLowerCase());
    const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
    if (missing.length) return void res.status(400).json({ error: `Missing required columns: ${missing.join(', ')}` });
    const students: Student[] = rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])) as unknown as Student);
    const seen = new Set(school.students.map((s) => s.student_id));
    const dups = new Set<string>();
    for (const s of students) { if (seen.has(s.student_id)) dups.add(s.student_id); seen.add(s.student_id); }
    if (dups.size) return void res.status(409).json({ error: `Duplicate student IDs: ${[...dups].join(', ')}` });
    school.students.push(...students);
    res.status(201).json({ imported: students.length });
  });
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.locals.err = err;
  res.status(500).json({ error: 'Internal server error', correlationId: res.locals.cid });
});

function esc(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

app.listen(PORT, () => {
  console.log(`target-app listening on http://localhost:${PORT} (BUG_500=${BUG_500 ? 1 : 0}, BUG_SELECTOR=${BUG_SELECTOR ? 1 : 0})`);
});
