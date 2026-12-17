import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ChevronRight, Compass, Monitor, Route, Timer, TriangleAlert, X } from 'lucide-react'
import { useRun } from '@/app/run-context'
import { useAppMap } from '@/data/queries'
import { Button } from '@/components/Button'
import { PageHeader } from '@/components/PageHeader'
import { Panel, PanelHeader } from '@/components/Panel'
import { EmptyState, QueryState, Skeleton } from '@/components/States'
import { AppMapGraph } from '@/features/map/AppMapGraph'
import { ScreenDetails } from '@/features/map/ScreenDetails'
import { cn } from '@/lib/cn'

export default function AppMapPage() {
  const { runId } = useParams()
  const { run, pipeline, project } = useRun()
  const map = useAppMap(runId)
  const [journeyId, setJourneyId] = useState<string | null>(null)
  const [screenId, setScreenId] = useState<string>()
  const exploring = pipeline.find((a) => a.agent === 'explorer')?.state === 'running'

  return (
    <div>
      <PageHeader
        eyebrow={`App map · ${runId}`}
        title="What the Explorer found"
        description="Every screen the agent reached, how they connect, and the API calls each one makes. Pick a journey to trace it, or a screen to see its fields."
        actions={
          exploring && (
            <span className="flex items-center gap-2 rounded-full border border-signal/50 bg-signal-soft px-3 py-1 text-[0.85rem] text-signal" role="status">
              <Compass className="size-4 animate-spin [animation-duration:3s]" /> Exploring…
            </span>
          )
        }
      />
      <QueryState
        query={map}
        loading={
          <div className="grid grid-cols-[minmax(0,1fr)_22rem] gap-5">
            <Skeleton className="h-[calc(100vh-17rem)] min-h-[32rem] rounded-[14px]" />
            <Skeleton className="h-96 rounded-[14px]" />
          </div>
        }
        isEmpty={(m) => m.screens.length === 0}
        empty={
          <Panel>
            <EmptyState icon={<Compass />} title={run?.status === 'running' ? 'Explorer is warming up' : 'No screens discovered'}>
              {run?.status === 'running' ? 'Screens appear here the moment the Explorer reaches them.' : 'This run has no app map yet.'}
            </EmptyState>
          </Panel>
        }
      >
        {(m) => {
          const journey = m.journeys.find((j) => j.id === journeyId)
          const freshId = exploring ? m.screens[m.screens.length - 1]?.id : undefined
          return (
            <div className="grid grid-cols-1 items-start gap-5 min-[1500px]:grid-cols-[minmax(0,1fr)_22rem] min-[1800px]:grid-cols-[minmax(0,1fr)_24rem]">
              <Panel className="relative h-[calc(100vh-17rem)] min-h-[30rem] overflow-hidden" data-testid="app-map">
                <div className="absolute top-4 left-4 z-10 flex gap-2 font-mono text-[0.78rem]">
                  <span className="rounded-md border border-line bg-surface/95 px-2.5 py-1">
                    <b className="tnum text-fg">{m.screens.length}</b> <span className="text-dim">screens</span>
                  </span>
                  <span className="rounded-md border border-line bg-surface/95 px-2.5 py-1">
                    <b className="tnum text-fg">{m.apiCalls.length}</b> <span className="text-dim">API calls</span>
                  </span>
                  {project && (
                    <span className="flex items-center gap-1.5 rounded-md border border-line bg-surface/95 px-2.5 py-1" title="Exploration stops at the project's time limit and maps what it found" data-testid="time-limit">
                      <Timer className="size-3.5 text-dim" aria-hidden />
                      <span className="text-dim">limit</span> <b className="tnum text-fg">{project.timeLimitMin} min</b>
                    </span>
                  )}
                </div>
                <AppMapGraph map={m} journey={journey} freshId={freshId} selectedId={screenId} onSelect={(id) => setScreenId(id === screenId ? undefined : id)} />
              </Panel>

              <div className="grid grid-cols-[minmax(0,1fr)] gap-5 max-[1499px]:grid-cols-[repeat(2,minmax(0,1fr))]">
                {screenId && <ScreenDetails map={m} screenId={screenId} onClose={() => setScreenId(undefined)} />}
                {!screenId && (
                  <Panel>
                    <PanelHeader eyebrow="Discovered" title="Screens" />
                    <ul className="max-h-64 space-y-0.5 overflow-y-auto p-2 scroll-thin" data-testid="screen-list">
                      {m.screens.map((sc) => (
                        <li key={sc.id}>
                          <button
                            type="button"
                            onClick={() => setScreenId(sc.id)}
                            className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left hover:bg-raised"
                            data-testid={`screen-${sc.id}`}
                          >
                            <Monitor className="size-4 shrink-0 text-dim" aria-hidden />
                            <span className="min-w-0 flex-1 truncate font-medium">{sc.title}</span>
                            <span className="truncate font-mono text-[0.78rem] text-dim">{sc.path}</span>
                            <ChevronRight className="size-4 shrink-0 text-dim" aria-hidden />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
                <Panel>
                  <PanelHeader
                    eyebrow="Discovered"
                    title="Journeys"
                    actions={
                      journey && (
                        <Button size="sm" variant="ghost" onClick={() => setJourneyId(null)}>
                          <X /> Clear
                        </Button>
                      )
                    }
                  />
                  {m.journeys.length === 0 ? (
                    <p className="px-5 py-4 text-muted">No journeys identified yet.</p>
                  ) : (
                    <ul className="space-y-2 p-3">
                      {m.journeys.map((j) => {
                        const active = j.id === journeyId
                        return (
                          <li key={j.id}>
                            <button
                              type="button"
                              onClick={() => setJourneyId(active ? null : j.id)}
                              aria-pressed={active}
                              className={cn(
                                'w-full rounded-[12px] border p-3.5 text-left transition-colors',
                                active ? 'border-signal bg-signal-soft' : 'border-line bg-raised hover:border-line-strong',
                              )}
                              data-testid={`journey-${j.id}`}
                            >
                              <span className="flex items-center gap-2 font-semibold">
                                <Route className={cn('size-4 shrink-0', active ? 'text-signal' : 'text-dim')} aria-hidden /> {j.name}
                              </span>
                              <span className="mt-2 flex flex-wrap items-center gap-1 text-[0.85rem] text-muted">
                                {j.screenIds.map((id, i) => (
                                  <span key={id} className="flex items-center gap-1">
                                    {i > 0 && <ChevronRight className="size-3.5 text-dim" aria-hidden />}
                                    {m.screens.find((s) => s.id === id)?.title ?? id}
                                  </span>
                                ))}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </Panel>

                <Panel>
                  <PanelHeader eyebrow="Requirements" title="Not found in the app" />
                  {m.notFound.length === 0 ? (
                    <p className="px-5 py-4 text-muted">Every requirement mapped to a screen.</p>
                  ) : (
                    <ul className="space-y-2 p-3" data-testid="not-found">
                      {m.notFound.map((n) => (
                        <li key={n.requirementId} className="flex gap-3 rounded-[12px] border border-v-frontend/30 bg-v-frontend/5 p-3.5">
                          <TriangleAlert className="mt-0.5 size-4.5 shrink-0 text-v-frontend" aria-label="Warning" />
                          <div>
                            <p className="font-medium">
                              <span className="font-mono text-muted">{n.requirementId}</span> {n.title}
                            </p>
                            {n.reason && <p className="mt-0.5 text-[0.85rem] text-muted">{n.reason}</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>
            </div>
          )
        }}
      </QueryState>
    </div>
  )
}
