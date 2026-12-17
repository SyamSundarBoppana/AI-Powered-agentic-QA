import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

/** Presentation mode: hides the sidebar, +15% type, guided stepper. Toggle with P. */
const Ctx = createContext<{ present: boolean; togglePresent: () => void }>({ present: false, togglePresent: () => {} })

export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || !!t.closest('.monaco-editor, [role="dialog"]')
}

export function PresentModeProvider({ children }: { children: ReactNode }) {
  const [present, setPresent] = useState(false)
  const togglePresent = useCallback(() => setPresent((p) => !p), [])

  useEffect(() => {
    document.documentElement.dataset.present = String(present)
  }, [present])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'p' || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      e.preventDefault()
      togglePresent()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [togglePresent])

  const value = useMemo(() => ({ present, togglePresent }), [present, togglePresent])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const usePresentMode = () => useContext(Ctx)
