# AI-powered agentic QA

Give it an app URL, a test login and a requirements doc. A chain of agents explores the app, maps its journeys,
plans scenarios, writes reusable Playwright UI + API tests, runs them with evidence, classifies every failure
with a root cause, and raises a Jira ticket (or a local draft) for real defects.

Stack: Node 20+ · TypeScript (tsx) · Playwright · Express · Anthropic SDK · zod.

## Architecture

```
projects/<name>/{config.json,requirements.md}
        │
 setup ─► requirements ─► explorer ─► planner ─► generator ─► executor ─► analyst ─► reporter   (healer, optional)
  │           │              │           │           │            │           │          │
setup.json requirements.json app-map.json scenarios.json  tests/ui, tests/api  results.json analysis.json tickets.json
                                                                   (+ evidence/)     (+server.log)
                         all under runs/<runId>/ ; every LLM call goes through agents/llm.ts
```

| Agent | What it does |
|---|---|
| `setup` | Loads config + `.env`, checks the URL is reachable and the admin login works. Fails fast; never prints credentials. |
| `requirements` | LLM turns `requirements.md` into `features[] {id,title,expectedBehaviours[]}`. |
| `explorer` | Playwright BFS crawl after login, restricted to `allowedPaths`, never clicking text in `blockedActions`. Fills forms with LLM-generated data (first an empty submit to capture validation responses). Records screens, API calls (`page.on('response')`), transitions → journeys, and flags features it never reached as `not found`. Limit: 25 pages / 5 min. |
| `planner` | LLM combines features + app map into scenarios (`positive/negative/edge`, `ui/api`), writes a requirement coverage list. `--auto` approves everything; otherwise approve via the dashboard API. |
| `generator` | LLM writes page objects (`tests/ui/pages`), specs (`tests/ui`), data (`tests/ui/data`) and API tests (`tests/api`). Runs `tsc` on the output and asks the LLM to fix errors (2 rounds). Tests are titled `S<n> …`. |
| `executor` | `npx playwright test --reporter=json` → `results.json` (status, error, timing, evidence paths; flaky = passed on retry). Masks passwords/tokens/student names in text evidence and the log snapshot. |
| `analyst` | Pairs UI + API results per scenario, pulls `server.log` lines by correlation id (±5 s window fallback), applies rules, then asks the LLM for the explanation + confidence. `< 0.6` → `needs_review`. |
| `reporter` | Tickets for `backend_defect` / `frontend_defect` only, **one per root cause** (e.g. one ticket for `POST /api/schools 500`, not one per failing test). Jira if configured (dedupes by JQL → comment), else drafts in `tickets.json`. |
| `healer` (`--heal`) | For UI `script_issue`: LLM proposes a new locator from the live DOM, patches the page object, re-runs the test (reverts if it still fails), commits to `heal/<runId>` if the folder is a git repo. |

Classification rules (first match wins): ECONNREFUSED/DNS/502/503/504 → `environment_issue` ·
duplicate-data / expired login in setup → `test_data_issue` · API failed, any 5xx, stack trace in log, or paired API test failed → `backend_defect` ·
API fine + UI failed + console errors → `frontend_defect` · locator not found / timeout on a locator → `script_issue`.
(Environment is checked before backend because 502/503 are also 5xx; the spec lists both.)

### Shared Playwright fixture (`tests/fixtures.ts`)
Every test gets: a HAR per test, a `network.json` (method, url, status, `x-correlation-id`) covering both browser and API-setup calls,
`console.json`, `apiLogin(role)`, `fixturePath(file)`. Generated tests pass with plain `npx playwright test` — no agent needed.

## Setup

```bash
npm install
npx playwright install chromium
cp .env.example .env        # already created for you; edit as needed
```

### Environment variables
| Var | Purpose |
|---|---|
| `ANTHROPIC_API_KEY`, `LLM_MODEL` | Real LLM (default model `claude-sonnet-5-5`). |
| `LLM_MODE=offline` | Force the deterministic heuristics. **Also used automatically when no API key is set.** |
| `TARGET_URL`, `TARGET_USER`, `TARGET_PASSWORD`, `TEACHER_USER`, `TEACHER_PASSWORD` | Target app + test users (names of the env vars come from `config.json`). |
| `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_PROJECT_KEY` | Enable Jira. Missing any → local drafts. |
| `AUTO_CREATE_JIRA=false` | Drafts only, even if Jira is configured. |
| `DASHBOARD_PORT` | API port (default 5000; use 5050 on macOS, where AirPlay holds 5000). |
| `PORTAL_ADMIN_EMAIL`, `PORTAL_ADMIN_PASSWORD` | Sign-in for the dashboard. |
| `JWT_SECRET`, `ENCRYPTION_KEY` | Sign the session cookie; encrypt saved project logins. Changing `ENCRYPTION_KEY` makes saved logins unreadable. |
| `DATABASE_URL`, `DB_PORT` | Postgres connection string / docker host port. |

**Offline mode.** `agents/llm.ts` is the only file that talks to a model. Without an API key each agent's
deterministic fallback stands in for the LLM (requirements parser, template planner/generator, keyword coverage, rule-only
analyst text). That keeps the pipeline runnable and CI-able, but scenarios and tests are template-quality and tied to
the demo app's shapes; with a key the LLM plans and writes the tests from the app map.
Token usage per call is logged to `runs/<id>/llm-usage.json`.

## Run everything (dashboard)

```bash
npm run check:llm           # is the API key set and working?
npm run dev                 # Postgres, school app :4000, API :DASHBOARD_PORT, dashboard http://localhost:5173
```
Sign in with `PORTAL_ADMIN_EMAIL` / `PORTAL_ADMIN_PASSWORD`, then **Add a project** (URL, test logins, requirements file) and start a run.
`http://localhost:5173/?demo=1` shows sample data without a backend. `npm run typecheck` covers both packages;
`npm --prefix frontend run test:e2e` tests the dashboard itself.

## Run the demo from the command line

```bash
# terminal 1
npm run app                 # demo school app on :4000
# terminal 2
npm run qa                  # full run (--auto): app-map, 19 scenarios, tests, results, analysis, tickets
npm test                    # the generated tests, no agent involved

# now with seeded defects
# terminal 1: Ctrl-C, then
npm run app:bugs            # every planted bug on; npm run app:demo = BUG_500 + BUG_SELECTOR only (see target-app/README.md)
# terminal 2
npm run qa:rerun            # --from=executor: reuse app map/scenarios/tests, re-execute, analyse, report
```
Expected after `qa:rerun`: `POST /api/schools` failures → `backend_defect` with the stack trace quoted and one ticket/draft;
the Submit-button failures → `script_issue`, no ticket.
`npm run qa -- --heal` also runs the healer. Other flags: `--project=<name>`, `--from=<agent>`, `--auto`, `--run-id=<id>`.

Outputs: `runs/<runId>/{app-map,requirements,scenarios,results,analysis,tickets}.json`, `llm-usage.json`, `server.log` (masked snapshot),
`evidence/` (screenshot, network and console log for every test; trace and video for failures only; git-ignored). `runs/latest` points at the newest run.
`runs/sample/` holds a hand-written example of every file for the frontend.

> Masking covers text evidence (HAR, network/console JSON, log). Traces, videos and screenshots are binary and are not
> redacted — they are git-ignored; treat them as sensitive. Traces hold the test logins and are attached to Jira tickets you send.

## Database (PostgreSQL + Drizzle)

Postgres 16 runs in Docker (`docker-compose.yml`, service `db`, host port `DB_PORT`, default **5433**). Schema: `backend/db/schema.ts`
(drizzle `pg-core`, uuid pks, `timestamptz`, `jsonb`, `pgEnum`s, FKs with `ON DELETE CASCADE` from `runs`, indexes on run/scenario/project ids);
zod mirrors of every table live in `shared/types.ts`.

```bash
npm run db:up         # docker compose up -d --wait db
npm run db:generate   # drizzle-kit generate (after editing schema.ts)
npm run db:migrate    # apply migrations
npm run db:seed       # load runs/sample/ as a "sample" run
npm run db:reset      # drop schema -> migrate -> seed
npm run db:export -- <runId> [dir]   # write a run back to JSON files for debugging
```
The API and the orchestrator both wait for the DB (10 tries, 1 s apart), run migrations, and print an actionable error if Docker/Postgres is down.
Use `--no-db` on the orchestrator to run file-only.

How data flows: agents still hand each other `runs/<id>/*.json`; after **each agent** the orchestrator writes that agent's output to Postgres through
`backend/db/repo.ts` in **one transaction** (`persistAgent`). Large evidence (trace/video/screenshot/HAR) stays on disk, only relative paths are stored.
Run ids are uuids (also the folder name under `runs/`). `--from=<agent>` takes the previous run's outputs **from the DB** (so scenario approvals count) and links `prev_run_id`.

Columns beyond the brief (kept so the API can return the exact same JSON as before): `requirements.code/run_id`, `screens|api_calls|scenarios.meta`,
`screens|api_calls|journeys.ord`, `results.retries`, `analyses.detail`, `tickets.run_id`.

Events: `emitEvent()` inserts into `agent_events`, emits on an in-process bus and `NOTIFY`s Postgres; the API `LISTEN`s, so events written by the separate
orchestrator process stream live over `GET /api/runs/:id/events` (SSE; history first, then live).

Human checkpoint: without `--auto` the run stops after the planner with status `awaiting_approval` (checkpoint `scenarios` = pending). Approve scenarios in the dashboard
and the same run continues from the generator (CLI projects: `POST /api/runs {"from":"generator"}`). (The `scripts`/`tickets`/`fixes` checkpoint names exist in the schema but nothing gates on them yet.)

## API (`npm run api`, alias `npm run dashboard`)
`GET /api/runs` · `GET /api/runs/:id/{app-map,requirements,scenarios,results,analysis,tickets}` (`:id` may be `latest`) ·
`GET /api/runs/:id/events` (SSE) · `GET /api/runs/:id/compare/:prevId` → `{newFailures, fixed, stillFailing, flaky}` ·
`POST /api/runs` `{project?, from?, auto?, heal?}` → 202 `{runId}` · `POST /api/scenarios/:id/approve` `{runId?, approved?, comment?}` ·
`/api/auth/*`, `/api/projects`, checkpoints, tickets and `/api/health`: see `frontend/docs/frontend-backend-contract.md`. Everything but health and login needs the session cookie ·
evidence at `/runs/:id/evidence/<path>` (paths in `results` are relative to the run folder). `npm run db:seed` creates a sample run (see `GET /api/runs`).

⚠ macOS: AirPlay Receiver occupies port 5000 (you'll get a 403 from `localhost:5000`). Use `DASHBOARD_PORT=5050 npm run api`
or disable AirPlay Receiver in System Settings. If 5433 is taken (another Postgres container), set `DB_PORT` and the port in `DATABASE_URL`.

## Onboard a new app (no code changes)
1. Create `projects/<name>/requirements.md` (`## R1 Title` + bullets works offline; any prose works with an LLM).
2. Create `projects/<name>/config.json` (copy `projects/school/config.json`): base URL env var, login path/API, credential env var names,
   `allowedPaths`, `blockedActions`, limits, optional upload fixture and server-log path.
3. Put the credentials in `.env` and run `npm run qa -- --project=<name>`.

Limits to know: the explorer expects a form login with a password field; the offline generator's templates assume the demo
app's screens (Login / Schools / Add School / Upload Students) — a different app needs `ANTHROPIC_API_KEY` for the planner/generator.
