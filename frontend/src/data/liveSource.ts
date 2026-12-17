import * as projects from '@/services/projects.service'
import * as svc from '@/services/runs.service'
import type { DataSource } from './source'

export const liveSource: DataSource = {
  mode: 'live',
  listProjects: projects.listProjects,
  getProject: projects.getProject,
  checkProject: projects.checkProject,
  createProject: projects.createProject,
  updateProject: projects.updateProject,
  listRuns: svc.listRuns,
  startRun: svc.startRun,
  getAppMap: svc.getAppMap,
  getScenarios: svc.getScenarios,
  approveScenario: (id, approved, comment) => svc.approveScenario(id, approved, comment),
  updateScenario: (s) => svc.updateScenario(s),
  getResults: svc.getResults,
  getAnalysis: svc.getAnalysis,
  getTickets: svc.getTickets,
  createTicket: svc.createTicket,
  getTestFiles: svc.getTestFiles,
  commitScripts: svc.commitScripts,
  getHealProposals: svc.getHealProposals,
  getCheckpoints: svc.getCheckpoints,
  decideCheckpoint: svc.decideCheckpoint,
  subscribeRunEvents: svc.subscribeRunEvents,
}
