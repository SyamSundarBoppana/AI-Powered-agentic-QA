import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FileText, KeyRound, Link2, Settings } from 'lucide-react'
import type { CheckpointKind, Project } from '@/types'
import { projectPath } from '@/app/paths'
import { buttonClass } from '@/components/Button'
import { Panel, PanelHeader } from '@/components/Panel'
import { maskSensitive } from '@/utils/mask'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 border-b border-line px-5 py-3 last:border-0">
      <span className="pt-0.5 font-mono text-[0.68rem] tracking-[0.14em] text-dim uppercase">{label}</span>
      <div className="min-w-0 text-[0.9rem]">{children}</div>
    </div>
  )
}

const Secret = ({ set }: { set: boolean }) =>
  set ? (
    <span className="inline-flex items-center gap-1 text-[0.8rem] text-v-pass">
      <KeyRound className="size-3.5" aria-hidden /> set
    </span>
  ) : (
    <span className="text-[0.8rem] text-dim">not set</span>
  )

const LOGS = { none: 'None', app_insights: 'Azure Application Insights', elk: 'ELK', files: 'Log files' } as const
const CHECKPOINTS: Record<CheckpointKind, string> = { scenarios: 'Scenarios', scripts: 'Scripts', tickets: 'Jira tickets', fixes: 'Fixes' }

/** Read-only setup summary. Secrets show only whether they are set, never their value. */
export function ProjectSummary({ project }: { project: Project }) {
  const on = (Object.keys(project.checkpoints) as CheckpointKind[]).filter((k) => project.checkpoints[k])
  return (
    <Panel data-testid="project-summary">
      <PanelHeader
        eyebrow="Configuration"
        title="Project setup"
        actions={
          <Link to={projectPath(project.id, 'settings')} className={buttonClass('secondary', 'sm')}>
            <Settings /> Edit
          </Link>
        }
      />
      <Row label="App">
        <p className="truncate font-mono">{project.appUrl}</p>
        <p className="text-[0.82rem] text-dim">{project.environment === 'staging' ? 'Staging' : 'Test'} environment · never production</p>
      </Row>
      <Row label="Test logins">
        <ul className="space-y-0.5">
          {project.users.map((u, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-2">
              <span className="font-medium">{u.role}</span>
              <span className="font-mono text-[0.85rem] text-muted">{maskSensitive(u.username)}</span>
              <Secret set={u.hasPassword} />
            </li>
          ))}
        </ul>
      </Row>
      <Row label="Requirements">
        <ul className="space-y-0.5">
          {project.requirements.map((r) => (
            <li key={r.id} className="flex items-center gap-1.5 truncate">
              {r.kind === 'link' ? <Link2 className="size-3.5 shrink-0 text-dim" aria-hidden /> : <FileText className="size-3.5 shrink-0 text-dim" aria-hidden />}
              <span className="truncate font-mono text-[0.85rem]">{r.name}</span>
            </li>
          ))}
          {project.openApi && (
            <li className="text-[0.85rem] text-muted">
              OpenAPI: <span className="font-mono">{project.openApi.name}</span>
            </li>
          )}
        </ul>
      </Row>
      <Row label="Scope">
        <p>
          {project.allowedPaths.length ? <span className="font-mono text-[0.85rem]">{project.allowedPaths.join('  ')}</span> : 'Whole app'}
        </p>
        {project.blockedActions.length > 0 && <p className="text-muted">Never: {project.blockedActions.join(', ')}</p>}
        <p className="text-[0.82rem] text-dim">
          {project.timeLimitMin} min exploration limit · {project.retries} {project.retries === 1 ? 'retry' : 'retries'} (pass on retry = flaky)
        </p>
      </Row>
      <Row label="Integrations">
        <p className="flex flex-wrap items-center gap-x-2">
          Jira {project.jira.projectKey ? <span className="font-mono">{project.jira.projectKey}</span> : '—'} <Secret set={project.jira.hasToken} />
        </p>
        <p className="flex flex-wrap items-center gap-x-2 truncate">
          Repo <span className="truncate font-mono text-[0.82rem] text-muted">{project.repo.url ?? '—'}</span> <Secret set={project.repo.hasToken} />
        </p>
        <p className="flex flex-wrap items-center gap-x-2">
          Logs {LOGS[project.logs.connector]} {project.logs.connector !== 'none' && project.logs.connector !== 'files' && <Secret set={project.logs.hasKey} />}
        </p>
      </Row>
      <Row label="Checkpoints">{on.length ? on.map((k) => CHECKPOINTS[k]).join(' · ') : 'None: fully automatic'}</Row>
    </Panel>
  )
}
