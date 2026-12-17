# Agentic QA: frontend ↔ backend contract

**Status: everything in the first two tables is wired and runs against `backend/server.ts`. The rows under "Not in the API yet" are still the frontend's suggestion and are not called.**

The frontend calls the backend only through the typed services in [`src/services/`](../src/services/): [`runs.service.ts`](../src/services/runs.service.ts) for runs and [`projects.service.ts`](../src/services/projects.service.ts) for projects. Each service maps responses onto the view models in [`src/types/index.ts`](../src/types/index.ts). If the backend's field names differ, change the mapping in the service, not the components.

Base URL: `VITE_API_URL`. Unset (the default) means same origin: the Vite dev server on port 5173 forwards `/api` and run evidence to `DASHBOARD_PORT` from the root `.env`. Requests send cookies (`withCredentials`); the backend allows `http://localhost:5173` with credentials.

## Endpoints in the spec (wired)

| Endpoint | Used by | Frontend expects (mapped in the service) |
| --- | --- | --- |
| `GET /api/runs` | Header, project overview, Mission Control counters, Runs History, compare | `[{ id, startedAt (ISO), status, summary }]`. Status: `queued`, `running`, `completed`, `failed` or `cancelled`. **Optional** `summary` numbers: `screens`, `scenarios`, `passed`, `failed`, `flaky`, `defects`, `tickets`, `tokens`, `durationMs`. **Optional extras:** `projectId` (or `project` as an id), `projectName`, `from` (regression source run), `auto`. Missing numbers show as "—". |
| `POST /api/runs` | "Start investigation", "Rerun regression", CI | Body `{ project, auto, from?, prevRunId? }`. `project` = project id (or a CLI project name), `auto` = true for Autopilot (skip the scenarios checkpoint), `from` = the **agent** to start at. A regression sends `from: "executor"` and `prevRunId` = the run whose suite is re-run. Response 202 `{ runId }`. |
| `GET /api/runs/:id/app-map` | App Map, coverage "not found" rows | `{ screens[], apiCalls[], journeys[], notFound[] }`. Screen `{ id, title, path, forms, fields, linksTo: screenId[] }`, **optional** `fieldNames: string[]` and `skipped: string[]` (actions not taken because they were blocked or out of scope). API call `{ id, method, path, screenId, status? }`. Journey `{ id, name, screenIds[] }`. Not found `{ requirementId, title, reason? }` or a plain string. |
| `GET /api/runs/:id/scenarios` | Scenarios, Case File title, command palette | `[{ id, title, type: positive\|negative\|edge, steps: string[], expected, requirementId, approved: boolean\|null }]`. **Optional:** `requirementTitle`, `journeyId`, `comment`. |
| `POST /api/scenarios/:id/approve` | Approve, Reject (with comment), Approve all | Body `{ approved: boolean, comment? }`. Success is shown only after a 2xx. "Approve all" sends one request per unreviewed scenario and never overrides a rejection. |
| `GET /api/runs/:id/results` | Run Results, Case File | `[{ scenarioId, layer: ui\|api, status: passed\|failed\|skipped, error?, durationMs, evidence }]`. **Assumed `evidence`:** `{ screenshot?, video?, trace?, har?, failedStep?, correlationId?, retries?, network?: [{ method, url, status, durationMs, correlationId?, requestBody?, responseBody? }], console?: [{ level, text, ts? }] }`. **Optional for API tests:** `checks: [{ label, passed }]` (status, schema, fields), `specSource` ("openapi.yaml" or "recorded traffic"), `note`. `retries > 0` on a pass shows "Flaky". |
| `GET /api/runs/:id/analysis` | Case File verdict, filters, palette | `[{ scenarioId, category, confidence, explanation, logLines }]`. `category` is normalised from `backend_defect` / `BACKEND_DEFECT` / `backend` and so on. `confidence` 0–1 or 0–100. Below 60% the case shows "Needs review". |
| `GET /api/runs/:id/tickets` | Case File ticket preview, Tickets counter | `[{ scenarioId, jiraKey?, url?, draft? }]`. **Assumed `draft`:** `{ title, steps[], expected, actual, rootCause, severity, attachments[] }`. **Optional** `comment: { ts, body }` when a repeat failure was added as a comment to an open ticket instead of a duplicate (US-08 AC2). The Jira key and link appear only when the backend returns `jiraKey`. |
| `GET /api/runs/:id/events` (SSE) | Live agent pipeline, activity feed, live refresh | `data:` JSON `{ agent, status: started\|progress\|done\|error, message, ts }`. **Proposed extra status** `waiting` with `checkpoint: scenarios\|scripts\|tickets\|fixes` when an agent pauses for approval. |
| `GET /runs/:id/evidence/...` | Screenshot, video, trace, network and console files | Static files, signed-in users only. |

## Added for the portal (wired)

All `/api` and `/runs` routes except `/api/health` and `/api/auth/*` need the `qa_session` cookie; without it they return 401.

| Endpoint | Used by | Shape |
| --- | --- | --- |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`, `GET /api/auth/me` | Login page, sign out | Login body `{ email, password }`, returns `{ user: { email, role } }` and sets an HttpOnly cookie. `session` returns `{ user: null }` when signed out; `me` returns 401. |
| `GET /api/health` | Checks | `{ status: ok\|degraded, db: { ok }, llm: { ok, mode, model, reason } }` |
| `GET /api/projects`, `GET /api/projects/:id` | Projects list, overview | Secrets are never returned: only `hasPassword`, `hasToken`, `hasKey`. |
| `POST /api/projects/check`, `POST /api/projects/:id/validate` | "Check connection" | `{ ok, checks: [{ id, label, ok, message }] }`. Nothing is saved. |
| `POST /api/projects` | "Create project" | `multipart/form-data`: `project` = JSON (name, appUrl, environment, users, scope, jira, repo, logs, checkpoints), files under `requirements` (.pdf, .docx, .md, .txt), optional `openapi`. Secrets are stored encrypted. Duplicate name: 409. |
| `GET /api/runs/:id/checkpoints`, `POST /api/runs/:id/checkpoints/:checkpointId` | Approvals panel | Decide body `{ approved, comment? }`. Approving continues the same run from the Generator. Only `scenarios` pauses a run today. 409 if the run is not waiting or no scenario is approved. |
| `POST /api/tickets/:id/send` | "Create in Jira" | Creates the issue, or comments on the open one. 409 when `JIRA_*` is not set in `.env`. |
| `GET /api/tickets/:id/markdown` | "Download Markdown" | The draft as a file. |

## Not in the API yet (proposed)

The UI for these exists. In live mode each button is disabled with a reason, or the screen shows "Not in the API yet", until the backend confirms the endpoint. Operation ids are the `pendingContract(...)` names in the services.

| Operation id | Proposed endpoint | Where | Shape the frontend would send or expect |
| --- | --- | --- | --- |
| `projects.update` | `PUT /api/projects/:id` | Project settings | As create, plus `keepRequirementIds[]` and `keepOpenApi`. An omitted password, token or key means "keep the saved one". |
| `scripts.files` | `GET /api/runs/:id/test-files` | Test Code | `[{ path, kind: page\|spec\|data\|api, content }]` |
| `scripts.commit` | `POST /api/runs/:id/test-files/commit` | "Save to repository" (US-04 AC4) | Response `{ branch }`. Commits to a new branch from the project's base branch; never merges. |
| `healer.proposals` | `GET /api/runs/:id/heal` | Self-heal and "Proposed code fix" dialogs (US-11) | `[{ scenarioId, kind: script\|app, file, before, after, branch, reason, rerun?: passed\|failed, ticketKey?, pr?: { number?, url?, status: waiting_approval\|awaiting_review\|rejected } }]` |
| `scenarios.update` | `PUT /api/scenarios/:id` | Inline scenario edit | `{ title, steps[], expected }` |

To wire one up: replace its `pendingContract(...)` call with the real request, map the response in the service, move the row to the first table, and remove the disabled reason in the UI.

## Open questions for the backend

| Topic | Question |
| --- | --- |
| Auth | The portal uses a session cookie. Should CI get its own token for `POST /api/runs`? |
| Errors | Standard error body? The frontend shows `message` when present. |
| SSE | Should other checkpoints (`scripts`, `tickets`, `fixes`) also pause a run? |
| Redaction | Does the backend redact secrets and personal data in evidence and HAR files? The frontend also masks passwords, tokens, emails, phone and card numbers, and student names at display time. |
| Credentials | Passwords, tokens and keys are sent once when a project is created or changed. They must never be returned or logged. The frontend never stores them. |
