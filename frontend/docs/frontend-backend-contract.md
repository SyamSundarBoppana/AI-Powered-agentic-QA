# Agentic QA: frontend ↔ backend contract

**Status: the first table comes from the hackathon API spec. Everything under "Proposed" is the frontend's suggestion and needs the backend developer to confirm or change it. Nothing proposed is called yet.**

The frontend calls the backend only through the typed services in [`src/services/`](../src/services/): [`runs.service.ts`](../src/services/runs.service.ts) for runs and [`projects.service.ts`](../src/services/projects.service.ts) for projects. Each service maps responses onto the view models in [`src/types/index.ts`](../src/types/index.ts). If the backend's field names differ, change the mapping in the service, not the components.

Base URL: `VITE_API_URL` (default `http://localhost:5000`). Requests send cookies (`withCredentials`), so the backend must allow the frontend's origin with credentials via CORS.

## Endpoints in the spec (wired)

| Endpoint | Used by | Frontend expects (mapped in the service) |
| --- | --- | --- |
| `GET /api/runs` | Header, project overview, Mission Control counters, Runs History, compare | `[{ id, startedAt (ISO), status, summary }]`. Status: `queued`, `running`, `completed`, `failed` or `cancelled`. **Optional** `summary` numbers: `screens`, `scenarios`, `passed`, `failed`, `flaky`, `defects`, `tickets`, `tokens`, `durationMs`. **Optional extras:** `projectId` (or `project` as an id), `projectName`, `from` (regression source run), `auto`. Missing numbers show as "—". |
| `POST /api/runs` | "Start investigation", "Rerun regression", CI | Spec body `{ project, auto, from? }`. **Assumption to confirm:** JSON, `project` = the project id, `auto` = boolean (true = Autopilot, skip checkpoints), `from` = the run whose saved suite is re-run for a regression. App URL, logins and requirements are no longer sent per run; they belong to the project. Response: the created run (needs `id`). |
| `GET /api/runs/:id/app-map` | App Map, coverage "not found" rows | `{ screens[], apiCalls[], journeys[], notFound[] }`. Screen `{ id, title, path, forms, fields, linksTo: screenId[] }`, **optional** `fieldNames: string[]` and `skipped: string[]` (actions not taken because they were blocked or out of scope). API call `{ id, method, path, screenId, status? }`. Journey `{ id, name, screenIds[] }`. Not found `{ requirementId, title, reason? }` or a plain string. |
| `GET /api/runs/:id/scenarios` | Scenarios, Case File title, command palette | `[{ id, title, type: positive\|negative\|edge, steps: string[], expected, requirementId, approved: boolean\|null }]`. **Optional:** `requirementTitle`, `journeyId`, `comment`. |
| `POST /api/scenarios/:id/approve` | Approve, Reject (with comment), Approve all | Body `{ approved: boolean, comment? }`. Success is shown only after a 2xx. "Approve all" sends one request per unreviewed scenario and never overrides a rejection. |
| `GET /api/runs/:id/results` | Run Results, Case File | `[{ scenarioId, layer: ui\|api, status: passed\|failed\|skipped, error?, durationMs, evidence }]`. **Assumed `evidence`:** `{ screenshot?, video?, trace?, har?, failedStep?, correlationId?, retries?, network?: [{ method, url, status, durationMs, correlationId?, requestBody?, responseBody? }], console?: [{ level, text, ts? }] }`. **Optional for API tests:** `checks: [{ label, passed }]` (status, schema, fields), `specSource` ("openapi.yaml" or "recorded traffic"), `note`. `retries > 0` on a pass shows "Flaky". |
| `GET /api/runs/:id/analysis` | Case File verdict, filters, palette | `[{ scenarioId, category, confidence, explanation, logLines }]`. `category` is normalised from `backend_defect` / `BACKEND_DEFECT` / `backend` and so on. `confidence` 0–1 or 0–100. Below 60% the case shows "Needs review". |
| `GET /api/runs/:id/tickets` | Case File ticket preview, Tickets counter | `[{ scenarioId, jiraKey?, url?, draft? }]`. **Assumed `draft`:** `{ title, steps[], expected, actual, rootCause, severity, attachments[] }`. **Optional** `comment: { ts, body }` when a repeat failure was added as a comment to an open ticket instead of a duplicate (US-08 AC2). The Jira key and link appear only when the backend returns `jiraKey`. |
| `GET /api/runs/:id/events` (SSE) | Live agent pipeline, activity feed, live refresh | `data:` JSON `{ agent, status: started\|progress\|done\|error, message, ts }`. **Proposed extra status** `waiting` with `checkpoint: scenarios\|scripts\|tickets\|fixes` when an agent pauses for approval. |
| `GET /evidence/...` | Screenshot, video, trace, HAR download | Static files. Relative paths resolve against `VITE_API_URL`. |

## Proposed (not in the spec, needs backend confirmation)

The UI for these exists. In live mode each button is disabled with a reason, or the screen shows "Not in the API yet", until the backend confirms the endpoint. Operation ids are the `pendingContract(...)` names in the services.

| Operation id | Proposed endpoint | Where | Shape the frontend would send or expect |
| --- | --- | --- | --- |
| `projects.list` | `GET /api/projects` | Projects list, header switcher | `[Project]` (see `Project` in `src/types`). Secrets never returned: only `hasPassword`, `hasToken`, `hasKey` booleans. |
| `projects.get` | `GET /api/projects/:id` | Project overview, settings | `Project` |
| `projects.check` | `POST /api/projects/check` | "Check connection", and before every save (US-01 AC2) | Same body as create. Response `{ ok, checks: [{ id, label, ok, message }] }`: one check for the URL, one per test login. Nothing is saved. |
| `projects.create` | `POST /api/projects` | "Create project" | `multipart/form-data`: `project` = JSON `{ name, appUrl, environment, users: [{ role, username, password? }], requirementLinks[], openApiUrl?, allowedPaths[], blockedActions[], timeLimitMin, retries, jira: { site?, projectKey?, token? }, repo: { url?, branch?, sourceUrl?, token? }, logs: { connector, endpoint?, key? }, checkpoints: { scenarios, scripts, tickets, fixes } }`, files under `requirements`, optional `openapi` file. Returns the `Project`. |
| `projects.update` | `PUT /api/projects/:id` | Project settings | As create, plus `keepRequirementIds[]` and `keepOpenApi`. An omitted password, token or key means "keep the saved one". |
| `checkpoints.list` | `GET /api/runs/:id/checkpoints` | Approvals panel, Scenarios, Test Code, ticket and fix dialogs | `[{ id, kind, status: waiting\|approved\|rejected, title, detail?, scenarioId?, comment? }]` (US-12) |
| `checkpoints.decide` | `POST /api/runs/:id/checkpoints/:checkpointId` | Approve / Reject with comment | `{ approved, comment? }`. A rejection's comment is used by the agent on its next attempt (US-12 AC2). |
| `scripts.files` | `GET /api/runs/:id/test-files` | Test Code | `[{ path, kind: page\|spec\|data\|api, content }]` |
| `scripts.commit` | `POST /api/runs/:id/test-files/commit` | "Save to repository" (US-04 AC4) | Response `{ branch }`. Commits to a new branch from the project's base branch; never merges. |
| `healer.proposals` | `GET /api/runs/:id/heal` | Self-heal and "Proposed code fix" dialogs (US-11) | `[{ scenarioId, kind: script\|app, file, before, after, branch, reason, rerun?: passed\|failed, ticketKey?, pr?: { number?, url?, status: waiting_approval\|awaiting_review\|rejected } }]` |
| `tickets.create` | `POST /api/runs/:id/tickets/:scenarioId` | "Create in Jira" for a draft | Response: the ticket with `jiraKey` and `url`. |
| `scenarios.update` | `PUT /api/scenarios/:id` | Inline scenario edit | `{ title, steps[], expected }` |

To wire one up: replace its `pendingContract(...)` call with the real request, map the response in the service, move the row to the first table, and remove the disabled reason in the UI.

## Open questions for the backend

| Topic | Question |
| --- | --- |
| Projects | Are projects stored by the backend (proposed above), or should the frontend send the full setup with every `POST /api/runs`? |
| Auth | Session cookie or bearer token? CORS with credentials? How does CI authenticate for `POST /api/runs`? |
| Errors | Standard error body? The frontend shows `message` when present. |
| SSE | Does `/events` replay past events on connect? Event ids for reconnects? Can it send `waiting`? |
| Redaction | Does the backend redact secrets and personal data in evidence and HAR files? The frontend also masks passwords, tokens, emails, phone and card numbers, and student names at display time. |
| Credentials | Passwords, tokens and keys are sent once when a project is created or changed. They must never be returned or logged. The frontend never stores them. |
