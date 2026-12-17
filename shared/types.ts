/** Zod schema + inferred type for every DB table. Imported by the backend (repo/API) and usable by a frontend. */
import { z } from 'zod';

const id = z.string().uuid();
const date = z.coerce.date();
const json = z.unknown();

export const RunStatus = z.enum(['running', 'awaiting_approval', 'done', 'failed']);
export const CheckpointName = z.enum(['scenarios', 'scripts', 'tickets', 'fixes']);
export const CheckpointStatus = z.enum(['pending', 'approved', 'rejected']);
export const ScenarioType = z.enum(['positive', 'negative', 'edge']);
export const ResultLayer = z.enum(['ui', 'api']);
export const ResultStatus = z.enum(['passed', 'failed', 'flaky', 'skipped']);
export const AnalysisCategory = z.enum(['backend_defect', 'frontend_defect', 'script_issue', 'environment_issue', 'test_data_issue', 'needs_review']);
export const TicketStatus = z.enum(['draft', 'sent', 'commented']);
export const RequirementsType = z.enum(['md', 'pdf', 'docx', 'url']);
export const EventStatus = z.enum(['started', 'info', 'done', 'failed']);

export const ProjectRow = z.object({ id, name: z.string(), url: z.string(), config: json, credentialsEnc: z.string().nullable(), requirementsSource: z.string().nullable(), requirementsType: RequirementsType, openapiPath: z.string().nullable(), createdAt: date });
export const RequirementRow = z.object({ id, projectId: id, code: z.string().nullable(), title: z.string(), expected: z.array(z.string()), found: z.boolean(), runId: id.nullable() });
export const RunRow = z.object({ id, projectId: id, status: RunStatus, fromAgent: z.string().nullable(), prevRunId: id.nullable(), startedAt: date, finishedAt: date.nullable(), summary: json, testsBranch: z.string().nullable() });
export const AgentEventRow = z.object({ id, runId: id, agent: z.string(), status: EventStatus, message: z.string(), ts: date });
export const CheckpointRow = z.object({ id, runId: id, name: CheckpointName, status: CheckpointStatus, comment: z.string().nullable(), createdAt: date, decidedAt: date.nullable() });
export const ScreenRow = z.object({ id, runId: id, url: z.string(), title: z.string(), fields: json, buttons: json, ord: z.number().int(), meta: json });
export const ApiCallRow = z.object({ id, runId: id, screenId: id.nullable(), method: z.string(), path: z.string(), status: z.number().int(), ord: z.number().int(), request: json, responseShape: json, meta: json });
export const JourneyRow = z.object({ id, runId: id, name: z.string(), steps: z.array(z.string()), ord: z.number().int() });
export const ScenarioRow = z.object({ id, runId: id, requirementId: id.nullable(), code: z.string(), title: z.string(), type: ScenarioType, steps: z.array(z.string()), expected: z.string(), approved: z.boolean(), comment: z.string().nullable(), edited: z.boolean(), meta: json });
export const ResultRow = z.object({ id, runId: id, scenarioId: id.nullable(), layer: ResultLayer, status: ResultStatus, error: z.string().nullable(), durationMs: z.number().int(), flaky: z.boolean(), startedAt: date, request: json, response: json, console: json, evidence: z.record(z.string(), z.string().optional()), retries: z.number().int() });
export const AnalysisRow = z.object({ id, resultId: id, category: AnalysisCategory, confidence: z.number(), explanation: z.string(), logLines: z.array(z.string()), needsReview: z.boolean(), detail: json });
export const TicketRow = z.object({ id, analysisId: id.nullable(), jiraKey: z.string().nullable(), url: z.string().nullable(), status: TicketStatus, draft: json, fixBranch: z.string().nullable(), createdAt: date, runId: id.nullable() });
export const LlmUsageRow = z.object({ id, runId: id, agent: z.string(), model: z.string(), inputTokens: z.number().int(), outputTokens: z.number().int(), ts: date });

export type ProjectRow = z.infer<typeof ProjectRow>;
export type RequirementRow = z.infer<typeof RequirementRow>;
export type RunRow = z.infer<typeof RunRow>;
export type AgentEventRow = z.infer<typeof AgentEventRow>;
export type CheckpointRow = z.infer<typeof CheckpointRow>;
export type ScreenRow = z.infer<typeof ScreenRow>;
export type ApiCallRow = z.infer<typeof ApiCallRow>;
export type JourneyRow = z.infer<typeof JourneyRow>;
export type ScenarioRow = z.infer<typeof ScenarioRow>;
export type ResultRow = z.infer<typeof ResultRow>;
export type AnalysisRow = z.infer<typeof AnalysisRow>;
export type TicketRow = z.infer<typeof TicketRow>;
export type LlmUsageRow = z.infer<typeof LlmUsageRow>;

/** GET /api/runs/:id/compare/:prevId */
export const CompareEntry = z.object({ scenarioId: z.string(), layer: ResultLayer, title: z.string(), status: ResultStatus, prevStatus: ResultStatus.nullable() });
export const CompareResponse = z.object({ newFailures: z.array(CompareEntry), fixed: z.array(CompareEntry), stillFailing: z.array(CompareEntry), flaky: z.array(CompareEntry) });
export type CompareResponse = z.infer<typeof CompareResponse>;
