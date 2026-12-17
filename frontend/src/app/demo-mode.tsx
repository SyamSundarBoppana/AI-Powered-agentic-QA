import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { DataSource } from '@/data/source'
import { liveSource } from '@/data/liveSource'
import { demoControls, demoSource } from '@/demo/source'
import { demoEngine } from '@/demo/engine'

/**
 * Demo mode replays bundled sample data and a scripted event stream, so the demo
 * works without a backend. Off by default; turned on by the header toggle or ?demo=1.
 * Only the on/off flag is stored (localStorage, a UI flag).
 */
const KEY = 'qa.demoMode'

function initialDemo(): boolean {
  const p = new URLSearchParams(window.location.search).get('demo')
  if (p === '1' || p === 'true') return true
  if (p === '0' || p === 'false') return false
  return window.localStorage.getItem(KEY) === '1'
}

interface DemoCtx {
  demo: boolean
  setDemo: (v: boolean) => void
  source: DataSource
  /** Demo-only helpers (reset the story, wizard defaults). Undefined in live mode. */
  controls?: typeof demoControls
}

const Ctx = createContext<DemoCtx>({ demo: false, setDemo: () => {}, source: liveSource })

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const [demo, setDemoState] = useState(initialDemo)
  const qc = useQueryClient()

  const setDemo = useCallback((v: boolean) => {
    setDemoState(v)
    window.localStorage.setItem(KEY, v ? '1' : '0')
    const url = new URL(window.location.href)
    if (url.searchParams.has('demo')) {
      url.searchParams.set('demo', v ? '1' : '0')
      window.history.replaceState(window.history.state, '', url)
    }
  }, [])

  useEffect(() => {
    window.localStorage.setItem(KEY, demo ? '1' : '0')
    if (!demo) return
    return demoEngine.subscribe(() => void qc.invalidateQueries({ queryKey: ['demo'] }))
  }, [demo, qc])

  const value = useMemo(() => ({ demo, setDemo, source: demo ? demoSource : liveSource, controls: demo ? demoControls : undefined }), [demo, setDemo])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useDemoMode = () => useContext(Ctx)
