# CLAUDE.md: Agentic QA frontend ("QA Flight Recorder")

## Scope (read first)

This folder (`frontend/`) is the **frontend only**. The rest of the repository is the backend, owned by a separate developer: APIs, AI agents, Playwright exploration and execution, generation, failure classification, Jira, database and auth. Don't edit files outside `frontend/`.

Never add to this folder:
- backend servers, mock APIs, MSW handlers, or endpoints beyond those in `docs/frontend-backend-contract.md` (they come from the hackathon spec)
- business logic that belongs to the agents (AI classification, scenario or script generation)
- UI that reports an operation as successful when the backend has not confirmed it
- fabricated execution results or analysis presented as real (Demo mode data is always labelled)

## Commands

- `npm run dev`: dev server (`?demo=1` for Demo mode)
- `npm run build`: `tsc -b` + Vite build (must pass)
- `npm run typecheck` / `npm run lint`
- `npm run test:e2e`: Playwright smoke tests (must pass). They start their own dev server on port 5180 with `VITE_API_URL` empty.

## Architecture rules

- **Backend boundary:** all backend access goes through `src/services/*.service.ts` (`runs.service.ts`, `projects.service.ts`) using the shared `api` client in `src/services/api.ts` (base URL `VITE_API_URL`). Map responses onto `src/types` inside the service. Components never call Axios or `EventSource` directly.
- **Projects first:** a project holds one application's setup (URL, test logins, requirements, scope, integrations, checkpoints). Runs belong to a project; `POST /api/runs` sends `{ project, auto, from? }`. Routes: `/projects`, `/projects/new`, `/projects/:projectId(/settings|/runs)`, `/runs/:runId/...`; build links with `src/app/paths.ts`.
- **Checkpoints (US-12):** agents can pause with status `waiting`. Decisions go through `CheckpointActions` (`features/mission/Approvals.tsx`), which uses `ConfirmDialog` and a comment on reject.
- **Data sources:** screens read through `useDemoMode().source`, a `DataSource` (`src/data/source.ts`). `liveSource` wraps the services; `demoSource` (`src/demo/`) replays sample data. Never import `src/demo` from `src/services`.
- **Operations not in the spec** use `pendingContract('<area>.<operation>')`. When the backend adds one, replace that call, map onto `src/types` and update `docs/frontend-backend-contract.md`.
- **Loading data:** TanStack Query hooks in `src/data/queries.ts` (keys start with `live` or `demo`). Render with `<QueryState>` from `components/States.tsx`, which covers loading (skeleton), error (`not_configured`, `contract_pending`, `network`, `http`), empty and success.
- **Live updates:** `RunProvider` (`src/app/run-context.tsx`) holds the one event-stream subscription for the current run and derives the pipeline state. In live mode it invalidates queries per agent (`src/data/pipeline.ts`).
- **Actions:** use `useAction().run({...})`. It shows success only when the source resolves; in Demo mode the toast says nothing was saved.
- **Demo mode:** sample data lives only in `src/demo/` (`data.ts`, `script.ts`, `engine.ts`, `source.ts`). It is shown only with the header toggle or `?demo=1`, always behind the amber demo banner, makes no network calls, and never claims a Jira submission or a Git push. Sample entities are labelled "(sample)". Presets: finished run (default) or `?sample=fresh`; `?speed=N` speeds up the replay. Demo-only helpers come from `useDemoMode().controls` (undefined in live mode).
- **Layout:** pages in `src/pages` (lazy-loaded in `src/App.tsx`), feature UI in `src/features/<feature>`, shared components in `src/components` (our own; Radix only as unstyled primitives), shell in `src/layout`, app state in `src/app`.
- Import with the `@/` alias (maps to `src/`).

## Security

- Never log anything (no `console.*` in `src`). Never log request or response bodies.
- Never store credentials, tokens or PII in `localStorage`, `sessionStorage` or cookies. Only UI flags (`qa.demoMode`) may go in `localStorage`. Secrets are write-only: use `SecretInput` (`components/Field.tsx`), send them once, clear them after save, and show only "Set" afterwards.
- Do not claim the frontend encrypts credentials.
- Pass any evidence text (console, network, API bodies, logs, errors, CSV data) through `maskSensitive` / `maskUrl` / `maskCsv` from `src/utils/mask.ts` before rendering it. This includes student names.

## UI conventions

- **Light theme only** (no dark mode, no theme toggle). Tokens are in `src/index.css`: `ink` (page), `surface` (cards), `raised`, `hover`, `line`, `line-strong`, `fg`, `muted`, `dim`, `signal` / `signal-bright` / `signal-soft` (amber: agent activity, checkpoints waiting for you, and focus only; ids and labels stay neutral), and the verdict colours `v-backend`, `v-frontend`, `v-script`, `v-env`, `v-data`, `v-pass`. Primary buttons are dark (`bg-fg`). Use `panel` / `well` utilities and `shadow-[var(--shadow-card)]`. Don't invent new colours or put gradients on cards.
- Verdicts always use `VerdictBadge` / `VerdictStamp` from `components/Verdict.tsx` (icon + label; colour is never the only signal). Below 60% confidence = "Needs review" (amber dashed outline).
- Fonts: `font-display` (Space Grotesk) for headings, Inter for body, `font-mono` (JetBrains Mono) for ids, URLs, logs and code. Add `tnum` to every counter.
- Vocabulary: Investigation, Evidence, Verdict, Case file, Confidence.
- A button that needs a backend capability that doesn't exist yet must be disabled and wrapped in `<DisabledHint reason="…">`.
- Destructive or outward-facing actions (reject, submit to Jira) go through `ConfirmDialog`.
- Use `buttonClass()` for links styled as buttons; never nest a `<button>` inside a link.
- Page structure: `<PageHeader eyebrow="Screen · run-id" title description actions />`, then content.
- Optimise for 1920×1080 projection, and keep it working down to 1280 px wide. Use rem-based sizes so Presentation mode (+15%) scales everything. Motion with purpose only (Framer Motion, `MotionConfig reducedMotion="user"`).
- Add or extend a Playwright smoke test in `tests/e2e/` for each new screen or interaction.
