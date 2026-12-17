import { lazy, Suspense, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Check, ChevronDown, CircleCheck, CodeXml, Copy, Database, FileCode2, Folder, GitBranch, Hand, Layers, Server, Terminal, TriangleAlert } from 'lucide-react'
import type { TestFile } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { useRun } from '@/app/run-context'
import { useCheckpoints, useTestFiles } from '@/data/queries'
import { useAction } from '@/data/useAction'
import { isApiConfigured } from '@/services/api'
import { Button } from '@/components/Button'
import { ConfirmDialog, DisabledHint } from '@/components/Overlay'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { CheckpointActions } from '@/features/mission/Approvals'
import { EmptyState, QueryState, Skeleton, SkeletonPanel } from '@/components/States'
import { maskCsv, maskSensitive } from '@/utils/mask'
import { cn } from '@/lib/cn'

const MonacoViewer = lazy(() => import('@/features/code/MonacoViewer'))

const kindMeta = {
  page: { label: 'Page objects', icon: Layers },
  spec: { label: 'UI specs', icon: FileCode2 },
  api: { label: 'API tests', icon: Server },
  data: { label: 'Test data', icon: Database },
} as const

const display = (f: TestFile) => (f.path.endsWith('.csv') ? maskCsv(f.content) : f.kind === 'data' ? maskSensitive(f.content) : f.content)

/** Stable locators (role, label, test id, text) vs brittle CSS / XPath selectors (US-04 AC3). */
const STABLE = /getBy(Role|Label|TestId|Text|Placeholder|AltText|Title)\(/g
const BRITTLE = /\.locator\(\s*['"`](?!internal:)[^'"`]*['"`]|xpath=|\$\(\s*['"`]|\.\$\$?\(/g

function LocatorCheck({ files }: { files: TestFile[] }) {
  const code = files.filter((f) => f.kind === 'page' || f.kind === 'spec')
  const stable = code.reduce((n, f) => n + (f.content.match(STABLE)?.length ?? 0), 0)
  const brittle = code.flatMap((f) => (f.content.match(BRITTLE)?.length ? [f.path.split('/').pop()!] : []))
  const ok = brittle.length === 0
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border px-5 py-3', ok ? 'border-v-pass/35 bg-v-pass/5' : 'border-v-frontend/40 bg-v-frontend/5')} data-testid="locator-check" data-ok={ok}>
      {ok ? <CircleCheck className="size-5 shrink-0 text-v-pass" aria-hidden /> : <TriangleAlert className="size-5 shrink-0 text-v-frontend" aria-hidden />}
      <p className="text-[0.98rem]">
        <span className="font-semibold">Locator check:</span>{' '}
        <span className="tnum">{stable}</span> stable locators (role, label, test id) ·{' '}
        <span className="tnum">{brittle.length ? brittle.length : 0}</span> files with CSS or XPath selectors
      </p>
      <span className="text-[0.85rem] text-muted">{ok ? 'Page objects survive layout and styling changes.' : `Review: ${brittle.join(', ')}`}</span>
    </div>
  )
}

function SaveToRepo({ runId }: { runId: string }) {
  const { demo, source, controls } = useDemoMode()
  const { project } = useRun()
  const { run, pending } = useAction()
  const [confirm, setConfirm] = useState(false)
  const [branch, setBranch] = useState(() => controls?.commitOf(runId))
  const repo = project?.repo.url
  if (branch)
    return (
      <span className="flex items-center gap-2 rounded-[10px] border border-v-pass/40 bg-v-pass/10 px-3 py-2 text-[0.9rem]" data-testid="saved-branch">
        <GitBranch className="size-4.5 text-v-pass" aria-hidden /> Saved to <code className="font-mono font-semibold">{branch}</code>
        {demo && <span className="text-muted">(sample, nothing pushed)</span>}
      </span>
    )
  const btn = (
    <Button variant="primary" onClick={() => setConfirm(true)} disabled={!repo || source.mode === 'live'} loading={pending} data-testid="save-to-repo">
      <GitBranch /> Save to repository
    </Button>
  )
  return (
    <>
      {source.mode === 'live' ? (
        <DisabledHint reason={isApiConfigured ? 'The backend API has no endpoint for committing scripts yet.' : 'Backend not connected: VITE_API_URL is empty.'}>{btn}</DisabledHint>
      ) : !repo ? (
        <DisabledHint reason="Connect a test repository in the project settings first.">{btn}</DisabledHint>
      ) : (
        btn
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Commit the generated tests to a new branch?"
        description={
          demo
            ? 'Demo mode: the branch name is shown here, but nothing is pushed to Git.'
            : `The tests are committed to a new branch in ${repo}, from ${project?.repo.branch ?? 'the base branch'}. Nothing is merged.`
        }
        confirmLabel="Commit to a branch"
        onConfirm={async () => {
          setConfirm(false)
          const r = await run({ action: () => source.commitScripts(runId), success: demo ? 'Branch recorded (demo: nothing pushed)' : 'Tests committed to a new branch' })
          if (r) setBranch(r.branch)
        }}
      />
    </>
  )
}

function RunCallout({ repoHint }: { repoHint?: string }) {
  const [copied, setCopied] = useState(false)
  const cmd = 'npx playwright test'
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border border-line bg-surface px-5 py-3.5 shadow-[var(--shadow-card)]" data-testid="runs-without-ai">
      <Terminal className="size-5 shrink-0 text-dim" aria-hidden />
      <p className="text-[1.02rem]">
        <span className="font-semibold">Runs without AI:</span> <code className="rounded-md bg-raised px-1.5 py-0.5 font-mono font-semibold">{cmd}</code>
      </p>
      <span className="text-[0.88rem] text-muted">Plain Playwright, locally or in CI{repoHint ? ` from ${repoHint}` : ''}. No agent, no LLM, no lock-in.</span>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(cmd).then(() => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1500)
          })
        }}
        className="ml-auto flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-[0.85rem] hover:bg-raised"
      >
        {copied ? <Check className="size-4 text-v-pass" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}

export default function TestCodePage() {
  const { runId } = useParams()
  const { run, project } = useRun()
  const files = useTestFiles(runId)
  const checkpoints = useCheckpoints(runId)
  const gate = checkpoints.data?.find((c) => c.kind === 'scripts')
  const [selected, setSelected] = useState<string>()
  const [closed, setClosed] = useState<Set<string>>(new Set())

  return (
    <div>
      <PageHeader
        eyebrow={`Test code · ${runId}`}
        title="Generated Playwright tests"
        description="Page objects, UI specs, API tests and test data written by the Generator. Read-only here; it's ordinary code you own."
        actions={runId && files.data?.length ? <SaveToRepo runId={runId} /> : undefined}
      />
      {gate?.status === 'waiting' && runId && (
        <div className="panel mb-4 flex flex-wrap items-center gap-4 border-signal/60 px-5 py-4 ring-1 ring-signal/20" data-testid="scripts-checkpoint">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-signal/50 bg-signal-soft text-signal">
            <Hand className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">The Generator is waiting for your review</p>
            <p className="text-[0.9rem] text-muted">Look over the tests. Approve to run them, or reject with a comment and the Generator revises them.</p>
            {gate.comment && <p className="mt-0.5 text-[0.85rem] text-muted italic">Last comment: “{gate.comment}”</p>}
          </div>
          <CheckpointActions runId={runId} checkpoint={gate} size="md" />
        </div>
      )}
      <QueryState
        query={files}
        loading={<SkeletonPanel rows={8} />}
        isEmpty={(f) => f.length === 0}
        empty={
          <Panel>
            <EmptyState icon={<CodeXml />} title={run?.status === 'running' ? 'The Generator is writing tests' : 'No test files yet'}>
              Files appear as soon as the Generator writes them.
            </EmptyState>
          </Panel>
        }
      >
        {(list) => {
          const current = list.find((f) => f.path === selected) ?? list.find((f) => f.kind === 'spec') ?? list[0]
          const groups = (Object.keys(kindMeta) as (keyof typeof kindMeta)[]).map((k) => ({ kind: k, files: list.filter((f) => f.kind === k) })).filter((g) => g.files.length)
          return (
            <div className="space-y-4">
              <RunCallout repoHint={project?.repo.url ? 'the test repository' : undefined} />
              <LocatorCheck files={list} />
              <div className="grid h-[calc(100vh-25rem)] min-h-[30rem] grid-cols-[18rem_minmax(0,1fr)] gap-4 min-[1600px]:grid-cols-[21rem_minmax(0,1fr)]">
                <Panel className="scroll-thin overflow-y-auto py-2" aria-label="Generated files">
                  <ul role="tree" aria-label="Test files" data-testid="file-tree">
                    {groups.map((g) => {
                      const open = !closed.has(g.kind)
                      const Icon = kindMeta[g.kind].icon
                      return (
                        <li key={g.kind} role="treeitem" aria-expanded={open} aria-selected={false}>
                          <button
                            type="button"
                            onClick={() => {
                              const next = new Set(closed)
                              if (open) next.add(g.kind)
                              else next.delete(g.kind)
                              setClosed(next)
                            }}
                            className="flex w-full items-center gap-2 px-4 py-2 text-left text-[0.9rem] font-medium text-muted hover:text-fg"
                          >
                            <ChevronDown className={cn('size-4 transition-transform', !open && '-rotate-90')} aria-hidden />
                            <Folder className="size-4 text-dim" aria-hidden />
                            {kindMeta[g.kind].label}
                            <span className="tnum ml-auto font-mono text-[0.78rem] text-dim">{g.files.length}</span>
                          </button>
                          {open && (
                            <ul role="group">
                              {g.files.map((f) => {
                                const active = f.path === current.path
                                return (
                                  <li key={f.path} role="treeitem" aria-selected={active}>
                                    <button
                                      type="button"
                                      onClick={() => setSelected(f.path)}
                                      className={cn(
                                        'relative flex w-full items-center gap-2 py-1.5 pr-3 pl-11 text-left font-mono text-[0.84rem]',
                                        active ? 'bg-raised text-fg' : 'text-muted hover:bg-raised/60 hover:text-fg',
                                      )}
                                    >
                                      {active && <span className="absolute inset-y-1 left-0 w-[3px] rounded-r bg-fg" aria-hidden />}
                                      <Icon className={cn('size-4 shrink-0', active ? 'text-fg' : 'text-dim')} aria-hidden />
                                      <span className="truncate">{f.path.split('/').pop()}</span>
                                    </button>
                                  </li>
                                )
                              })}
                            </ul>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </Panel>
                <Panel className="flex min-h-0 flex-col overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
                    <span className="font-mono text-[0.88rem] text-muted" data-testid="open-file">
                      {current.path}
                    </span>
                    <span className="ml-auto rounded-md border border-line px-2 py-0.5 font-mono text-[0.72rem] text-dim uppercase">read-only</span>
                  </div>
                  <div className="min-h-0 flex-1">
                    <Suspense fallback={<Skeleton className="m-4 h-[calc(100%-2rem)]" />}>
                      <MonacoViewer path={current.path} value={display(current)} />
                    </Suspense>
                  </div>
                </Panel>
              </div>
            </div>
          )
        }}
      </QueryState>
    </div>
  )
}
