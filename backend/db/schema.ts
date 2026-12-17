import { relations } from 'drizzle-orm';
import { AnyPgColumn, boolean, index, integer, jsonb, pgEnum, pgTable, real, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const pk = () => uuid('id').primaryKey().defaultRandom();
const ts = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const runStatus = pgEnum('run_status', ['running', 'awaiting_approval', 'done', 'failed']);
export const checkpointName = pgEnum('checkpoint_name', ['scenarios', 'scripts', 'tickets', 'fixes']);
export const checkpointStatus = pgEnum('checkpoint_status', ['pending', 'approved', 'rejected']);
export const scenarioType = pgEnum('scenario_type', ['positive', 'negative', 'edge']);
export const resultLayer = pgEnum('result_layer', ['ui', 'api']);
export const resultStatus = pgEnum('result_status', ['passed', 'failed', 'flaky', 'skipped']);
export const analysisCategory = pgEnum('analysis_category', ['backend_defect', 'frontend_defect', 'script_issue', 'environment_issue', 'test_data_issue', 'needs_review']);
export const ticketStatus = pgEnum('ticket_status', ['draft', 'sent', 'commented']);
export const requirementsType = pgEnum('requirements_type', ['md', 'pdf', 'docx', 'url']);
export const eventStatus = pgEnum('event_status', ['started', 'info', 'done', 'failed']);

export const projects = pgTable('projects', {
  id: pk(), name: text('name').notNull().unique(), url: text('url').notNull(), config: jsonb('config').notNull().default({}),
  credentialsEnc: text('credentials_enc'), requirementsSource: text('requirements_source'),
  requirementsType: requirementsType('requirements_type').notNull().default('md'), openapiPath: text('openapi_path'), createdAt: ts('created_at'),
});

export const requirements = pgTable('requirements', {
  id: pk(), projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  code: text('code'), // extra: stable "R1" id used by scenarios in the JSON contract
  title: text('title').notNull(), expected: jsonb('expected').notNull().default([]), found: boolean('found').notNull().default(true),
  runId: uuid('run_id').references((): AnyPgColumn => runs.id, { onDelete: 'cascade' }), // extra: run that produced it
}, (t) => [index('requirements_project_idx').on(t.projectId)]);

export const runs = pgTable('runs', {
  id: pk(), projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  status: runStatus('status').notNull().default('running'), fromAgent: text('from_agent'), prevRunId: uuid('prev_run_id'),
  startedAt: ts('started_at'), finishedAt: timestamp('finished_at', { withTimezone: true }),
  summary: jsonb('summary').notNull().default({}), testsBranch: text('tests_branch'),
}, (t) => [index('runs_project_idx').on(t.projectId)]);

const runFk = () => uuid('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' });

export const agentEvents = pgTable('agent_events', {
  id: pk(), runId: runFk(), agent: text('agent').notNull(), status: eventStatus('status').notNull(), message: text('message').notNull().default(''), ts: ts('ts'),
}, (t) => [index('agent_events_run_idx').on(t.runId)]);

export const checkpoints = pgTable('checkpoints', {
  id: pk(), runId: runFk(), name: checkpointName('name').notNull(), status: checkpointStatus('status').notNull().default('pending'),
  comment: text('comment'), createdAt: ts('created_at'), decidedAt: timestamp('decided_at', { withTimezone: true }),
}, (t) => [index('checkpoints_run_idx').on(t.runId)]);

export const screens = pgTable('screens', {
  id: pk(), runId: runFk(), url: text('url').notNull(), title: text('title').notNull(),
  fields: jsonb('fields').notNull().default([]), buttons: jsonb('buttons').notNull().default([]),
  ord: integer('ord').notNull().default(0), meta: jsonb('meta').notNull().default({}), // extra: order, links, hasFileInput
}, (t) => [index('screens_run_idx').on(t.runId)]);

export const apiCalls = pgTable('api_calls', {
  id: pk(), runId: runFk(), screenId: uuid('screen_id').references(() => screens.id, { onDelete: 'set null' }),
  method: text('method').notNull(), path: text('path').notNull(), status: integer('status').notNull(),
  ord: integer('ord').notNull().default(0), request: jsonb('request'), responseShape: jsonb('response_shape'), meta: jsonb('meta').notNull().default({}), // extra: asUser
}, (t) => [index('api_calls_run_idx').on(t.runId)]);

export const journeys = pgTable('journeys', {
  id: pk(), runId: runFk(), name: text('name').notNull(), steps: jsonb('steps').notNull().default([]), ord: integer('ord').notNull().default(0),
}, (t) => [index('journeys_run_idx').on(t.runId)]);

export const scenarios = pgTable('scenarios', {
  id: pk(), runId: runFk(), requirementId: uuid('requirement_id').references(() => requirements.id, { onDelete: 'set null' }),
  code: text('code').notNull(), title: text('title').notNull(), type: scenarioType('type').notNull(),
  steps: jsonb('steps').notNull().default([]), expected: text('expected').notNull().default(''),
  approved: boolean('approved').notNull().default(false), comment: text('comment'), edited: boolean('edited').notNull().default(false),
  meta: jsonb('meta').notNull().default({}), // extra: layer, kind, requirement code
}, (t) => [index('scenarios_run_idx').on(t.runId), index('scenarios_requirement_idx').on(t.requirementId)]);

export const results = pgTable('results', {
  id: pk(), runId: runFk(), scenarioId: uuid('scenario_id').references(() => scenarios.id, { onDelete: 'cascade' }),
  layer: resultLayer('layer').notNull(), status: resultStatus('status').notNull(), error: text('error'),
  durationMs: integer('duration_ms').notNull().default(0), flaky: boolean('flaky').notNull().default(false),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  request: jsonb('request'), response: jsonb('response'), console: jsonb('console'),
  evidence: jsonb('evidence').notNull().default({}), // paths only (large files stay on disk)
  retries: integer('retries').notNull().default(0), // extra
}, (t) => [index('results_run_idx').on(t.runId), index('results_scenario_idx').on(t.scenarioId)]);

export const analyses = pgTable('analyses', {
  id: pk(), resultId: uuid('result_id').notNull().references(() => results.id, { onDelete: 'cascade' }),
  category: analysisCategory('category').notNull(), confidence: real('confidence').notNull(), explanation: text('explanation').notNull().default(''),
  logLines: jsonb('log_lines').notNull().default([]), needsReview: boolean('needs_review').notNull().default(false),
  detail: jsonb('detail').notNull().default({}), // extra: rule, ruleCategory, signature, stack, ids, console, paired result
}, (t) => [index('analyses_result_idx').on(t.resultId)]);

export const tickets = pgTable('tickets', {
  id: pk(), analysisId: uuid('analysis_id').references(() => analyses.id, { onDelete: 'cascade' }),
  jiraKey: text('jira_key'), url: text('url'), status: ticketStatus('status').notNull().default('draft'),
  draft: jsonb('draft').notNull().default({}), fixBranch: text('fix_branch'), createdAt: ts('created_at'),
  runId: uuid('run_id').references(() => runs.id, { onDelete: 'cascade' }), // extra: direct run link
}, (t) => [index('tickets_analysis_idx').on(t.analysisId), index('tickets_run_idx').on(t.runId)]);

export const llmUsage = pgTable('llm_usage', {
  id: pk(), runId: runFk(), agent: text('agent').notNull(), model: text('model').notNull(),
  inputTokens: integer('input_tokens').notNull().default(0), outputTokens: integer('output_tokens').notNull().default(0), ts: ts('ts'),
}, (t) => [index('llm_usage_run_idx').on(t.runId)]);

export const runsRelations = relations(runs, ({ many }) => ({ results: many(results), scenarios: many(scenarios) }));
