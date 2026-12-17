import type { ComponentType } from 'react'
import {
  CodeXml,
  FileSearch,
  FolderKanban,
  History,
  LayoutDashboard,
  ListChecks,
  Map as MapIcon,
  PlayCircle,
  Radar,
  type LucideProps,
} from 'lucide-react'

export type Section = 'map' | 'scenarios' | 'code' | 'results' | 'cases'

export const PROJECTS = '/projects'
export const NEW_PROJECT = '/projects/new'

export const projectPath = (projectId: string, sub?: 'settings' | 'runs') =>
  `/projects/${encodeURIComponent(projectId)}${sub ? `/${sub}` : ''}`

/** Path to a run-scoped screen. Without a run id, the section route redirects to the latest run. */
export function runPath(runId: string | undefined, section?: Section, rest = ''): string {
  if (!section) return runId ? `/runs/${encodeURIComponent(runId)}` : PROJECTS
  return runId ? `/runs/${encodeURIComponent(runId)}/${section}${rest}` : `/${section}${rest}`
}

export const casePath = (runId: string | undefined, scenarioId: string, open?: 'ticket' | 'heal') =>
  runPath(runId, 'cases', `/${encodeURIComponent(scenarioId)}${open ? `?${open}=1` : ''}`)

export type NavTarget = { kind: 'project'; sub?: 'runs' } | { kind: 'run'; section?: Section }

export interface NavItem {
  label: string
  target: NavTarget
  icon: ComponentType<LucideProps>
  hint: string
}

/** Global entry */
export const PROJECTS_NAV = { label: 'Projects', icon: FolderKanban, hint: 'All projects, or add a new one' }

/** Everything below belongs to the current project and its current run. */
export const NAV: NavItem[] = [
  { label: 'Overview', target: { kind: 'project' }, icon: LayoutDashboard, hint: 'Project setup, start a run, rerun regression' },
  { label: 'Mission Control', target: { kind: 'run' }, icon: Radar, hint: 'Watch the agents and approve checkpoints' },
  { label: 'App Map', target: { kind: 'run', section: 'map' }, icon: MapIcon, hint: 'Screens, forms, journeys and API calls' },
  { label: 'Scenarios', target: { kind: 'run', section: 'scenarios' }, icon: ListChecks, hint: 'Review scenarios and coverage' },
  { label: 'Test Code', target: { kind: 'run', section: 'code' }, icon: CodeXml, hint: 'Generated Playwright and API tests' },
  { label: 'Run Results', target: { kind: 'run', section: 'results' }, icon: PlayCircle, hint: 'UI and API results side by side' },
  { label: 'Case Files', target: { kind: 'run', section: 'cases' }, icon: FileSearch, hint: 'Failure verdicts and evidence' },
  { label: 'Runs History', target: { kind: 'project', sub: 'runs' }, icon: History, hint: 'Every run of this project, compared' },
]

/** Where a nav item points for the current project/run. Undefined = not available yet. */
export function navHref(item: NavItem, projectId?: string, runId?: string): string | undefined {
  if (item.target.kind === 'project') return projectId ? projectPath(projectId, item.target.sub) : undefined
  return runId ? runPath(runId, item.target.section) : undefined
}
