import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { NEW_PROJECT, casePath, projectPath, runPath } from '@/app/paths'
import { isTypingTarget } from '@/app/present-mode'
import { useRun } from '@/app/run-context'
import { useAnalysis, useTickets } from '@/data/queries'
import { cn } from '@/lib/cn'

const CASE_STEPS = ['Case file', 'Ticket', 'Self-heal']

/**
 * Demo-order stepper shown in Presentation mode. Follows the hackathon's 7-minute demo script:
 * create a project › watch the agents › map › scenarios › code › results › the two failures
 * (ticket and self-heal) › rerun regression.
 */
export function PresentStepper() {
  const { projectId, projectRuns, runId } = useRun()
  const exploreId = projectRuns.find((r) => !r.from)?.id ?? runId
  const regressionId = projectRuns.find((r) => r.from)?.id
  const analysis = useAnalysis(exploreId)
  const tickets = useTickets(exploreId)
  const navigate = useNavigate()
  const { pathname, search, hash } = useLocation()

  const defect = analysis.data?.find((a) => a.category === 'backend_defect')?.scenarioId ?? analysis.data?.[0]?.scenarioId
  const script = analysis.data?.find((a) => a.category === 'script_issue')?.scenarioId
  const ticketCase = tickets.data?.[0]?.scenarioId ?? defect
  // These links point at a case, so they stay disabled until it is known (otherwise they open the wrong page).
  const loading = analysis.isLoading || tickets.isLoading
  const onRun = (id: string | undefined, p: string) => !!id && p.startsWith(`/runs/${id}`)

  const steps = [
    {
      label: 'Project',
      href: projectId ? projectPath(projectId) : NEW_PROJECT,
      match: () => pathname === NEW_PROJECT || (/^\/projects\/[^/]+(\/settings)?$/.test(pathname) && hash !== '#regression') || pathname === '/projects',
    },
    { label: 'Agents', href: runPath(exploreId), match: () => /^\/runs\/[^/]+$/.test(pathname) && !onRun(regressionId, pathname) },
    { label: 'Map', href: runPath(exploreId, 'map'), match: () => pathname.endsWith('/map') },
    { label: 'Scenarios', href: runPath(exploreId, 'scenarios'), match: () => pathname.endsWith('/scenarios') },
    { label: 'Code', href: runPath(exploreId, 'code'), match: () => pathname.endsWith('/code') },
    { label: 'Results', href: runPath(exploreId, 'results'), match: () => pathname.endsWith('/results') && !onRun(regressionId, pathname) },
    {
      label: 'Case file',
      href: defect ? casePath(exploreId, defect) : runPath(exploreId, 'cases'),
      match: () => pathname.includes('/cases') && !search.includes('ticket=1') && !search.includes('heal=1'),
    },
    { label: 'Ticket', href: ticketCase ? casePath(exploreId, ticketCase, 'ticket') : runPath(exploreId, 'cases'), match: () => search.includes('ticket=1') },
    { label: 'Self-heal', href: script ? casePath(exploreId, script, 'heal') : runPath(exploreId, 'cases'), match: () => search.includes('heal=1') },
    {
      label: 'Regression',
      href: regressionId ? runPath(regressionId, 'results') : projectId ? `${projectPath(projectId)}#regression` : NEW_PROJECT,
      match: () => hash === '#regression' || onRun(regressionId, pathname),
    },
  ]
  const current = steps.findIndex((s) => s.match())

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLElement && e.target.closest('.react-flow')) return
      if (e.key === 'ArrowRight' && current < steps.length - 1) navigate(steps[current + 1].href)
      if (e.key === 'ArrowLeft' && current > 0) navigate(steps[current - 1].href)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-6 py-3 shadow-[var(--shadow-pop)] backdrop-blur"
      aria-label="Presentation steps"
      data-testid="present-stepper"
    >
      <div className="mx-auto flex max-w-[92rem] items-center gap-3">
        <button
          type="button"
          className="rounded-lg p-2 text-muted hover:bg-raised hover:text-fg disabled:opacity-30"
          disabled={current <= 0}
          onClick={() => navigate(steps[current - 1].href)}
          aria-label="Previous step"
        >
          <ChevronLeft className="size-5" />
        </button>
        <ol className="flex flex-1 items-center">
          {steps.map((s, i) => {
            const done = current > i
            const active = current === i
            return (
              <li key={s.label} className="flex flex-1 items-center last:flex-none">
                <button
                  type="button"
                  disabled={loading && CASE_STEPS.includes(s.label)}
                  onClick={() => navigate(s.href)}
                  aria-current={active ? 'step' : undefined}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-1.5 py-1 text-[0.88rem] whitespace-nowrap',
                    active ? 'font-semibold text-fg' : done ? 'text-fg' : 'text-dim hover:text-muted',
                  )}
                >
                  <span
                    className={cn(
                      'tnum flex size-7 items-center justify-center rounded-full border font-mono text-[0.78rem]',
                      active ? 'border-fg bg-fg text-white' : done ? 'border-fg/40 bg-raised' : 'border-line-strong',
                    )}
                  >
                    {i + 1}
                  </span>
                  {s.label}
                </button>
                {i < steps.length - 1 && <span className={cn('mx-1.5 h-px flex-1', done ? 'bg-fg/40' : 'bg-line-strong')} aria-hidden />}
              </li>
            )
          })}
        </ol>
        <button
          type="button"
          className="rounded-lg p-2 text-muted hover:bg-raised hover:text-fg disabled:opacity-30"
          disabled={current >= steps.length - 1}
          onClick={() => navigate(steps[current + 1].href)}
          aria-label="Next step"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
    </nav>
  )
}
