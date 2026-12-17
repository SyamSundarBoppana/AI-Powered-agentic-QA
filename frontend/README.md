# Agentic QA: Flight Recorder (frontend)

Dashboard for **Agentic QA** (Flyerssoft Hackathon, Problem Statement 3). An AI agent reads an application's requirements, explores it like a real user, writes Playwright UI and API tests, runs them and explains every failure. Each failure becomes a **case file** with evidence and a **verdict**. A company keeps one **project** per application it tests.

> This folder is the **frontend only**. The backend (APIs, agents, Playwright execution, Jira, Git, storage, auth) lives in the rest of this repository; see the [root README](../README.md). Run every command below from `frontend/`.

**Stack:** React 18 · Vite · TypeScript · Tailwind CSS 4 · React Router · TanStack Query · React Flow (`@xyflow/react`) + dagre · Framer Motion · Monaco Editor (read-only, bundled locally) · lucide-react · Radix primitives (unstyled) · Playwright

## Run

Requires Node.js 20.19+.

```bash
npm install
npm run dev            # http://localhost:5173
```

Open **http://localhost:5173/?demo=1** to run with no backend.

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Type-check and production build (`dist/`) |
| `npm run preview` | Serve the production build |
| `npm run typecheck` / `npm run lint` | TypeScript / oxlint |
| `npm run test:e2e` | Playwright smoke tests (starts its own server on port 5180, no backend) |

First-time Playwright setup: `npx playwright install chromium`.

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5000` | Backend base URL. Set it to empty to run with no backend (live screens show "Backend not connected"). |

Copy `.env.example` to `.env.local` to change it. **macOS:** AirPlay Receiver also listens on port 5000. If the app reports a CORS or connection error with no backend running, that's the cause: turn it off or run the backend on another port.

## Architecture

```
Browser ──► React app (frontend/)
              │  pages/ ─ screens, lazy-loaded per route
              │  features/<area>/ ─ screen parts (projects, mission, map, scenarios, results, cases, runs)
              │  data/ ─ DataSource + TanStack Query hooks + pipeline state from agent events
              │     ├─ liveSource ─► services/*.service.ts ─► backend REST + SSE (VITE_API_URL)
              │     └─ demoSource ─► demo/ (sample data + scripted replay, no network)
              │  app/ ─ demo mode, presentation mode, run context (one SSE subscription per run)
              ▼
Backend (separate): agents Reader → Explorer → Planner → Generator → Executor → Analyst → Reporter → Healer
```

- **One boundary to the backend.** Every request goes through `src/services/runs.service.ts` or `src/services/projects.service.ts`, which map responses onto the view models in `src/types`. Components never call Axios or `EventSource`.
- **Live and demo are the same screens.** Each screen reads from `useDemoMode().source`: the live source wraps the services, the demo source replays sample data. Query keys start with `live` or `demo`, so the two never mix.
- **Live updates.** `RunProvider` holds the single event-stream subscription for the current run, folds events into the 8-agent pipeline (including `waiting` at a checkpoint and `skipped` in a regression run) and refreshes only what each agent produces.
- **Honest by design.** An operation the API spec doesn't define yet uses `pendingContract()`: no network call, and its button is disabled with the reason. Success toasts appear only when the backend confirms. See [docs/frontend-backend-contract.md](docs/frontend-backend-contract.md).

## Onboard a new application

Everything is configuration: no code changes are needed to test a new app.

1. **Projects › Add project.** The wizard has seven steps:
   1. **Application:** name, the staging or test URL, and a confirmation that it isn't production (a warning shows if the address doesn't look like test or staging).
   2. **Test logins:** one or more users with roles, for example an admin and a non-admin for "access denied" checks. **Check connection** signs in with each one.
   3. **Requirements:** PDF, Word or Markdown documents (up to 20 MB) and links, plus an optional OpenAPI spec for API tests.
   4. **Scope:** allowed URL paths, blocked actions the agent must never take, an exploration time limit (default 15 min) and retries per failed test (a pass on retry counts as flaky).
   5. **Integrations:** the Jira site, project key and token; the test repository (and optional application source repository, for proposed code fixes); and the log connector (Application Insights, ELK or log files).
   6. **Checkpoints:** where the agent pauses for approval: scenarios, scripts, Jira tickets (on = auto-creation off) and fixes.
   7. **Review:** saving runs the connection check first. If the URL or any login fails, nothing is saved and the reason is shown.
2. On the project overview, **Start investigation**. Leave **Autopilot** off to stop at the checkpoints, or turn it on to run end to end.
3. Approve scenarios when the Planner asks, review the code, read the case files, then **Rerun regression** (or call `POST /api/runs` from CI) to re-run the saved suite and compare.

Passwords, tokens and keys are write-only: sent once when you save, cleared from the page, never stored in the browser and never shown again (settings show only "Set").

## Demo mode

For a demo that can't fail on stage: toggle **Demo mode** in the header, or add `?demo=1` to any URL (`?demo=0` turns it off).

- Replays bundled sample data from `src/demo/`: a fictional school-admin app, "Brightpath Schools (sample)", with 6 screens, an onboarding journey and the 7 scenarios S1–S7 from the problem statement. S1 is a backend defect (`POST /api/schools` → 500, missing district timezone), S2 a script issue (the Submit button was renamed), the rest pass, and S4 is flaky. A second project, "Northwind Clinic Portal (sample)", shows run summaries only.
- **Presets:** by default the finished run `run-0142` is loaded, so every screen has data and a reload mid-demo is safe. `?sample=fresh` (or **Start from scratch** on Projects) starts with no Brightpath project, to show **Add project** first. Demo mode only "reaches" `https://staging.brightpath.example` with `qa.admin@brightpath.example` and `qa.teacher@brightpath.example` (any password); anything else fails the connection check, as a real check would.
- **Start investigation** plays a scripted event stream (about 40 s) through all 8 agents, pausing at the project's checkpoints. **Rerun regression** replays the saved suite (about 13 s): S2 is fixed, S1 still fails and gets a comment on SCH-142 instead of a duplicate, and a new S7 failure is flagged "Needs review" (environment, 55%). Add `&speed=4` to rehearse faster.
- Makes **no network calls**. The amber banner stays on screen, sample items are labelled, approvals and edits stay in the browser tab (the toast says nothing was saved), and nothing is ever sent to Jira or Git.

## Presentation mode

Press **P** (or click **Present**): the sidebar hides, type grows 15% and a stepper appears in demo order: **Project › Agents › Map › Scenarios › Code › Results › Case file › Ticket › Self-heal › Regression**. Click a step, or use ← / →. Press **P** again to exit. **Ctrl+K / ⌘K** opens the command palette to jump to any project, screen, scenario or case.

Suggested 7-minute flow (`?demo=1&sample=fresh`, then P): add the project, start the investigation, approve the scenarios at the checkpoint, watch the map fill in, show the generated code, the UI vs API results, the **BACKEND DEFECT** case file and its ticket, the self-heal of S2, then rerun the regression and compare.

## Screens

| Route | Screen |
| --- | --- |
| `/projects` | **Projects:** one card per application with pass rate, defects, runs and trend; Add project |
| `/projects/new` · `/projects/:id/settings` | **Project setup:** the seven-step wizard above |
| `/projects/:id` | **Project overview:** start an investigation (Autopilot or approval mode), rerun regression, CI command, pending checkpoints, latest run, setup summary, recent runs |
| `/runs/:id` | **Mission Control:** run type and mode, checkpoints waiting for you, headline counters, live 8-agent pipeline (SSE) and activity feed |
| `/runs/:id/map` | **App Map:** screens laid out left to right with API badges; click a screen for its fields, API calls and the actions the agent skipped; journeys; requirements not found; time limit |
| `/runs/:id/scenarios` | **Scenarios and coverage:** cards by journey, approve / reject with comment / edit, "Continue to script generation" at the checkpoint, requirements × types matrix counting approved scenarios |
| `/runs/:id/code` | **Test Code:** file tree and read-only Monaco, locator check (role, label, test id vs CSS/XPath), "Runs without AI", Save to repository |
| `/runs/:id/results` | **Run Results:** UI and API side by side, origin, API checks, verdict filters, flaky badge, compare (new, fixed, still failing, flaky) with the source or previous run |
| `/runs/:id/cases/:scenarioId` | **Case File:** verdict stamp, confidence, explanation, what happens next, evidence timeline by correlation id, evidence tabs with HAR download, Jira ticket (draft approval, comment on an existing ticket), fixes (script fix with re-run result, app fix linked to the ticket) |
| `/runs` · `/projects/:id/runs` | **Runs History:** type, pass rate, trend, flaky, defects, LLM tokens, duration |

`/map`, `/results` and the other section paths without a run id open the latest run. `?ticket=1` and `?heal=1` on a case file open its dialogs.

## Backend integration

See [docs/frontend-backend-contract.md](docs/frontend-backend-contract.md). It lists the endpoints from the spec that are wired, and the **proposed** endpoints (projects, checkpoints, test files, commit, heal proposals) that need the backend developer's confirmation before they are called.

## Security

- Passwords, tokens and keys live only in form state, are sent once when a project is saved and cleared afterwards. They are never logged, never stored in the browser and never displayed again. `localStorage` holds only the demo-mode flag. The frontend does not encrypt anything itself; storing secrets securely is the backend's job.
- Evidence is masked at display time (`src/utils/mask.ts`): passwords, tokens, JWTs, emails, phone and card numbers, and student names. The backend should redact as well.
- The agent only ever targets the project's test or staging URL; the setup asks you to confirm it isn't production.
