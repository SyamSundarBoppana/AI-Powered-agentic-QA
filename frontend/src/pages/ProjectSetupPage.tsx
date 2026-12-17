import { useParams } from 'react-router-dom'
import { ServerOff } from 'lucide-react'
import { useDemoMode } from '@/app/demo-mode'
import { useProject } from '@/data/queries'
import { isApiConfigured } from '@/services/api'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { QueryState, SkeletonPanel } from '@/components/States'
import { ProjectForm } from '@/features/projects/ProjectForm'

/** Explains why saving is disabled when no backend is connected. */
function LiveNotice() {
  const { source, setDemo } = useDemoMode()
  if (source.mode !== 'live' || isApiConfigured) return null
  return (
    <Panel className="mb-5 flex items-start gap-3 px-5 py-4" role="status" data-testid="error-state" data-kind="not_configured">
      <ServerOff className="mt-0.5 size-5 shrink-0 text-dim" aria-hidden />
      <div className="min-w-0 flex-1 text-[0.92rem]">
        <p className="font-semibold">Backend not connected</p>
        <p className="text-muted">
          VITE_API_URL is empty, so nothing can be checked or saved.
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
