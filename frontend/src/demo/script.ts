/**
 * DEMO MODE scripted event streams (sample, not real runs).
 * Mirrors the shape of GET /api/runs/:id/events. `at` is ms after the run starts.
 *
 * Events with `only` are included only when the run does (paused: true) or does not
 * (paused: false) stop at that checkpoint. A `waiting` event pauses the replay until a
 * person decides (Scenarios page, Approvals panel, ticket or fix dialogs).
 */
import type { AgentEventStatus, AgentName, CheckpointKind } from '@/types'
import { DEMO_APP_URL } from './data'

export interface ScriptedEvent {
  at: number
  agent: AgentName
  status: AgentEventStatus
  message: string
  /** LLM tokens used so far in this run (drives the token counter) */
  tokens?: number
  checkpoint?: CheckpointKind
  only?: { checkpoint: CheckpointKind; paused: boolean }
}

const paused = (checkpoint: CheckpointKind) => ({ checkpoint, paused: true })
const unpaused = (checkpoint: CheckpointKind) => ({ checkpoint, paused: false })

/** First run of a new project: every agent, about 41 s plus any time spent at checkpoints. */
export const explorationScript: ScriptedEvent[] = [
  { at: 0, agent: 'reader', status: 'started', message: 'Reading school-onboarding-requirements.pdf and 1 linked page' },
  { at: 1500, agent: 'reader', status: 'progress', message: 'Extracted REQ-01 … REQ-05', tokens: 3_120 },
  { at: 2800, agent: 'reader', status: 'done', message: '5 requirements parsed', tokens: 4_480 },

  { at: 3000, agent: 'explorer', status: 'started', message: `Opening ${DEMO_APP_URL}/login · time limit 15 min · staying inside /login /dashboard /schools /students` },
  { at: 4200, agent: 'explorer', status: 'progress', message: 'Discovered Login  /login  (1 form: Email, Password)', tokens: 6_010 },
  { at: 5600, agent: 'explorer', status: 'progress', message: 'Signed in as Admin · discovered Dashboard  /dashboard', tokens: 7_940 },
  { at: 7000, agent: 'explorer', status: 'progress', message: 'Discovered Schools  /schools  · GET /api/schools', tokens: 9_200 },
  { at: 7800, agent: 'explorer', status: 'progress', message: "Skipped 'Delete school' (blocked action)" },
  { at: 8600, agent: 'explorer', status: 'progress', message: 'Discovered Add School  /schools/new  (7 fields) · filled with realistic test data · POST /api/schools', tokens: 11_650 },
  { at: 10200, agent: 'explorer', status: 'progress', message: 'Discovered Upload Students  /schools/:id/students/upload · POST …/students/import', tokens: 13_300 },
  { at: 11600, agent: 'explorer', status: 'progress', message: 'Discovered Students  /schools/:id/students', tokens: 14_720 },
  { at: 12400, agent: 'explorer', status: 'progress', message: "Skipped 'Send email to parents' (blocked action)" },
  { at: 12800, agent: 'explorer', status: 'progress', message: 'Signed in as Teacher (non-admin) · /schools/new answers 403' },
  { at: 13400, agent: 'explorer', status: 'done', message: '6 screens · 7 API calls · journey Login → Schools → Add School → Upload Students · REQ-05 not found', tokens: 15_900 },

  { at: 13600, agent: 'planner', status: 'started', message: 'Combining the requirements with the School onboarding journey' },
  { at: 15400, agent: 'planner', status: 'progress', message: 'Drafted S1–S3 (onboarding, empty form, missing CSV columns)', tokens: 20_400 },
  { at: 16800, agent: 'planner', status: 'progress', message: '7 scenarios · 1 positive · 4 negative · 2 edge', tokens: 23_150 },
  { at: 16900, agent: 'planner', status: 'waiting', checkpoint: 'scenarios', only: paused('scenarios'), message: 'Waiting for your approval: review 7 scenarios. Only approved ones get tests.' },
  { at: 16900, agent: 'planner', status: 'done', message: 'Scenarios ready for script generation' },

  { at: 17000, agent: 'generator', status: 'started', message: 'Generating Playwright page objects (TypeScript)' },
  { at: 18600, agent: 'generator', status: 'progress', message: 'Wrote 4 page objects · role, label and test-id locators only', tokens: 30_800 },
  { at: 20200, agent: 'generator', status: 'progress', message: 'Wrote 2 UI specs, 2 API specs (checked against brightpath-api.openapi.yaml) and 4 data files', tokens: 36_400 },
  { at: 20900, agent: 'generator', status: 'waiting', checkpoint: 'scripts', only: paused('scripts'), message: 'Waiting for your approval: 12 files ready to run' },
  { at: 21000, agent: 'generator', status: 'done', message: '12 files · runs without AI: npx playwright test', tokens: 37_050 },

  { at: 21200, agent: 'executor', status: 'started', message: 'Running UI and API tests in parallel in Chromium · 1 retry per failure' },
  { at: 22800, agent: 'executor', status: 'progress', message: 'S1  ✗ UI  ✗ API  POST /api/schools → 500' },
  { at: 24400, agent: 'executor', status: 'progress', message: "S2  ✗ UI  ✓ API  getByRole('button', { name: 'Submit' }) not found" },
  { at: 25800, agent: 'executor', status: 'progress', message: 'S3  ✓ UI  ✓ API' },
  { at: 27400, agent: 'executor', status: 'progress', message: 'S4  ✓ UI (passed on retry)  ✓ API' },
  { at: 28800, agent: 'executor', status: 'progress', message: 'S5  ✓ UI  ✓ API' },
  { at: 29800, agent: 'executor', status: 'progress', message: 'S6  ✓ UI  ✓ API' },
  { at: 30600, agent: 'executor', status: 'progress', message: 'S7  ✓ UI  ✓ API' },
  { at: 30800, agent: 'executor', status: 'done', message: 'Evidence saved: screenshots, HAR network log, console' },

  { at: 31000, agent: 'analyst', status: 'started', message: 'Correlating UI steps, network and Application Insights logs' },
  { at: 33000, agent: 'analyst', status: 'progress', message: 'S1: matched c0rr-7f3a9e21 across UI → network → server log', tokens: 42_600 },
  { at: 34400, agent: 'analyst', status: 'progress', message: "S2: the app works; the 'Submit' button was renamed", tokens: 45_100 },
  { at: 35200, agent: 'analyst', status: 'done', message: 'Verdicts: 1 backend defect (92%), 1 script issue (88%)', tokens: 45_900 },

  { at: 35400, agent: 'reporter', status: 'started', message: 'Drafting a Jira ticket for S1 (no open ticket matches)' },
  { at: 36600, agent: 'reporter', status: 'waiting', checkpoint: 'tickets', only: paused('tickets'), message: 'Waiting for your approval: 1 draft ticket before it goes to Jira' },
  { at: 37200, agent: 'reporter', status: 'done', only: unpaused('tickets'), message: 'Sample ticket SCH-142 written with evidence attached · auto-creation on · Demo mode sends nothing to Jira', tokens: 47_300 },
  { at: 37200, agent: 'reporter', status: 'done', only: paused('tickets'), message: 'Draft decided · Demo mode never sends tickets to Jira', tokens: 47_300 },

  { at: 37400, agent: 'healer', status: 'started', message: 'Repairing the S2 locator' },
  { at: 38600, agent: 'healer', status: 'progress', message: "Updated AddSchoolPage.ts to getByTestId('save-school') · re-ran S2 ✓", tokens: 48_210 },
  { at: 39400, agent: 'healer', status: 'progress', message: 'S1: source code available · proposed a fix in school.service.ts linked to SCH-142', tokens: 51_040 },
  { at: 39600, agent: 'healer', status: 'waiting', checkpoint: 'fixes', only: paused('fixes'), message: 'Waiting for your approval to open 2 pull requests' },
  { at: 40400, agent: 'healer', status: 'done', message: '2 pull requests ready for review (sample) · never merged without a person' },
]

/** Regression rerun: the saved suite only. No exploration, planning or generation, so very few tokens. */
export const regressionScript: ScriptedEvent[] = [
  { at: 0, agent: 'executor', status: 'started', message: 'Re-running the saved suite: 14 tests (7 UI + 7 API) · no model calls' },
  { at: 1200, agent: 'executor', status: 'progress', message: 'S1  ✗ UI  ✗ API  POST /api/schools → 500' },
  { at: 2400, agent: 'executor', status: 'progress', message: 'S2  ✓ UI (healed locator)  ✓ API' },
  { at: 3400, agent: 'executor', status: 'progress', message: 'S3  ✓ UI  ✓ API' },
  { at: 4400, agent: 'executor', status: 'progress', message: 'S4  ✓ UI  ✓ API' },
  { at: 5400, agent: 'executor', status: 'progress', message: 'S5  ✓ UI  ✓ API' },
  { at: 6400, agent: 'executor', status: 'progress', message: 'S6  ✓ UI  ✓ API' },
  { at: 8200, agent: 'executor', status: 'progress', message: 'S7  ✗ UI  ✗ API  POST /api/auth/login → 503 after 2 retries' },
  { at: 8400, agent: 'executor', status: 'done', message: '10 passed · 4 failed · 0 flaky' },

  { at: 8600, agent: 'analyst', status: 'started', message: 'Correlating failures with server logs' },
  { at: 10000, agent: 'analyst', status: 'progress', message: 'S1: same 500 and stack trace as last time', tokens: 1_480 },
  { at: 11200, agent: 'analyst', status: 'progress', message: 'S7: auth service 503 during a restart · not sure, marked for review', tokens: 2_350 },
  { at: 11600, agent: 'analyst', status: 'done', message: 'Verdicts: 1 backend defect (93%), 1 environment issue (55%, needs review)', tokens: 2_610 },

  { at: 11800, agent: 'reporter', status: 'started', message: 'Checking Jira for open tickets that match' },
  { at: 13200, agent: 'reporter', status: 'done', message: 'S1 matches open ticket SCH-142: comment added instead of a duplicate (sample)', tokens: 2_940 },

  { at: 13400, agent: 'healer', status: 'done', message: 'No script issues in this run' },
]
