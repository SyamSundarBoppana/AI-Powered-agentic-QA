import { AgentCtx, AppMap, Feature, Scenario, ScenariosFile, ScenariosSchema, loadConfig, log, readJson, writeJson } from './common';
import { askJSON } from './llm';

interface Tpl { kind: string; layer: 'ui' | 'api'; type: Scenario['type']; match: RegExp; title: string; steps: string[]; expected: string }
const TEMPLATES: Tpl[] = [
  { kind: 'login_ok', layer: 'ui', type: 'positive', match: /auth|login/i, title: 'Login with valid credentials lands on the Dashboard', steps: ['Open /login', 'Enter valid admin username and password', 'Click Sign in'], expected: 'User is redirected to the Dashboard' },
  { kind: 'login_bad', layer: 'ui', type: 'negative', match: /auth|login/i, title: 'Login with a wrong password shows an error', steps: ['Open /login', 'Enter admin username and a wrong password', 'Click Sign in'], expected: 'An "Invalid username or password" alert is shown and the user stays on /login' },
  { kind: 'api_unauth', layer: 'api', type: 'negative', match: /auth|login/i, title: 'Unauthenticated API call is rejected with 401', steps: ['GET /api/schools without a token'], expected: 'HTTP 401' },
  { kind: 'schools_list', layer: 'ui', type: 'positive', match: /schools? list|list of schools/i, title: 'Signed-in user sees the Schools list', steps: ['Login as admin', 'Open the Schools page'], expected: 'Schools heading and table are visible' },
  { kind: 'schools_list_api', layer: 'api', type: 'positive', match: /schools? list|list of schools/i, title: 'GET /api/schools returns the seeded school', steps: ['Login via API as admin', 'GET /api/schools'], expected: '200 and Greenwood High is listed' },
  { kind: 'dashboard_counts_ui', layer: 'ui', type: 'positive', match: /dashboard/i, title: 'Dashboard counts match the data', steps: ['Login as admin', 'Read school and student counts from the Dashboard', 'Compare with GET /api/schools'], expected: 'Counts match the API' },
  { kind: 'school_detail_count_ui', layer: 'ui', type: 'positive', match: /school detail/i, title: 'School detail "Total students" matches the API', steps: ['Create a school and upload valid-students.csv via API', 'Open the school detail page'], expected: 'Total students equals the API student count and the number of rows' },
  { kind: 'upload_teacher_api', layer: 'api', type: 'negative', match: /access control/i, title: 'Teacher cannot upload students (403)', steps: ['Create a school via API as admin', 'Login via API as teacher', 'Upload valid-students.csv'], expected: 'HTTP 403 "Access denied"' },
  { kind: 'add_school_ui', layer: 'ui', type: 'positive', match: /add school/i, title: 'Admin adds a school through the form and continues to student upload', steps: ['Login as admin', 'Click Add School', 'Fill name, city, board and contact email', 'Click Create school'], expected: 'User lands on the Upload Students page for the new school' },
  { kind: 'add_school_validation_ui', layer: 'ui', type: 'negative', match: /add school/i, title: 'Add School form rejects empty required fields', steps: ['Login as admin', 'Open Add School', 'Click Create school with all fields empty'], expected: 'Each empty required field shows its own message' },
  { kind: 'add_school_api', layer: 'api', type: 'positive', match: /add school/i, title: 'POST /api/schools creates a school', steps: ['Login via API as admin', 'POST /api/schools with valid data'], expected: '201 and the school appears in GET /api/schools' },
  { kind: 'add_school_dup_api', layer: 'api', type: 'negative', match: /add school/i, title: 'Duplicate school name is rejected with 409', steps: ['Create a school via API', 'Create another school with the same name'], expected: '409 with a message naming the duplicate' },
  { kind: 'add_school_teacher_api', layer: 'api', type: 'negative', match: /access control/i, title: 'Teacher cannot create a school (403)', steps: ['Login via API as teacher', 'POST /api/schools'], expected: 'HTTP 403' },
  { kind: 'add_school_teacher_ui', layer: 'ui', type: 'negative', match: /access control/i, title: 'Teacher has no Add School access in the UI', steps: ['Login as teacher', 'Check the Schools page has no Add School link', 'Open /schools/new directly'], expected: '403 page saying "Access denied"' },
  { kind: 'upload_valid_ui', layer: 'ui', type: 'positive', match: /upload/i, title: 'Admin uploads a valid students CSV', steps: ['Create a school via API', 'Login as admin', 'Open its Upload Students page', 'Choose valid-students.csv', 'Click Upload'], expected: 'Summary "Imported 10 students, rejected 0"' },
  { kind: 'upload_missing_col_api', layer: 'api', type: 'negative', match: /upload/i, title: 'CSV with a missing column is rejected and names the column', steps: ['Create a school via API', 'Upload missing-columns.csv'], expected: '400 "Missing columns: grade, dob"' },
  { kind: 'upload_dup_ids_api', layer: 'api', type: 'negative', match: /upload/i, title: 'Duplicate student IDs are rejected and valid rows imported', steps: ['Create a school via API', 'Upload duplicate-ids.csv'], expected: '4 imported, 2 rejected (S201, S202)' },
  { kind: 'upload_not_csv_api', layer: 'api', type: 'edge', match: /upload/i, title: 'Non-CSV file is rejected', steps: ['Create a school via API', 'Upload not-a-csv.txt'], expected: '400 "Please upload a CSV file under 1 MB"' },
  { kind: 'upload_too_large_api', layer: 'api', type: 'edge', match: /upload/i, title: 'CSV larger than 1MB is rejected', steps: ['Create a school via API', 'Upload a 1.2MB .csv'], expected: '413 "Please upload a CSV file under 1 MB"' },
];

function heuristicPlan(features: Feature[], map: AppMap): { scenarios: Scenario[] } {
  const reached = new Set(map.featureCoverage.filter((c) => c.status === 'found').map((c) => c.featureId));
  const scenarios: Scenario[] = [];
  for (const t of TEMPLATES) {
    const f = features.find((x) => reached.has(x.id) && t.match.test(x.title));
    if (!f) continue;
    scenarios.push({ id: `S${scenarios.length + 1}`, title: t.title, type: t.type, layer: t.layer, steps: t.steps, expected: t.expected, requirementId: f.id, kind: t.kind, approved: false });
  }
  return { scenarios };
}

export async function run({ project, runId, auto }: AgentCtx) {
  loadConfig(project);
  const features: Feature[] = readJson(runId, 'requirements.json').features;
  const map: AppMap = readJson(runId, 'app-map.json');
  const out = await askJSON(
    `You are a senior QA engineer. Design test scenarios that cover every feature that exists in the app map: positive, negative and edge cases. Mix layers: "ui" for browser flows, "api" for direct endpoint checks (status codes, validation messages, authorization). Use only screens, fields and API calls present in the app map. Ids are S1, S2... Each scenario references the requirementId it covers. Do not invent scenarios for features marked "not found". Keep steps short and concrete.`,
    `FEATURES: ${JSON.stringify(features)}\nAPP MAP: ${JSON.stringify({ screens: map.screens, apiCalls: map.apiCalls, journeys: map.journeys, featureCoverage: map.featureCoverage })}\n\nReturn {"scenarios":[{"id":"S1","title":"...","type":"positive|negative|edge","layer":"ui|api","steps":["..."],"expected":"...","requirementId":"R1","approved":false}]}`,
    ScenariosSchema, { runId, task: 'planner', maxTokens: 8000, fallback: () => heuristicPlan(features, map) },
  );
  const scenarios = out.scenarios.map((s) => ({ ...s, approved: !!auto }));
  const coverage = features.map((f) => {
    const ids = scenarios.filter((s) => s.requirementId === f.id).map((s) => s.id);
    return { requirementId: f.id, title: f.title, scenarioIds: ids, covered: ids.length > 0 };
  });
  const file: ScenariosFile = { scenarios, coverage };
  writeJson(runId, 'scenarios.json', file);
  log('planner', `${scenarios.length} scenarios (${auto ? 'auto-approved' : 'awaiting approval'}); uncovered requirements: ${coverage.filter((c) => !c.covered).map((c) => c.requirementId).join(', ') || 'none'}`);
}
