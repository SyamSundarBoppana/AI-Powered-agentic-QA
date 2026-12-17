import { Suspense, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { FlaskConical } from 'lucide-react'
import { useDemoMode } from '@/app/demo-mode'
import { usePresentMode } from '@/app/present-mode'
import { RunProvider } from '@/app/run-context'
import { SkeletonPanel } from '@/components/States'
import { cn } from '@/lib/cn'
import { CommandPalette } from './CommandPalette'
import { Header } from './Header'
import { PresentStepper } from './PresentStepper'
import { Sidebar } from './Sidebar'

function DemoBanner() {
  return (
    <div
      className="flex items-center justify-center gap-2 border-b border-signal/30 bg-signal-soft px-4 py-1.5 text-[0.82rem] text-signal"
      role="status"
      data-testid="demo-banner"
    >
      <FlaskConical className="size-4" aria-hidden />
      <span className="font-mono tracking-[0.12em] uppercase">Demo mode</span>
      <span className="text-signal">· sample data replayed in this tab · nothing is sent to a backend, Jira or Git</span>
    </div>
  )
}

export function AppShell() {
  const { demo } = useDemoMode()
  const { present } = usePresentMode()
  const [palette, setPalette] = useState(false)

  return (
    <RunProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-lg focus:bg-fg focus:px-3 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <div className="flex min-h-screen">
        {!present && <Sidebar />}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="sticky top-0 z-30">
            {demo && <DemoBanner />}
            <Header onOpenPalette={() => setPalette(true)} />
          </div>
          <main id="main" className={cn('mx-auto w-full max-w-[1760px] flex-1 px-8 py-7', present && 'pb-28')}>
            <Suspense fallback={<SkeletonPanel rows={6} />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
      {present && <PresentStepper />}
      <CommandPalette open={palette} onOpenChange={setPalette} />
    </RunProvider>
  )
}

