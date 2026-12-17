import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { openapi } from './openapi';

const PORT = Number(process.env.APP_PORT || 4000);
const LOG_FILE = path.join(__dirname, 'server.log');
fs.writeFileSync(LOG_FILE, '');

// ---------------------------------------------------------------- planted bugs (all off by default)
const BUG_NAMES = ['BUG_500', 'BUG_DUP_IDS', 'BUG_AUTH', 'BUG_UI_COUNT', 'BUG_SELECTOR', 'BUG_FLAKY_503'] as const;
type BugName = (typeof BUG_NAMES)[number];
const bugs = Object.fromEntries(BUG_NAMES.map((b) => [b, /^(1|true)$/i.test(process.env[b] || '')])) as Record<BugName, boolean>;

// ---------------------------------------------------------------- store (in memory)
type Role = 'admin' | 'teacher';
const USERS: Record<string, { password: string; role: Role }> = {
  admin: { password: 'admin123', role: 'admin' },
  teacher: { password: 'teacher123', role: 'teacher' },
};
const BOARDS = ['CBSE', 'ICSE', 'State'] as const;
const REQUIRED_COLUMNS = ['student_id', 'first_name', 'last_name', 'grade', 'dob'];
interface Student { student_id: string; first_name: string; last_name: string; grade: string; dob: string }
interface School { id: string; name: string; city: string; board: string; contactEmail: string; phone: string | null; createdAt: string; students: Student[] }
type Session = { username: string; role: Role };
const sessions = new Map<string, Session>();
const schools: School[] = [];
let schoolSeq = 0;

schools.push({
  id: String(++schoolSeq), name: 'Greenwood High', city: 'Chennai', board: 'CBSE', contactEmail: 'office@greenwood.example', phone: '9840012345',
  createdAt: new Date().toISOString(),
  students: [
    { student_id: 'G001', first_name: 'Anika', last_name: 'Rao', grade: '9', dob: '2010-03-14' },
    { student_id: 'G002', first_name: 'Rohan', last_name: 'Iyer', grade: '9', dob: '2010-07-02' },
    { student_id: 'G003', first_name: 'Meera', last_name: 'Nair', grade: '10', dob: '2009-11-23' },
  ],
});

// ---------------------------------------------------------------- logging (JSON lines; no passwords; names masked)
const maskName = (n: string) => n.split(/\s+/).filter(Boolean).map((w) => w[0] + '***').join(' ');
interface LogCtx { cid: string; method?: string; path?: string }
function writeLog(level: 'info' | 'warn' | 'error', message: string, ctx: LogCtx, extra: { status?: number; durationMs?: number; stack?: string } = {}) {
  const entry = { ts: new Date().toISOString(), level, correlationId: ctx.cid, method: ctx.method, path: ctx.path, status: extra.status, durationMs: extra.durationMs, message, stack: extra.stack };
  fs.appendFileSync(LOG_FILE, JSON.stringify(entry) + '\n');
}
const lg = (res: Response, level: 'info' | 'warn' | 'error', message: string) => writeLog(level, message, { cid: res.locals.cid, method: res.req.method, path: res.req.path });

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  const cid = (req.headers['x-correlation-id'] as string) || crypto.randomUUID();
  res.locals.cid = cid;
  res.setHeader('x-correlation-id', cid);
  const t0 = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Math.round(Number(process.hrtime.bigint() - t0) / 1e6);
    const err = res.locals.err as Error | undefined;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    writeLog(level, err ? `${err.name}: ${err.message}` : `${req.method} ${req.path} -> ${res.statusCode}`, { cid, method: req.method, path: req.path }, { status: res.statusCode, durationMs, stack: err?.stack });
  });
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ---------------------------------------------------------------- auth helpers
const cookieOf = (req: Request, name: string) => new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(req.headers.cookie || '')?.[1];
function currentUser(req: Request): Session | undefined {
  const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
  return sessions.get(bearer || cookieOf(req, 'sid') || '');
}
const canAdmin = (u: Session) => u.role === 'admin' || bugs.BUG_AUTH; // BUG_AUTH: teachers pass the admin gate on the school-creation routes

function apiUser(req: Request, res: Response, next: NextFunction) {
  const u = currentUser(req);
  if (!u) return void res.status(401).json({ error: 'Not logged in' });
  res.locals.user = u;
  next();
}
const apiAdmin = (gate: (u: Session) => boolean = (u) => u.role === 'admin') => (_req: Request, res: Response, next: NextFunction) =>
  gate(res.locals.user) ? next() : void res.status(403).json({ error: 'Access denied' });

// ---------------------------------------------------------------- html helpers
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmtDate = (iso: string) => iso.slice(0, 10);

const CSS = `body{font-family:system-ui,sans-serif;max-width:860px;margin:0 auto;padding:0 16px 40px}header{display:flex;gap:16px;align-items:center;justify-content:space-between;border-bottom:1px solid #ddd;padding:12px 0}
nav a{margin-right:14px}label{display:block;margin-top:12px;font-weight:600}input,select{padding:6px;width:100%;box-sizing:border-box}button,.btn{margin-top:16px;padding:8px 16px;cursor:pointer}
table{border-collapse:collapse;width:100%;margin-top:12px}td,th{border:1px solid #ccc;padding:6px;text-align:left}.err{color:#b00020;margin:4px 0 0;min-height:1em}.ok{color:#116611}.cards{display:flex;gap:16px}.card{border:1px solid #ccc;padding:12px 20px;border-radius:6px}`;

function layout(title: string, body: string, user?: Session, script = '') {
  const nav = user
    ? `<header><nav aria-label="Main navigation"><a href="/" data-testid="nav-dashboard">Dashboard</a><a href="/schools" data-testid="nav-schools">Schools</a>${canAdmin(user) ? '<a href="/schools/new" data-testid="nav-add-school">Add School</a>' : ''}</nav>
       <div><span data-testid="current-user">${esc(user.username)} (${user.role})</span> · <a href="/logout" data-testid="nav-logout">Logout</a></div></header>`
    : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} – School Onboarding</title><style>${CSS}</style></head>
<body>${nav}<main><h1>${esc(title)}</h1>${body}</main>${script ? `<script>${script}</script>` : ''}</body></html>`;
}

const fieldHtml = (id: string, label: string, testId: string, extra = '', required = false) =>
  `<label for="${id}">${label}${required ? ' *' : ''}</label><input id="${id}" name="${id}" data-testid="${testId}" aria-describedby="${id}-error" ${required ? 'aria-required="true"' : ''} ${extra}>
   <p class="err" id="${id}-error" aria-live="polite" data-testid="error-${id}"></p>`;

/** Shared client helper: posts, shows field-level errors under inputs, a form error otherwise. */
const CLIENT_JS = `
async function submitForm(form, url, opts) {
  const formErr = document.querySelector('[data-testid="form-error"]');
  document.querySelectorAll('.err').forEach(e => e.textContent = '');
  let init;
  if (opts.multipart) init = { method: 'POST', body: new FormData(form) };
  else init = { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(Object.fromEntries(new FormData(form).entries())) };
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    let shown = false;
    for (const [k, msg] of Object.entries(body.fields || {})) { const el = document.getElementById(k + '-error'); if (el) { el.textContent = msg; shown = true; } }
    if (!shown) formErr.textContent = body.error || ('Request failed with status ' + res.status);
    return null;
  }
  return body;
}`;

// ---------------------------------------------------------------- page auth
function page(admin: boolean) {
  return (req: Request, res: Response, next: NextFunction) => {
    const u = currentUser(req);
    if (!u) return void res.redirect('/login');
    if (admin && !canAdmin(u)) {
      return void res.status(403).send(layout('Access denied', `<p role="alert" data-testid="access-denied">Access denied</p><p><a href="/schools" data-testid="back-to-schools">Back to Schools</a></p>`, u));
    }
    res.locals.user = u;
    next();
  };
}

// ---------------------------------------------------------------- pages
app.get('/login', (_req, res) => {
  res.send(layout('Login', `<form id="f" novalidate aria-label="Login form">
    ${fieldHtml('username', 'Username', 'login-username', 'autocomplete="username"', true)}
    ${fieldHtml('password', 'Password', 'login-password', 'type="password" autocomplete="current-password"', true)}
    <button type="submit" data-testid="login-submit">Sign in</button></form>
    <p class="err" role="alert" data-testid="form-error"></p>`, undefined,
  `${CLIENT_JS}
  document.getElementById('f').addEventListener('submit', async (e) => { e.preventDefault();
    const b = await submitForm(e.target, '/api/login', {}); if (b) window.location.href = '/'; });`));
});

app.get('/logout', (req, res) => {
  const sid = cookieOf(req, 'sid');
  if (sid) sessions.delete(sid);
  res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
  res.redirect('/login');
});

app.get('/', page(false), (_req, res) => {
  const u = res.locals.user as Session;
  const studentTotal = schools.reduce((n, s) => n + s.students.length, 0);
  res.send(layout('Dashboard', `<p data-testid="welcome">Welcome, ${esc(u.username)}! You are signed in as ${u.role}.</p>
    <div class="cards"><div class="card"><div>Schools</div><strong data-testid="count-schools">${schools.length}</strong></div>
    <div class="card"><div>Students</div><strong data-testid="count-students">${studentTotal}</strong></div></div>
    <p><a class="btn" href="/schools" data-testid="dash-schools-link">Schools</a>
    ${canAdmin(u) ? ' <a class="btn" href="/schools/new" data-testid="dash-add-school-link">Add School</a>' : ''}</p>`, u));
});

app.get('/schools', page(false), (_req, res) => {
  const u = res.locals.user as Session;
  const rows = schools.map((s) => `<tr data-testid="school-row"><td><a href="/schools/${s.id}" data-testid="school-link-${s.id}">${esc(s.name)}</a></td><td>${esc(s.city)}</td><td>${esc(s.board)}</td><td>${s.students.length}</td><td>${fmtDate(s.createdAt)}</td></tr>`).join('');
  res.send(layout('Schools', `${u.role === 'admin' ? '<a class="btn" href="/schools/new" data-testid="add-school-link">Add School</a>' : ''}
    <table aria-label="Schools"><thead><tr><th>Name</th><th>City</th><th>Board</th><th>Students</th><th>Created</th></tr></thead>
    <tbody data-testid="schools-body">${rows || '<tr><td colspan="5">No schools yet</td></tr>'}</tbody></table>`, u));
});

app.get('/schools/new', page(true), (_req, res) => {
  const submit = bugs.BUG_SELECTOR ? { id: 'btn-save-school', text: 'Save' } : { id: 'school-submit', text: 'Create school' };
  res.send(layout('Add School', `<form id="f" novalidate aria-label="Add school form">
    ${fieldHtml('name', 'School name', 'school-name', '', true)}
    ${fieldHtml('city', 'City', 'school-city', '', true)}
    <label for="board">Board *</label><select id="board" name="board" data-testid="school-board" aria-required="true" aria-describedby="board-error">
      <option value="">Select a board</option>${BOARDS.map((b) => `<option value="${b}">${b}</option>`).join('')}</select>
    <p class="err" id="board-error" aria-live="polite" data-testid="error-board"></p>
    ${fieldHtml('contactEmail', 'Contact email', 'school-email', 'type="email"', true)}
    ${fieldHtml('phone', 'Phone (10 digits)', 'school-phone', 'inputmode="numeric"')}
    <button type="submit" data-testid="${submit.id}">${submit.text}</button></form>
    <p class="err" role="alert" data-testid="form-error"></p>`, res.locals.user,
  `${CLIENT_JS}
  document.getElementById('f').addEventListener('submit', async (e) => { e.preventDefault();
    const b = await submitForm(e.target, '/api/schools', {}); if (b) window.location.href = '/schools/' + b.school.id + '/students/upload'; });`));
});

const findSchool = (id: string) => schools.find((s) => s.id === id);
const notFoundPage = (res: Response) => res.status(404).send(layout('Not found', '<p role="alert" data-testid="not-found">School not found</p>', res.locals.user));

app.get('/schools/:id/students/upload', page(true), (req, res) => {
  const s = findSchool(String(req.params.id));
  if (!s) return void notFoundPage(res);
  res.send(layout('Upload Students', `<p data-testid="school-name-label">School: ${esc(s.name)}</p>
    <p>Required columns: ${REQUIRED_COLUMNS.join(', ')}. CSV only, up to 1 MB.</p>
    <form id="f" novalidate aria-label="Upload students form" enctype="multipart/form-data">
    <label for="file">Students CSV file</label><input id="file" name="file" type="file" data-testid="students-file" aria-describedby="file-error">
    <p class="err" id="file-error" aria-live="polite" data-testid="error-file"></p>
    <button type="submit" data-testid="upload-submit">Upload</button></form>
    <p class="err" role="alert" data-testid="form-error"></p>
    <p class="ok" role="status" data-testid="upload-summary"></p>
    <table aria-label="Rejected rows" data-testid="rejected-table" hidden><thead><tr><th>Row</th><th>Student ID</th><th>Reason</th></tr></thead><tbody data-testid="rejected-body"></tbody></table>
    <p><a href="/schools/${s.id}" data-testid="view-school-link">View school</a></p>`, res.locals.user,
  `${CLIENT_JS}
  const esc = (v) => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  document.getElementById('f').addEventListener('submit', async (e) => { e.preventDefault();
    const sum = document.querySelector('[data-testid="upload-summary"]'); const tbl = document.querySelector('[data-testid="rejected-table"]');
    sum.textContent = ''; tbl.hidden = true;
    const b = await submitForm(e.target, '/api/schools/${s.id}/students', { multipart: true }); if (!b) return;
    sum.textContent = 'Imported ' + b.imported + ' students, rejected ' + b.rejected;
    document.querySelector('[data-testid="rejected-body"]').innerHTML = b.rejectedRows.map(r => '<tr><td>' + r.row + '</td><td>' + esc(r.student_id) + '</td><td>' + esc(r.reason) + '</td></tr>').join('');
    tbl.hidden = b.rejectedRows.length === 0; });`));
});

app.get('/schools/:id', page(false), (req, res) => {
  const s = findSchool(String(req.params.id));
  if (!s) return void notFoundPage(res);
  const total = bugs.BUG_UI_COUNT ? s.students.length - 1 : s.students.length; // BUG_UI_COUNT: page shows count - 1, the API stays correct
  const rows = s.students.map((st) => `<tr data-testid="student-row"><td>${esc(st.student_id)}</td><td>${esc(st.first_name)} ${esc(st.last_name)}</td><td>${esc(st.grade)}</td><td>${esc(st.dob)}</td></tr>`).join('');
  const u = res.locals.user as Session;
  res.send(layout('School Details', `<h2 data-testid="school-name-heading">${esc(s.name)}</h2><dl data-testid="school-info"><dt>City</dt><dd data-testid="school-city-value">${esc(s.city)}</dd><dt>Board</dt><dd data-testid="school-board-value">${esc(s.board)}</dd>
    <dt>Contact email</dt><dd data-testid="school-email-value">${esc(s.contactEmail)}</dd><dt>Phone</dt><dd data-testid="school-phone-value">${esc(s.phone || '—')}</dd>
    <dt>Created</dt><dd data-testid="school-created-value">${fmtDate(s.createdAt)}</dd></dl>
    ${u.role === 'admin' ? `<a class="btn" href="/schools/${s.id}/students/upload" data-testid="upload-link">Upload Students</a>` : ''}
    <table aria-label="Students"><thead><tr><th>Student ID</th><th>Name</th><th>Grade</th><th>Date of birth</th></tr></thead>
    <tbody data-testid="students-body">${rows || '<tr><td colspan="4">No students yet</td></tr>'}</tbody></table>
    <p data-testid="total-students">Total students: ${total}</p>`, u));
});

// ---------------------------------------------------------------- API
const publicSchool = (s: School) => ({ id: s.id, name: s.name, city: s.city, board: s.board, contactEmail: s.contactEmail, phone: s.phone, createdAt: s.createdAt, studentCount: s.students.length });

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const fields: Record<string, string> = {};
  if (!String(username ?? '').trim()) fields.username = 'Username is required';
  if (!String(password ?? '')) fields.password = 'Password is required';
  if (Object.keys(fields).length) return void res.status(400).json({ error: 'Validation failed', fields });
  const u = USERS[username];
  if (!u || u.password !== password) {
    lg(res, 'warn', `login failed for user "${String(username).slice(0, 40)}"`);
    return void res.status(401).json({ error: 'Invalid username or password' });
  }
  const token = crypto.randomBytes(16).toString('hex');
  sessions.set(token, { username, role: u.role });
  res.setHeader('Set-Cookie', `sid=${token}; Path=/; HttpOnly; SameSite=Lax`);
  lg(res, 'info', `login ok for user "${username}"`);
  res.json({ token, username, role: u.role });
});

app.post('/api/logout', (req, res) => {
  const sid = cookieOf(req, 'sid') || (req.headers.authorization || '').replace(/^Bearer /, '');
  if (sid) sessions.delete(sid);
  res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/me', apiUser, (_req, res) => res.json(res.locals.user));

let schoolListHits = 0;
app.get('/api/schools', apiUser, (_req, res) => {
  if (bugs.BUG_FLAKY_503 && ++schoolListHits % 3 === 0) return void res.status(503).json({ error: 'Service temporarily unavailable' });
  res.json({ schools: schools.map(publicSchool) });
});

app.get('/api/schools/:id', apiUser, (req, res) => {
  const s = findSchool(String(req.params.id));
  if (!s) return void res.status(404).json({ error: 'School not found' });
  res.json({ school: publicSchool(s) });
});

const BOARD_META: Record<string, { code: string }> = { CBSE: { code: 'C' }, ICSE: { code: 'I' }, State: { code: 'S' } };
function saveSchool(input: Omit<School, 'id' | 'createdAt' | 'students'>): School {
  let boardCode: string | undefined;
  if (bugs.BUG_500) {
    const legacy = (BOARD_META as Record<string, { code: string } | undefined>)[`${input.board}-legacy`]; // undefined
    boardCode = legacy!.code; // TypeError: Cannot read properties of undefined (reading 'code')
  }
  const school: School = { ...input, id: String(++schoolSeq), createdAt: new Date().toISOString(), students: [] };
  void boardCode;
  schools.push(school);
  return school;
}

app.post('/api/schools', apiUser, apiAdmin(canAdmin), (req, res) => {
  const b = req.body || {};
  const name = String(b.name ?? '').trim(), city = String(b.city ?? '').trim(), board = String(b.board ?? '').trim();
  const contactEmail = String(b.contactEmail ?? '').trim(), phone = String(b.phone ?? '').trim();
  const fields: Record<string, string> = {};
  if (!name) fields.name = 'School name is required';
  if (!city) fields.city = 'City is required';
  if (!board) fields.board = 'Board is required';
  else if (!(BOARDS as readonly string[]).includes(board)) fields.board = 'Board must be CBSE, ICSE or State';
  if (!contactEmail) fields.contactEmail = 'Contact email is required';
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) fields.contactEmail = 'Enter a valid email address';
  if (phone && !/^\d{10}$/.test(phone)) fields.phone = 'Phone must be 10 digits';
  if (Object.keys(fields).length) return void res.status(400).json({ error: 'Validation failed', fields });
  if (schools.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
    return void res.status(409).json({ error: 'A school with this name already exists', fields: { name: 'A school with this name already exists' } });
  }
  const school = saveSchool({ name, city, board, contactEmail, phone: phone || null });
  lg(res, 'info', `school created id=${school.id}`);
  res.status(201).json({ school: publicSchool(school) });
});

app.get('/api/schools/:id/students', apiUser, (req, res) => {
  const s = findSchool(String(req.params.id));
  if (!s) return void res.status(404).json({ error: 'School not found' });
  res.json({ total: s.students.length, students: s.students });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024 } });
const CSV_ERROR = 'Please upload a CSV file under 1 MB';

function parseCsv(text: string): string[][] {
  return text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
}

app.post('/api/schools/:id/students', apiUser, apiAdmin(), (req, res, next) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') return void res.status(413).json({ error: CSV_ERROR, fields: { file: CSV_ERROR } });
    if (err) return next(err);
    const school = findSchool(String(req.params.id));
    if (!school) return void res.status(404).json({ error: 'School not found' });
    const file = req.file;
    if (!file || !/\.csv$/i.test(file.originalname)) {
      return void res.status(400).json({ error: CSV_ERROR, fields: { file: CSV_ERROR } });
    }
    const rows = parseCsv(file.buffer.toString('utf8'));
    if (!rows.length) return void res.status(400).json({ error: 'The CSV file is empty', fields: { file: 'The CSV file is empty' } });
    const header = rows[0].map((h) => h.toLowerCase());
    const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
    if (missing.length) return void res.status(400).json({ error: `Missing columns: ${missing.join(', ')}`, fields: { file: `Missing columns: ${missing.join(', ')}` } });

    const seen = new Set(school.students.map((s) => s.student_id));
    const rejectedRows: { row: number; student_id: string; reason: string }[] = [];
    const accepted: Student[] = [];
    rows.slice(1).forEach((r, i) => {
      const rec = Object.fromEntries(header.map((h, idx) => [h, r[idx] ?? ''])) as Record<string, string>;
      const st: Student = { student_id: rec.student_id, first_name: rec.first_name, last_name: rec.last_name, grade: rec.grade, dob: rec.dob };
      const blank = REQUIRED_COLUMNS.filter((c) => !rec[c]);
      if (blank.length) return void rejectedRows.push({ row: i + 2, student_id: st.student_id, reason: `Missing value for ${blank.join(', ')}` });
      if (seen.has(st.student_id) && !bugs.BUG_DUP_IDS) {
        lg(res, 'warn', `rejected duplicate student_id ${st.student_id} (${maskName(`${st.first_name} ${st.last_name}`)})`);
        return void rejectedRows.push({ row: i + 2, student_id: st.student_id, reason: 'Duplicate student_id' });
      }
      seen.add(st.student_id);
      accepted.push(st);
    });
    school.students.push(...accepted);
    lg(res, 'info', `students imported school=${school.id} imported=${accepted.length} rejected=${rejectedRows.length}`);
    res.status(accepted.length ? 201 : 200).json({ imported: accepted.length, rejected: rejectedRows.length, rejectedRows });
  });
});

// ---------------------------------------------------------------- spec + hidden bug switchboard
app.get('/openapi.json', (_req, res) => res.json(openapi));

app.get('/__bugs', (_req, res) => res.json(bugs));
app.post('/__bugs', (req, res) => {
  for (const [k, v] of Object.entries(req.body || {})) if ((BUG_NAMES as readonly string[]).includes(k)) bugs[k as BugName] = !!v;
  schoolListHits = 0;
  res.json(bugs);
});

// ---------------------------------------------------------------- fallbacks
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
app.use((req, res) => res.status(404).send(layout('Not found', '<p role="alert">Page not found</p>', currentUser(req))));

app.use((err: Error & { status?: number; statusCode?: number }, req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    res.locals.err = err;
    const body = { error: 'Internal server error', correlationId: res.locals.cid };
    return void (req.path.startsWith('/api/') ? res.status(500).json(body) : res.status(500).send(layout('Server error', `<p role="alert">Something went wrong (ref ${esc(res.locals.cid)}).</p>`, currentUser(req))));
  }
  res.status(status).json({ error: status === 400 ? 'Malformed request body' : err.message });
});

app.listen(PORT, () => {
  const active = BUG_NAMES.filter((b) => bugs[b]);
  console.log(`target-app listening on http://localhost:${PORT}`);
  console.log(`active bugs: ${active.length ? active.join(', ') : 'none'}`);
});
