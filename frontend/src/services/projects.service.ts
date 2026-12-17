import type { ConnectionCheck, Project, ProjectInput } from '@/types'
import { api, pendingContract } from './api'

/** Projects (US-01). Passwords, tokens and keys are sent once; the backend stores them encrypted and never returns them. */

const url = (id: string) => `/api/projects/${encodeURIComponent(id)}`

export async function listProjects(): Promise<Project[]> {
  return (await api.get<Project[]>('/api/projects')).data
}

export async function getProject(id: string): Promise<Project> {
  return (await api.get<Project>(url(id))).data
}

function toForm(input: ProjectInput): FormData {
  const { requirementFiles, openApiFile, keepRequirementIds: _ids, keepOpenApi: _keep, ...project } = input
  const form = new FormData()
  form.set('project', JSON.stringify(project))
  for (const f of requirementFiles) form.append('requirements', f)
  if (openApiFile) form.set('openapi', openApiFile)
  return form
}

/** Checks the app URL and every test login before anything is saved (US-01 AC2). */
export async function checkProject(input: ProjectInput, _projectId?: string): Promise<ConnectionCheck> {
  return (await api.post<ConnectionCheck>('/api/projects/check', toForm(input))).data
}

export async function createProject(input: ProjectInput): Promise<Project> {
  return (await api.post<Project>('/api/projects', toForm(input))).data
}

/** Not in the API yet: changing a saved project. */
export function updateProject(_id: string, _input: ProjectInput): Promise<Project> {
  return pendingContract('projects.update')
}
