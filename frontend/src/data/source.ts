import type {
  Analysis,
  AppMap,
  Checkpoint,
  ConnectionCheck,
  HealProposal,
  Project,
  ProjectInput,
  Run,
  RunEvent,
  Scenario,
  StartRunInput,
  TestFile,
  TestResult,
  Ticket,
} from '@/types'
import type { ApiError } from '@/services/api'

/**
 * Everything a screen can read or do. Two implementations:
 * - liveSource: the real backend via src/services
 * - demoSource: bundled sample data + scripted replay (src/demo), Demo mode only
 */
export interface DataSource {
  mode: 'live' | 'demo'

  listProjects(): Promise<Project[]>
  getProject(id: string): Promise<Project>
  checkProject(input: ProjectInput, projectId?: string): Promise<ConnectionCheck>
  createProject(input: ProjectInput): Promise<Project>
  updateProject(id: string, input: ProjectInput): Promise<Project>

  listRuns(): Promise<Run[]>
  startRun(input: StartRunInput): Promise<Run>
  getAppMap(runId: string): Promise<AppMap>
  getScenarios(runId: string): Promise<Scenario[]>
  approveScenario(id: string, approved: boolean, comment?: string, runId?: string): Promise<void>
  updateScenario(s: Scenario, runId?: string): Promise<void>
  getResults(runId: string): Promise<TestResult[]>
  getAnalysis(runId: string): Promise<Analysis[]>
  getTickets(runId: string): Promise<Ticket[]>
  createTicket(runId: string, scenarioId: string): Promise<Ticket>
  getTestFiles(runId: string): Promise<TestFile[]>
  commitScripts(runId: string): Promise<{ branch: string }>
  getHealProposals(runId: string): Promise<HealProposal[]>
  getCheckpoints(runId: string): Promise<Checkpoint[]>
  decideCheckpoint(runId: string, id: string, approved: boolean, comment?: string): Promise<void>
  subscribeRunEvents(runId: string, onEvent: (e: RunEvent) => void, onError: (e: ApiError) => void): () => void
}
