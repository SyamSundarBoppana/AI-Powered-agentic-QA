import type { ConnectionCheck, Project, ProjectInput } from '@/types'
import { pendingContract } from './api'

/**
 * Projects (US-01). The hackathon API spec has no project endpoints yet, so every
 * operation here is a pending contract: no network call, no invented data. The
 * proposed endpoints are listed in docs/frontend-backend-contract.md; when the
 * backend confirms them, replace each call and map the response onto `Project`.
 * Never import from `src/demo` in this folder.
 */

export function listProjects(): Promise<Project[]> {
  return pendingContract('projects.list')
}

export function getProject(_id: string): Promise<Project> {
  return pendingContract('projects.get')
}

/** Checks the app URL and every test login before anything is saved (US-01 AC2). */
export function checkProject(_input: ProjectInput, _projectId?: string): Promise<ConnectionCheck> {
  return pendingContract('projects.check')
}

/** Credentials and keys in `input` are sent once. The backend is expected to store them securely and never return them (NFR Security). */
export function createProject(_input: ProjectInput): Promise<Project> {
  return pendingContract('projects.create')
}

export function updateProject(_id: string, _input: ProjectInput): Promise<Project> {
  return pendingContract('projects.update')
}
