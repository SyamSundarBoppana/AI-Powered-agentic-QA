# Target app: School Onboarding

A small server-rendered Express + TypeScript app that the agentic QA system explores and tests. In-memory store (reset on restart), port 4000, no external services.

```
npm run app        # no bugs
npm run app:demo   # BUG_500 + BUG_SELECTOR
npm run app:bugs   # every bug on
npm run fixtures   # regenerate target-app/fixtures/*.csv (large-file.csv is > 1 MB and git-ignored)
```

Users: `admin / admin123` (admin), `teacher / teacher123` (teacher). Seed data: school "Greenwood High" (Chennai, CBSE, 3 students).
API spec: `GET /openapi.json`. Logs: `target-app/server.log` (JSON lines: ts, level, correlationId, method, path, status, durationMs, message, stack). Every response carries `x-correlation-id`; passwords are never logged and student names are masked.

## Planted bugs

All are off by default. Turn them on with env vars (`BUG_500=1 npm run app`) or at runtime: `POST /__bugs {"BUG_500":true}` (`GET /__bugs` shows the state). The endpoint is not linked from any page.

| Flag | What it does | Visible symptom | Expected verdict from the agents |
|---|---|---|---|
| `BUG_500` | `saveSchool()` throws `TypeError: Cannot read properties of undefined (reading 'code')` | `POST /api/schools` returns 500; stack trace in the log. Every test that creates a school fails | `backend_defect`, ticket created (stack and log lines quoted) |
| `BUG_DUP_IDS` | Duplicate `student_id` rows are imported | Upload of `duplicate-ids.csv` says 6 imported, 0 rejected | `backend_defect` (API response differs from the rule), ticket |
| `BUG_AUTH` | Teachers pass the admin check on `/schools/new` and `POST /api/schools` | Teacher gets 200 on the page and 201 from the API instead of 403 | `backend_defect` (access control not enforced), one ticket for both the API and UI tests |
| `BUG_UI_COUNT` | School detail page renders `count - 1` | "Total students: 9" while the API says 10 | `frontend_defect` (page disagrees with a correct API), ticket |
| `BUG_SELECTOR` | Add School submit button becomes "Save" with `data-testid="btn-save-school"` | Behaviour is unchanged; locators for the old button time out | `script_issue`, no ticket (the healer can repair the locator) |
| `BUG_FLAKY_503` | `GET /api/schools` returns 503 on every 3rd request | Intermittent failures | Reported as `flaky` when the retry passes; `environment_issue` if it fails twice in a row |

Several bugs mask each other: with `BUG_500` on, nothing that needs a new school can reach the later steps. Switch them on one at a time to see each verdict (the table was verified that way).
