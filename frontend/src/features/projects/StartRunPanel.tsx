import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Radar, RefreshCcw, Terminal } from 'lucide-react'
import type { CheckpointKind, Project, Run } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { runPath } from '@/app/paths'
import { useRun } from '@/app/run-context'
import { useAction } from '@/data/useAction'
import { Button } from '@/components/Button'
import { CheckRow } from '@/components/Field'
import { DisabledHint } from '@/components/Overlay'
import { Panel, PanelHeader } from '@/components/Panel'

const CHECKPOINTS: Record<CheckpointKind, string> = { scenarios: 'scenarios', scripts: 'scripts', tickets: 'Jira tickets', fixes: 'fixes' }

/**
 * Start a full investigation (all agents) or rerun the saved suite as a regression run
 * (US-09), compared with the run it came from. POST /api/runs {project, auto, from?}.
 */
export function StartRunPanel({ project, runs }: { project: Project; runs: Run[] }) {
  const { demo, source, controls } = useDemoMode()
  const { resetStream } = useRun()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { run: act, pending } = useAction()
  const [auto, setAuto] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const base = runs.find((r) => r.status === 'completed')
  const running = runs.some((r) => r.status === 'running')
  const demoBlocked = demo && (project.summaryOnly || !controls?.isSampleApp(project.appUrl))
  const blockReason = demoBlocked ? 'Demo mode replays only the bundled Brightpath sample app.' : running ? 'A run is already in progress for this project.' : undefined
  const pauses = (Object.keys(project.checkpoints) as CheckpointKind[]).filter((k) => project.checkpoints[k])

  const start = async (from?: string) => {
    const r = await act({
      action: () => source.startRun({ projectId: project.id, auto: from ? true : auto, from }),
      success: from ? `Regression rerun started (vs ${from})` : demo ? 'Investigation started (demo replay)' : 'Investigation started',
    })
    if (r) {
      void qc.invalidateQueries({ queryKey: [source.mode, 'runs'] })
      resetStream()
      if (mounted.current) navigate(runPath(r.id))
    }
  }

  const startBtn = (
    <Button variant="primary" size="lg" className="w-full" onClick={() => void start()} loading={pending} disabled={!!blockReason}>
      <Radar /> Start investigation
    </Button>
  )
  const rerunBtn = (
    <Button size="lg" className="w-full" onClick={() => base && void start(base.id)} disabled={!base || !!blockReason || pending} data-testid="rerun-regression">
      <RefreshCcw /> Rerun regression{base ? ` vs ${base.id}` : ''}
    </Button>
  )

  return (
    <div className="grid grid-cols-1 gap-5 min-[1100px]:grid-cols-2" id="regression">
      <Panel data-testid="start-investigation">
        <PanelHeader eyebrow="All agents" title="New investigation" />
        <div className="space-y-4 p-5">
          <p className="text-[0.92rem] text-muted">
            Reads the requirements, explores the app, writes scenarios and Playwright tests, runs them, analyses every failure and raises tickets.
          </p>
          <CheckRow
            checked={auto}
            onChange={setAuto}
            testId="autopilot"
            title="Autopilot"
            description={
              auto
                ? 'Runs end to end without stopping at checkpoints.'
                : pauses.length
                  ? `Approval mode: pauses for your approval at ${pauses.map((k) => CHECKPOINTS[k]).join(', ')}.`
                  : 'This project has no checkpoints, so it runs end to end.'
            }
          />
          {blockReason ? <DisabledHint reason={blockReason}>{startBtn}</DisabledHint> : startBtn}
        </div>
      </Panel>
      <Panel data-testid="regression-panel">
        <PanelHeader eyebrow="Saved suite" title="Regression" />
        <div className="space-y-4 p-5">
          <p className="text-[0.92rem] text-muted">
            Reruns the saved tests without exploring or generating again (no model calls for that), then compares with the previous run: new failures, fixed, still failing and flaky.
          </p>
          {!base || blockReason ? <DisabledHint reason={blockReason ?? 'Needs a completed run with a saved suite first.'}>{rerunBtn}</DisabledHint> : rerunBtn}
          <CiSnippet projectId={project.id} />
        </div>
      </Panel>
    </div>
  )
}

/** US-09: CI can rerun the suite. The command is the spec's POST /api/runs. */
function CiSnippet({ projectId }: { projectId: string }) {
  const [copied, setCopied] = useState(false)
  const cmd = `curl -X POST "$QA_API_URL/api/runs" -H "Content-Type: application/json" -b "$QA_COOKIE" -d '{"project":"${projectId}","auto":true,"from":"executor"}'`
  return (
    <div className="well p-3" data-testid="ci-snippet">
      <p className="mb-1.5 flex items-center gap-2 text-[0.82rem] font-medium">
        <Terminal className="size-4 text-dim" aria-hidden /> From CI
        <button
          type="button"
          className="ml-auto flex items-center gap-1 rounded-md px-2 py-0.5 text-[0.8rem] text-muted hover:bg-hover hover:text-fg"
          onClick={() => void navigator.clipboard?.writeText(cmd).then(() => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1500)
          })}
        >
          {copied ? <Check className="size-3.5 text-v-pass" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}
        </button>
      </p>
      <code className="block font-mono text-[0.75rem] break-all text-muted">{cmd}</code>
      <p className="mt-1.5 text-[0.75rem] text-dim">Reruns the latest suite. QA_COOKIE is the qa_session=… cookie from POST /api/auth/login; there is no separate CI token yet.</p>
    </div>
  )
}
