import { useParams } from 'react-router-dom'
import { ServerOff } from 'lucide-react'
import { useDemoMode } from '@/app/demo-mode'
import { useProject } from '@/data/queries'
import { isApiConfigured } from '@/services/api'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { QueryState, SkeletonPanel } from '@/components/States'
import { ProjectForm } from '@/features/projects/ProjectForm'

/** Explains, in live mode, why saving is disabled (no project endpoints in the API spec yet). */
function LiveNotice() {
  const { source, setDemo } = useDemoMode()
  if (source.mode !== 'live') return null
  return (
    <Panel className="mb-5 flex items-start gap-3 px-5 py-4" role="status" data-testid="error-state" data-kind={isApiConfigured ? 'contract_pending' : 'not_configured'}>
      <ServerOff className="mt-0.5 size-5 shrink-0 text-dim" aria-hidden />
      <div className="min-w-0 flex-1 text-[0.92rem]">
        <p className="font-semibold">{isApiConfigured ? 'Projects are not in the API yet' : 'Backend not connected'}</p>
        <p className="text-muted">
          {isApiConfigured
            ? 'You can fill in the setup, but Check connection and Create stay disabled until the backend adds the project endpoints.'
            : 'VITE_API_URL is empty, so nothing can be checked or saved.'}
        </p>
      </div>
      <button type="button" className="text-[0.88rem] font-medium underline underline-offset-2" onClick={() => setDemo(true)}>
        Switch to Demo mode
      </button>
    </Panel>
  )
}

export function NewProjectPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Projects · new"
        title="Add a project"
        description="Everything the agent needs to start testing a new application: its URL, test logins and requirements, plus scope, integrations and checkpoints."
      />
      <LiveNotice />
      <ProjectForm />
    </div>
  )
}

export function ProjectSettingsPage() {
  const { projectId } = useParams()
  const project = useProject(projectId)
  return (
    <div>
      <PageHeader eyebrow={`Project settings · ${projectId}`} title="Project setup" description="Changes apply to the next run. Saved passwords and tokens are never shown; replace them if they changed." />
      <QueryState query={project} loading={<SkeletonPanel rows={8} />}>
        {(p) => <ProjectForm key={p.id} existing={p} />}
      </QueryState>
    </div>
  )
}
