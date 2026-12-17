/**
 * DEMO MODE SAMPLE DATA (not real results).
 * A fictional school-admin app ("Brightpath Schools") investigated by the agent, following
 * the hackathon's school-onboarding example (scenarios S1–S7). Shown only while Demo mode
 * is on, always behind the demo banner. Never import this file from src/services.
 *
 * `at` = milliseconds after a run starts when the item becomes visible (see script.ts).
 */
import type {
  Analysis,
  ApiCallRef,
  HealProposal,
  Journey,
  NotFoundRequirement,
  Project,
  Run,
  Scenario,
  Screen,
  TestFile,
  TestResult,
  Ticket,
} from '@/types'

export const DEMO_APP_URL = 'https://staging.brightpath.example'
export const DEMO_PROJECT_ID = 'prj-brightpath'
export const DEMO_PROJECT_NAME = 'Brightpath Schools (sample)'
/** Logins the sample app knows. The demo connection check accepts only these. */
export const DEMO_USERS = ['qa.admin@brightpath.example', 'qa.teacher@brightpath.example']

type Timed<T> = T & { at: number }

const daysAgo = (d: number, h = 0) => new Date(Date.now() - (d * 24 + h) * 3_600_000).toISOString()

/* ------------------------------------------------------------------ Projects */

export const brightpath: Project = {
  id: DEMO_PROJECT_ID,
  createdAt: daysAgo(0, 1),
  name: DEMO_PROJECT_NAME,
  appUrl: DEMO_APP_URL,
  environment: 'staging',
  users: [
    { role: 'Admin', username: 'qa.admin@brightpath.example', hasPassword: true },
    { role: 'Teacher (non-admin)', username: 'qa.teacher@brightpath.example', hasPassword: true },
  ],
  requirements: [
    { id: 'rq-1', kind: 'file', name: 'school-onboarding-requirements.pdf', size: 248_300 },
    { id: 'rq-2', kind: 'link', name: 'wiki.brightpath.example/student-import-rules', url: 'https://wiki.brightpath.example/student-import-rules' },
  ],
  openApi: { id: 'oa-1', kind: 'file', name: 'brightpath-api.openapi.yaml', size: 41_200 },
  allowedPaths: ['/login', '/dashboard', '/schools', '/students'],
  blockedActions: ['Delete school', 'Send email to parents'],
  timeLimitMin: 15,
  retries: 1,
  logs: { connector: 'app_insights', endpoint: 'brightpath-staging', hasKey: true },
  jira: { site: 'https://brightpath.atlassian.example', projectKey: 'SCH', hasToken: true },
  repo: { url: 'https://git.brightpath.example/qa/brightpath-e2e', branch: 'main', sourceUrl: 'https://git.brightpath.example/apps/brightpath-api', hasToken: true },
  checkpoints: { scenarios: true, scripts: false, tickets: false, fixes: true },
}

/** A second sample project that only carries run summaries (shows the multi-project view). */
export const northwind: Project = {
  id: 'prj-northwind',
  createdAt: daysAgo(21),
  name: 'Northwind Clinic Portal (sample)',
  appUrl: 'https://test.northwind-clinic.example',
  environment: 'test',
  users: [{ role: 'Receptionist', username: 'qa.reception@northwind-clinic.example', hasPassword: true }],
  requirements: [{ id: 'rq-n1', kind: 'file', name: 'appointments-v3.docx', size: 96_000 }],
  allowedPaths: ['/appointments', '/patients'],
  blockedActions: ['Cancel appointment', 'Send SMS'],
  timeLimitMin: 15,
  retries: 1,
  logs: { connector: 'elk', endpoint: 'logs.northwind-clinic.example', hasKey: true },
  jira: { site: 'https://northwind.atlassian.example', projectKey: 'NCP', hasToken: true },
  repo: { url: 'https://git.northwind-clinic.example/qa/portal-e2e', branch: 'main', hasToken: true },
  checkpoints: { scenarios: true, scripts: false, tickets: true, fixes: true },
  summaryOnly: true,
}

const NW = { project: northwind.name, projectId: northwind.id }
export const northwindRuns: Run[] = [
  { id: 'run-0095', startedAt: daysAgo(1, 3), status: 'completed', ...NW, from: 'run-0094', summary: { scenarios: 9, passed: 17, failed: 1, flaky: 0, defects: 1, tickets: 1, tokens: 3_120, durationMs: 188_000 } },
  { id: 'run-0094', startedAt: daysAgo(3, 5), status: 'completed', ...NW, from: 'run-0093', summary: { scenarios: 9, passed: 16, failed: 2, flaky: 1, defects: 1, tickets: 0, tokens: 3_480, durationMs: 194_000 } },
  { id: 'run-0093', startedAt: daysAgo(6, 2), status: 'completed', ...NW, from: 'run-0091', summary: { scenarios: 9, passed: 18, failed: 0, flaky: 1, defects: 0, tickets: 0, tokens: 2_210, durationMs: 181_000 } },
  { id: 'run-0091', startedAt: daysAgo(9, 4), status: 'completed', ...NW, summary: { screens: 11, scenarios: 9, passed: 15, failed: 3, flaky: 0, defects: 2, tickets: 2, tokens: 51_900, durationMs: 402_000 } },
]

/** Wizard defaults in Demo mode (no passwords: the presenter types one). */
export const demoProjectDefaults = {
  name: 'Brightpath Schools (sample)',
  appUrl: DEMO_APP_URL,
  users: [
    { role: 'Admin', username: 'qa.admin@brightpath.example' },
    { role: 'Teacher (non-admin)', username: 'qa.teacher@brightpath.example' },
  ],
  requirementLinks: ['https://wiki.brightpath.example/student-import-rules'],
  allowedPaths: ['/login', '/dashboard', '/schools', '/students'],
  blockedActions: ['Delete school', 'Send email to parents'],
  jira: { site: 'https://brightpath.atlassian.example', projectKey: 'SCH' },
  repo: { url: 'https://git.brightpath.example/qa/brightpath-e2e', branch: 'main', sourceUrl: 'https://git.brightpath.example/apps/brightpath-api' },
  logs: { connector: 'app_insights' as const, endpoint: 'brightpath-staging' },
}

/* ------------------------------------------------------------------ App map */

export const screens: Timed<Screen>[] = [
  { at: 4200, id: 'sc-login', title: 'Login', path: '/login', forms: 1, fields: 2, linksTo: ['sc-dashboard', 'sc-schools'], fieldNames: ['Email', 'Password'] },
  { at: 5600, id: 'sc-dashboard', title: 'Dashboard', path: '/dashboard', forms: 0, fields: 0, linksTo: ['sc-students'] },
  { at: 7000, id: 'sc-schools', title: 'Schools', path: '/schools', forms: 1, fields: 1, linksTo: ['sc-add-school', 'sc-upload'], fieldNames: ['Search schools'], skipped: ["'Delete school' (blocked action)"] },
  {
    at: 8600,
    id: 'sc-add-school',
    title: 'Add School',
    path: '/schools/new',
    forms: 1,
    fields: 7,
    linksTo: ['sc-upload'],
    fieldNames: ['School name', 'School code', 'District', 'Principal email', 'Phone', 'Address', 'Capacity'],
  },
  { at: 10200, id: 'sc-upload', title: 'Upload Students', path: '/schools/:id/students/upload', forms: 1, fields: 2, linksTo: ['sc-students'], fieldNames: ['Student CSV', 'Update existing students'] },
  { at: 11600, id: 'sc-students', title: 'Students', path: '/schools/:id/students', forms: 1, fields: 2, linksTo: [], fieldNames: ['Search', 'Grade'], skipped: ["'Send email to parents' (blocked action)"] },
]

export const apiCalls: Timed<ApiCallRef>[] = [
  { at: 4200, id: 'a1', method: 'POST', path: '/api/auth/login', screenId: 'sc-login', status: 200 },
  { at: 5600, id: 'a2', method: 'GET', path: '/api/stats', screenId: 'sc-dashboard', status: 200 },
  { at: 7000, id: 'a3', method: 'GET', path: '/api/schools', screenId: 'sc-schools', status: 200 },
  { at: 8600, id: 'a4', method: 'GET', path: '/api/districts', screenId: 'sc-add-school', status: 200 },
  { at: 8600, id: 'a5', method: 'POST', path: '/api/schools', screenId: 'sc-add-school' },
  { at: 10200, id: 'a6', method: 'POST', path: '/api/schools/:id/students/import', screenId: 'sc-upload', status: 202 },
  { at: 11600, id: 'a7', method: 'GET', path: '/api/schools/:id/students', screenId: 'sc-students', status: 200 },
]

export const journeys: Timed<Journey>[] = [
  { at: 13400, id: 'j-onboarding', name: 'School onboarding', screenIds: ['sc-login', 'sc-schools', 'sc-add-school', 'sc-upload'] },
]

export const notFound: Timed<NotFoundRequirement>[] = [
  { at: 13400, requirementId: 'REQ-05', title: 'Export the student roster as PDF', reason: 'No export control on the Schools or Students screens.' },
]

/* ------------------------------------------------------------------ Scenarios (the hackathon's S1–S7) */

const REQ = {
  'REQ-01': 'Only admins can onboard schools',
  'REQ-02': 'Create a school with valid, unique details',
  'REQ-03': 'Import students from a CSV file',
  'REQ-04': 'Validate the student file',
  'REQ-05': 'Export the student roster as PDF',
} as const

export const requirementTitles: Record<string, string> = REQ

const sc = (at: number, s: Omit<Scenario, 'approved' | 'requirementTitle' | 'journeyId'>): Timed<Scenario> => ({
  at,
  ...s,
  approved: null,
  requirementTitle: REQ[s.requirementId as keyof typeof REQ],
  journeyId: 'j-onboarding',
})

export const scenarios: Timed<Scenario>[] = [
  sc(15400, {
    id: 'S1',
    title: 'Onboard a school with valid details and a valid student CSV',
    type: 'positive',
    steps: ['Sign in as Admin', "Open Schools › 'Add school'", 'Fill name, code, district, principal email and address', "Click 'Save school'", "Upload students.csv (40 rows) and click 'Import'"],
    expected: 'School created; all 40 students imported',
    requirementId: 'REQ-02',
  }),
  sc(15400, {
    id: 'S2',
    title: 'Submit the school form with required fields empty',
    type: 'negative',
    steps: ['Sign in as Admin', "Open 'Add school'", 'Leave every field empty', 'Click Submit'],
    expected: 'Field-level validation messages; nothing saved',
    requirementId: 'REQ-02',
  }),
  sc(15400, {
    id: 'S3',
    title: 'Upload a CSV with missing columns',
    type: 'negative',
    steps: ['Sign in as Admin', "Open a school › 'Upload students'", 'Choose students-missing-columns.csv (no grade, guardianEmail)', "Click 'Import'"],
    expected: 'Clear error naming the missing columns',
    requirementId: 'REQ-04',
  }),
  sc(16200, {
    id: 'S4',
    title: 'Upload a CSV with duplicate student IDs',
    type: 'edge',
    steps: ['Sign in as Admin', "Open 'Upload students'", 'Choose students-duplicate-ids.csv (2 rows share an ID)', "Click 'Import'"],
    expected: 'Duplicates reported; valid rows imported',
    requirementId: 'REQ-03',
  }),
  sc(16200, {
    id: 'S5',
    title: 'Upload a non-CSV file or a very large file',
    type: 'edge',
    steps: ['Sign in as Admin', "Open 'Upload students'", 'Choose students.xlsx, then a 6 MB CSV'],
    expected: 'Rejected with a helpful message',
    requirementId: 'REQ-04',
  }),
  sc(16800, {
    id: 'S6',
    title: 'Onboard a school whose name already exists',
    type: 'negative',
    steps: ['Sign in as Admin', "Open 'Add school'", "Enter the name 'Riverside Primary' (already exists)", "Click 'Save school'"],
    expected: 'Duplicate prevented',
    requirementId: 'REQ-02',
  }),
  sc(16800, {
    id: 'S7',
    title: 'A non-admin user tries to open the onboarding page',
    type: 'negative',
    steps: ['Sign in as Teacher (non-admin)', 'Open /schools/new directly'],
    expected: 'Access denied',
    requirementId: 'REQ-01',
  }),
]

/* ------------------------------------------------------------------ Results: first run (exploration) */

const CORR = 'c0rr-7f3a9e21'
const CORR2 = 'c0rr-91b2d4c0'

const pass = (scenarioId: string, layer: 'ui' | 'api', durationMs: number, extra: Partial<TestResult['evidence']> = {}): TestResult => ({
  scenarioId,
  layer,
  status: 'passed',
  durationMs,
  evidence: { network: [], console: [], ...extra },
})

const apiChecks = (status: boolean, shape = true, values = true) => [
  { label: 'Status code', passed: status },
  { label: 'Response shape (OpenAPI)', passed: shape },
  { label: 'Key values', passed: values },
]
const SPEC = 'brightpath-api.openapi.yaml'

const s1Request =
  '{"name":"Riverside Primary North","code":"RSP-014","districtId":"dst-north-valley","principalEmail":"anita.rao@brightpath.example","phone":"+44 20 7946 0958","token":"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJxYSJ9.c2lnbmF0dXJl"}'

const s1Ui = (corr: string): TestResult => ({
  scenarioId: 'S1',
  layer: 'ui',
  status: 'failed',
  durationMs: 6410,
  error: "Expected toast 'School created' but saw 'Something went wrong. Please try again.'",
  evidence: {
    failedStep: "Click 'Save school' and wait for the confirmation toast",
    correlationId: corr,
    screenshot: '/demo/evidence/s1-add-school.svg',
    har: '/demo/evidence/s1-network.har',
    network: [
      { method: 'GET', url: `${DEMO_APP_URL}/api/districts`, status: 200, durationMs: 48 },
      { method: 'POST', url: `${DEMO_APP_URL}/api/schools`, status: 500, durationMs: 412, correlationId: corr, requestBody: s1Request, responseBody: `{"error":"Internal Server Error","requestId":"${corr}"}` },
      { method: 'GET', url: `${DEMO_APP_URL}/api/schools?page=1`, status: 304, durationMs: 22 },
    ],
    console: [
      { level: 'info', text: '[router] navigated to /schools/new' },
      { level: 'error', text: `POST ${DEMO_APP_URL}/api/schools 500 (Internal Server Error)` },
      { level: 'error', text: 'Uncaught (in promise) AxiosError: Request failed with status code 500' },
      { level: 'warn', text: 'Toast shown: "Something went wrong. Please try again."' },
    ],
  },
})

const s1Api = (corr: string): TestResult => ({
  scenarioId: 'S1',
  layer: 'api',
  status: 'failed',
  durationMs: 430,
  error: 'POST /api/schools: expected 201 Created, received 500 Internal Server Error',
  evidence: {
    correlationId: corr,
    specSource: SPEC,
    checks: apiChecks(false, false, false),
    network: [
      {
        method: 'POST',
        url: `${DEMO_APP_URL}/api/schools`,
        status: 500,
        durationMs: 409,
        correlationId: corr,
        requestBody: '{"name":"Riverside Primary North","code":"RSP-015","districtId":"dst-north-valley","principalEmail":"anita.rao@brightpath.example"}',
        responseBody: `{"error":"Internal Server Error","requestId":"${corr}"}`,
      },
    ],
    console: [],
  },
})

const okApi = (scenarioId: string, durationMs: number, status: number, url: string, method = 'POST', responseBody?: string) =>
  pass(scenarioId, 'api', durationMs, {
    specSource: SPEC,
    checks: apiChecks(true),
    network: [{ method, url: `${DEMO_APP_URL}${url}`, status, durationMs: Math.round(durationMs * 0.8), responseBody }],
  })

export const results: Timed<TestResult>[] = [
  { at: 22800, ...s1Ui(CORR) },
  { at: 22800, ...s1Api(CORR) },
  {
    at: 24400,
    scenarioId: 'S2',
    layer: 'ui',
    status: 'failed',
    durationMs: 30_000,
    error: "TimeoutError: getByRole('button', { name: 'Submit' }) resolved to 0 elements after 30000ms",
    evidence: {
      failedStep: "Click 'Submit' on the empty school form",
      screenshot: '/demo/evidence/s2-add-school.svg',
      network: [{ method: 'GET', url: `${DEMO_APP_URL}/api/districts`, status: 200, durationMs: 51 }],
      console: [{ level: 'info', text: '[router] navigated to /schools/new' }],
    },
  },
  { at: 24400, ...okApi('S2', 110, 422, '/api/schools', 'POST', '{"errors":{"name":"Required","code":"Required","districtId":"Required"}}') },
  { at: 25800, ...pass('S3', 'ui', 3480) },
  { at: 25800, ...okApi('S3', 140, 422, '/api/schools/rsp-013/students/import', 'POST', '{"error":"Missing columns: grade, guardianEmail"}') },
  {
    at: 27400,
    ...pass('S4', 'ui', 7820, {
      retries: 1,
      network: [
        {
          method: 'POST',
          url: `${DEMO_APP_URL}/api/schools/rsp-013/students/import`,
          status: 207,
          durationMs: 1240,
          requestBody: '{"students":[{"studentId":"ST-1001","studentName":"Aarav Mehta","grade":4},{"studentId":"ST-1001","studentName":"Lena Okafor","grade":4}]}',
          responseBody: '{"imported":38,"duplicates":["ST-1001"]}',
        },
      ],
    }),
  },
  { at: 27400, ...okApi('S4', 960, 207, '/api/schools/rsp-013/students/import', 'POST', '{"imported":38,"duplicates":["ST-1001"]}') },
  { at: 28800, ...pass('S5', 'ui', 2950) },
  { at: 28800, ...okApi('S5', 90, 415, '/api/schools/rsp-013/students/import', 'POST', '{"error":"Only .csv files up to 5 MB are accepted"}') },
  { at: 29800, ...pass('S6', 'ui', 2960) },
  { at: 29800, ...okApi('S6', 120, 409, '/api/schools', 'POST', '{"error":"A school with this name already exists"}') },
  { at: 30600, ...pass('S7', 'ui', 2210) },
  { at: 30600, ...okApi('S7', 80, 403, '/api/schools/new', 'GET', '{"error":"Forbidden"}') },
]

/* ------------------------------------------------------------------ Analysis: first run */

const T = '2026-12-17T10:42:18'
const s1Logs = (corr: string, t = T) => [
  { n: 1, level: 'info' as const, text: `${t}.204Z INFO  [${corr}] POST /api/schools received (body 412 B)`, correlationId: corr },
  { n: 2, level: 'info' as const, text: `${t}.211Z INFO  [${corr}] SchoolController.post validated payload`, correlationId: corr },
  { n: 3, level: 'error' as const, text: `${t}.597Z ERROR [${corr}] Unhandled error in SchoolService.create`, correlationId: corr },
  { n: 4, level: 'error' as const, stack: true, text: "TypeError: Cannot read properties of undefined (reading 'name')" },
  { n: 5, level: 'error' as const, stack: true, text: '    at SchoolService.create (src/schools/school.service.ts:58:41)' },
  { n: 6, level: 'error' as const, stack: true, text: '    at SchoolController.post (src/schools/school.controller.ts:23:18)' },
  { n: 7, level: 'error' as const, stack: true, text: '    at Layer.handle (node_modules/express/lib/router/layer.js:95:5)' },
  { n: 8, level: 'error' as const, text: `${t}.613Z ERROR [${corr}] 500 Internal Server Error in 409 ms`, correlationId: corr },
]

const s1Explanation =
  "The form and the test are fine: the browser sent a valid request, and the API test fails in exactly the same way. The server crashes while creating the school: SchoolService.create reads district.timezone.name, but the 'North Valley' district has no timezone, so the lookup is undefined. Fix the backend to handle a missing timezone (or return a 422) instead of failing with a 500."

export const analysis: Timed<Analysis>[] = [
  { at: 33000, scenarioId: 'S1', category: 'backend_defect', confidence: 0.92, explanation: s1Explanation, logLines: s1Logs(CORR) },
  {
    at: 34400,
    scenarioId: 'S2',
    category: 'script_issue',
    confidence: 0.88,
    explanation:
      "The app works; the test is out of date. The Submit button was renamed 'Save school' (it now has data-testid=\"save-school\"), so the role locator for 'Submit' finds nothing. The API rejects the empty form with a 422 and field errors, and the page shows the same messages. Update the locator; no bug raised.",
    logLines: [
      { n: 1, level: 'info', text: "pw:api  waiting for getByRole('button', { name: 'Submit' })" },
      { n: 2, level: 'warn', text: 'pw:api  locator resolved to 0 elements (retrying for 30000 ms)' },
      { n: 3, level: 'info', text: 'dom     candidate: <button data-testid="save-school" type="submit">Save school</button>' },
      { n: 4, level: 'error', text: "TimeoutError: getByRole('button', { name: 'Submit' }) resolved to 0 elements after 30000ms" },
    ],
  },
]

/* ------------------------------------------------------------------ Tickets & fixes: first run */

const s1Draft: Ticket['draft'] = {
  title: 'POST /api/schools returns 500 when the district has no timezone',
  steps: ['Sign in as an admin', "Open Schools › 'Add school'", "Fill valid details and choose the district 'North Valley'", "Click 'Save school'"],
  expected: "201 Created and the toast 'School created'",
  actual: "500 Internal Server Error; the page shows 'Something went wrong. Please try again.'",
  rootCause: 'SchoolService.create reads district.timezone.name without checking that the district has a timezone (school.service.ts:58).',
  severity: 'critical',
  attachments: ['s1-add-school.png', 's1-network.har', 'console.log', 'server-log.txt'],
}

export const tickets: Timed<Ticket>[] = [{ at: 37200, scenarioId: 'S1', jiraKey: 'SCH-142', url: 'https://brightpath.atlassian.example/browse/SCH-142', draft: s1Draft }]

export const heal: Timed<HealProposal>[] = [
  {
    at: 38600,
    scenarioId: 'S2',
    kind: 'script',
    file: 'tests/pages/AddSchoolPage.ts',
    before: "    this.submit = page.getByRole('button', { name: 'Submit' })",
    after: "    this.submit = page.getByTestId('save-school')",
    branch: 'heal/s2-submit-locator',
    reason: "The Submit button is now 'Save school' with data-testid=\"save-school\". S2 re-ran with the new locator and passed.",
    rerun: 'passed',
  },
  {
    at: 39400,
    scenarioId: 'S1',
    kind: 'app',
    file: 'src/schools/school.service.ts',
    before: '    const tz = district.timezone.name',
    after: '    const tz = district.timezone?.name ?? DEFAULT_TIMEZONE',
    branch: 'fix/sch-142-missing-timezone',
    reason: 'Proposed fix for SCH-142: fall back to the default timezone when a district has none, instead of crashing.',
    ticketKey: 'SCH-142',
  },
]

/* ------------------------------------------------------------------ Regression rerun (re-uses the saved suite) */

const CORR3 = 'c0rr-5e0a7731'

export const regressionResults: Timed<TestResult>[] = [
  { at: 1200, ...s1Ui(CORR3) },
  { at: 1200, ...s1Api(CORR3) },
  { at: 2400, ...pass('S2', 'ui', 2380, { note: 'Ran with the healed locator from heal/s2-submit-locator' }) },
  { at: 2400, ...okApi('S2', 110, 422, '/api/schools', 'POST', '{"errors":{"name":"Required","code":"Required","districtId":"Required"}}') },
  { at: 3400, ...pass('S3', 'ui', 3390) },
  { at: 3400, ...okApi('S3', 130, 422, '/api/schools/rsp-013/students/import') },
  { at: 4400, ...pass('S4', 'ui', 6950) },
  { at: 4400, ...okApi('S4', 900, 207, '/api/schools/rsp-013/students/import') },
  { at: 5400, ...pass('S5', 'ui', 2880) },
  { at: 5400, ...okApi('S5', 85, 415, '/api/schools/rsp-013/students/import') },
  { at: 6400, ...pass('S6', 'ui', 3010) },
  { at: 6400, ...okApi('S6', 115, 409, '/api/schools') },
  {
    at: 8200,
    scenarioId: 'S7',
    layer: 'ui',
    status: 'failed',
    durationMs: 21_400,
    error: 'Sign-in failed: POST /api/auth/login returned 503 Service Unavailable (3 attempts)',
    evidence: {
      failedStep: 'Sign in as Teacher (non-admin)',
      correlationId: CORR2,
      retries: 2,
      network: [{ method: 'POST', url: `${DEMO_APP_URL}/api/auth/login`, status: 503, durationMs: 6_020, correlationId: CORR2, responseBody: '{"error":"Service Unavailable"}' }],
      console: [{ level: 'error', text: `POST ${DEMO_APP_URL}/api/auth/login 503 (Service Unavailable)` }],
    },
  },
  {
    at: 8200,
    scenarioId: 'S7',
    layer: 'api',
    status: 'failed',
    durationMs: 18_200,
    error: 'POST /api/auth/login: expected 200 OK, received 503 Service Unavailable (3 attempts)',
    evidence: {
      correlationId: CORR2,
      retries: 2,
      specSource: SPEC,
      checks: apiChecks(false, true, false),
      network: [{ method: 'POST', url: `${DEMO_APP_URL}/api/auth/login`, status: 503, durationMs: 6_004, correlationId: CORR2, responseBody: '{"error":"Service Unavailable"}' }],
      console: [],
    },
  },
]

const T2 = '2026-12-17T11:06:52'
export const regressionAnalysis: Timed<Analysis>[] = [
  { at: 10000, scenarioId: 'S1', category: 'backend_defect', confidence: 0.93, explanation: s1Explanation, logLines: s1Logs(CORR3, T2) },
  {
    at: 11200,
    scenarioId: 'S7',
    category: 'environment',
    confidence: 0.55,
    explanation:
      'Both tests failed before reaching the onboarding page: the sign-in call returned 503 Service Unavailable on every retry, and the log shows the auth service restarting at the same time. This looks like a staging environment problem rather than a defect, but the evidence is thin, so it is marked for review. No bug raised; the environment is flagged.',
    logLines: [
      { n: 1, level: 'warn', text: `${T2}.110Z WARN  [${CORR2}] auth-service: upstream not ready (pod restarting)`, correlationId: CORR2 },
      { n: 2, level: 'error', text: `${T2}.116Z ERROR [${CORR2}] POST /api/auth/login 503 Service Unavailable`, correlationId: CORR2 },
      { n: 3, level: 'info', text: `${T2}.940Z INFO  auth-service: readiness probe passed` },
    ],
  },
]

export const regressionTickets: Timed<Ticket>[] = [
  {
    at: 13200,
    scenarioId: 'S1',
    jiraKey: 'SCH-142',
    url: 'https://brightpath.atlassian.example/browse/SCH-142',
    draft: s1Draft,
    comment: { ts: new Date().toISOString(), body: 'Seen again in the regression rerun: same 500 and stack trace (school.service.ts:58). Evidence attached.' },
  },
]

/* ------------------------------------------------------------------ Generated test code */

const t = (at: number, path: string, kind: TestFile['kind'], content: string): Timed<TestFile> => ({ at, path, kind, content })

export const testFiles: Timed<TestFile>[] = [
  t(18600, 'tests/pages/LoginPage.ts', 'page', `import type { Page, Locator } from '@playwright/test'

export class LoginPage {
  readonly email: Locator
  readonly password: Locator
  readonly signIn: Locator

  constructor(private readonly page: Page) {
    this.email = page.getByLabel('Email')
    this.password = page.getByLabel('Password')
    this.signIn = page.getByRole('button', { name: 'Sign in' })
  }

  async goto() {
    await this.page.goto('/login')
  }

  async signInAs(user: string, password: string) {
    await this.email.fill(user)
    await this.password.fill(password)
    await this.signIn.click()
  }
}
`),
  t(18600, 'tests/pages/SchoolsPage.ts', 'page', `import type { Page, Locator } from '@playwright/test'

export class SchoolsPage {
  readonly addSchool: Locator
  readonly rows: Locator

  constructor(private readonly page: Page) {
    this.addSchool = page.getByRole('link', { name: 'Add school' })
    this.rows = page.getByRole('row')
  }

  row(name: string) {
    return this.rows.filter({ hasText: name })
  }
}
`),
  t(18600, 'tests/pages/AddSchoolPage.ts', 'page', `import type { Page, Locator } from '@playwright/test'

export interface SchoolInput {
  name: string
  code: string
  district: string
  principalEmail: string
  address: string
}

export class AddSchoolPage {
  readonly submit: Locator
  readonly toast: Locator
  readonly accessDenied: Locator

  constructor(private readonly page: Page) {
    this.submit = page.getByRole('button', { name: 'Submit' })
    this.toast = page.getByRole('status')
    this.accessDenied = page.getByRole('heading', { name: 'Access denied' })
  }

  async goto() {
    await this.page.goto('/schools/new')
  }

  async fill(school: SchoolInput) {
    await this.page.getByLabel('School name').fill(school.name)
    await this.page.getByLabel('School code').fill(school.code)
    await this.page.getByLabel('District').selectOption({ label: school.district })
    await this.page.getByLabel('Principal email').fill(school.principalEmail)
    await this.page.getByLabel('Address').fill(school.address)
  }

  fieldError(field: string) {
    return this.page.getByTestId(\`error-\${field}\`)
  }
}
`),
  t(18600, 'tests/pages/UploadStudentsPage.ts', 'page', `import type { Page, Locator } from '@playwright/test'

export class UploadStudentsPage {
  readonly file: Locator
  readonly importButton: Locator
  readonly message: Locator

  constructor(private readonly page: Page) {
    this.file = page.getByLabel('Student CSV')
    this.importButton = page.getByRole('button', { name: 'Import' })
    this.message = page.getByRole('alert')
  }

  async goto(schoolId: string) {
    await this.page.goto(\`/schools/\${schoolId}/students/upload\`)
  }

  async upload(path: string) {
    await this.file.setInputFiles(path)
    await this.importButton.click()
  }
}
`),
  t(20200, 'tests/specs/school-onboarding.spec.ts', 'spec', `import { test, expect } from '@playwright/test'
import { LoginPage } from '../pages/LoginPage'
import { SchoolsPage } from '../pages/SchoolsPage'
import { AddSchoolPage } from '../pages/AddSchoolPage'
import { UploadStudentsPage } from '../pages/UploadStudentsPage'
import schools from '../data/schools.json'

// Credentials come from the environment, never from the repository.
const admin = { user: process.env.QA_ADMIN_USER!, password: process.env.QA_ADMIN_PASSWORD! }
const teacher = { user: process.env.QA_TEACHER_USER!, password: process.env.QA_TEACHER_PASSWORD! }

test.describe('School onboarding', () => {
  test('S1 onboard a school with valid details and a valid student CSV', async ({ page }) => {
    await new LoginPage(page).goto()
    await new LoginPage(page).signInAs(admin.user, admin.password)
    await new SchoolsPage(page).addSchool.click()
    const form = new AddSchoolPage(page)
    await form.fill(schools.valid)
    await form.submit.click()
    await expect(form.toast).toHaveText('School created')
    const upload = new UploadStudentsPage(page)
    await upload.upload('tests/data/students.csv')
    await expect(upload.message).toHaveText('40 students imported')
  })

  test('S2 submit the school form with required fields empty', async ({ page }) => {
    await new LoginPage(page).goto()
    await new LoginPage(page).signInAs(admin.user, admin.password)
    const form = new AddSchoolPage(page)
    await form.goto()
    await form.submit.click()
    await expect(form.fieldError('name')).toHaveText('Required')
    await expect(form.fieldError('code')).toHaveText('Required')
  })

  test('S6 onboard a school whose name already exists', async ({ page }) => {
    await new LoginPage(page).goto()
    await new LoginPage(page).signInAs(admin.user, admin.password)
    const form = new AddSchoolPage(page)
    await form.goto()
    await form.fill(schools.duplicateName)
    await form.submit.click()
    await expect(form.fieldError('name')).toHaveText('A school with this name already exists')
  })

  test('S7 a non-admin user cannot open the onboarding page', async ({ page }) => {
    await new LoginPage(page).goto()
    await new LoginPage(page).signInAs(teacher.user, teacher.password)
    const form = new AddSchoolPage(page)
    await form.goto()
    await expect(form.accessDenied).toBeVisible()
  })
})
`),
  t(20200, 'tests/specs/student-upload.spec.ts', 'spec', `import { test, expect } from '@playwright/test'
import { LoginPage } from '../pages/LoginPage'
import { UploadStudentsPage } from '../pages/UploadStudentsPage'

const admin = { user: process.env.QA_ADMIN_USER!, password: process.env.QA_ADMIN_PASSWORD! }
const SCHOOL = 'rsp-013'

test.describe('Student upload', () => {
  test.beforeEach(async ({ page }) => {
    await new LoginPage(page).goto()
    await new LoginPage(page).signInAs(admin.user, admin.password)
    await new UploadStudentsPage(page).goto(SCHOOL)
  })

  test('S3 upload a CSV with missing columns', async ({ page }) => {
    const upload = new UploadStudentsPage(page)
    await upload.upload('tests/data/students-missing-columns.csv')
    await expect(upload.message).toContainText('Missing columns: grade, guardianEmail')
  })

  test('S4 upload a CSV with duplicate student IDs', async ({ page }) => {
    const upload = new UploadStudentsPage(page)
    await upload.upload('tests/data/students-duplicate-ids.csv')
    await expect(upload.message).toContainText('1 duplicate student ID: ST-1001')
  })

  test('S5 reject a non-CSV file', async ({ page }) => {
    const upload = new UploadStudentsPage(page)
    await upload.upload('tests/data/students.xlsx')
    await expect(upload.message).toHaveText('Only .csv files up to 5 MB are accepted')
  })
})
`),
  t(20200, 'tests/api/schools.api.spec.ts', 'api', `import { test, expect } from '@playwright/test'
import schools from '../data/schools.json'

// Built from the calls recorded during exploration and checked against brightpath-api.openapi.yaml
test.describe('Schools API', () => {
  test('S1 POST /api/schools creates a school', async ({ request }) => {
    const res = await request.post('/api/schools', { data: schools.validApi })
    expect(res.status()).toBe(201)
    expect(await res.json()).toMatchObject({ id: expect.any(String), name: schools.validApi.name })
  })

  test('S2 POST /api/schools rejects an empty body', async ({ request }) => {
    const res = await request.post('/api/schools', { data: {} })
    expect(res.status()).toBe(422)
    expect((await res.json()).errors).toHaveProperty('name', 'Required')
  })

  test('S6 POST /api/schools rejects a duplicate name', async ({ request }) => {
    const res = await request.post('/api/schools', { data: schools.duplicateName })
    expect(res.status()).toBe(409)
  })

  test('S7 non-admin gets 403 on the onboarding API', async ({ request }) => {
    const res = await request.get('/api/schools/new', { headers: { 'x-test-role': 'teacher' } })
    expect(res.status()).toBe(403)
  })
})
`),
  t(20200, 'tests/api/students-import.api.spec.ts', 'api', `import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const importUrl = '/api/schools/rsp-013/students/import'
const csv = (name: string) => ({ name, mimeType: 'text/csv', buffer: readFileSync(\`tests/data/\${name}\`) })

test.describe('Student import API', () => {
  test('S3 missing columns are named in the error', async ({ request }) => {
    const res = await request.post(importUrl, { multipart: { file: csv('students-missing-columns.csv') } })
    expect(res.status()).toBe(422)
    expect((await res.json()).error).toContain('grade, guardianEmail')
  })

  test('S4 duplicate IDs are reported, valid rows imported', async ({ request }) => {
    const res = await request.post(importUrl, { multipart: { file: csv('students-duplicate-ids.csv') } })
    expect(res.status()).toBe(207)
    expect(await res.json()).toMatchObject({ duplicates: ['ST-1001'] })
  })

  test('S5 non-CSV files are rejected', async ({ request }) => {
    const res = await request.post(importUrl, { multipart: { file: { name: 'students.xlsx', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') } } })
    expect(res.status()).toBe(415)
  })
})
`),
  t(20200, 'tests/data/schools.json', 'data', `{
  "valid": {
    "name": "Riverside Primary North",
    "code": "RSP-014",
    "district": "North Valley",
    "principalEmail": "anita.rao@brightpath.example",
    "address": "12 Mill Lane"
  },
  "validApi": {
    "name": "Riverside Primary North",
    "code": "RSP-015",
    "districtId": "dst-north-valley",
    "principalEmail": "anita.rao@brightpath.example"
  },
  "duplicateName": {
    "name": "Riverside Primary",
    "code": "RSP-099",
    "district": "North Valley",
    "principalEmail": "anita.rao@brightpath.example",
    "address": "12 Mill Lane"
  }
}
`),
  t(20200, 'tests/data/students.csv', 'data', `studentId,studentName,grade,guardianEmail
ST-1001,Aarav Mehta,4,guardian1@brightpath.example
ST-1002,Lena Okafor,4,guardian2@brightpath.example
ST-1003,Mateo Silva,5,guardian3@brightpath.example
ST-1004,Priya Nair,5,guardian4@brightpath.example
`),
  t(20200, 'tests/data/students-missing-columns.csv', 'data', `studentId,studentName
ST-2001,Noah Becker
ST-2002,Amara Diallo
`),
  t(20200, 'tests/data/students-duplicate-ids.csv', 'data', `studentId,studentName,grade,guardianEmail
ST-1001,Aarav Mehta,4,guardian1@brightpath.example
ST-1001,Lena Okafor,4,guardian2@brightpath.example
ST-1005,Yuki Tanaka,5,guardian5@brightpath.example
`),
]
