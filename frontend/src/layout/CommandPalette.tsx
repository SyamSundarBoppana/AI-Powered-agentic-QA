import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { Dialog as D } from 'radix-ui'
import { FileSearch, FolderKanban, FolderPlus, ListChecks, Search, type LucideProps } from 'lucide-react'
import { NAV, NEW_PROJECT, PROJECTS, casePath, navHref, projectPath, runPath } from '@/app/paths'
import { useRun } from '@/app/run-context'
import { useAnalysis, useProjects, useScenarios } from '@/data/queries'
import { verdictMeta } from '@/components/Verdict'
import { cn } from '@/lib/cn'

interface Item {
  id: string
  group: 'Projects' | 'Screens' | 'Scenarios' | 'Cases'
  label: string
  detail?: string
  href: string
  icon: ComponentType<LucideProps>
}

/** Ctrl+K / ⌘K: jump to any screen, scenario or case. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-fg/25 backdrop-blur-[2px]" />
        <D.Content
          className="fixed top-[14vh] left-1/2 z-50 w-[min(92vw,40rem)] -translate-x-1/2 overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-[var(--shadow-pop)] focus:outline-none"
          aria-describedby={undefined}
          data-testid="command-palette"
        >
          <D.Title className="sr-only">Command palette</D.Title>
          {/* Mounted only while open, so the search resets each time */}
          <PaletteBody close={() => onOpenChange(false)} />
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

function PaletteBody({ close }: { close: () => void }) {
  const navigate = useNavigate()
  const { runId, projectId } = useRun()
  const projects = useProjects()
  const scenarios = useScenarios(runId)
  const analysis = useAnalysis(runId)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  const items = useMemo<Item[]>(() => {
    const proj: Item[] = [
      { id: 'projects', group: 'Projects', label: 'All projects', href: PROJECTS, icon: FolderKanban },
      { id: 'new-project', group: 'Projects', label: 'Add project', detail: 'Set up a new application', href: NEW_PROJECT, icon: FolderPlus },
      ...(projects.data ?? []).map((p) => ({ id: `p-${p.id}`, group: 'Projects' as const, label: p.name, detail: p.appUrl, href: projectPath(p.id), icon: FolderKanban })),
    ]
    const screens: Item[] = NAV.flatMap((n) => {
      const href = navHref(n, projectId, runId)
      return href ? [{ id: `nav-${n.label}`, group: 'Screens' as const, label: n.label, detail: n.hint, href, icon: n.icon }] : []
    })
    const sc: Item[] = (scenarios.data ?? []).map((s) => ({
      id: `sc-${s.id}`,
      group: 'Scenarios',
      label: `${s.id} · ${s.title}`,
      detail: s.requirementId,
      href: runPath(runId, 'scenarios', `#${s.id}`),
      icon: ListChecks,
    }))
    const cases: Item[] = (analysis.data ?? []).map((a) => ({
      id: `case-${a.scenarioId}`,
      group: 'Cases',
      label: `Case ${a.scenarioId} · ${verdictMeta[a.category].label}`,
      detail: `${Math.round(a.confidence * 100)}% confidence`,
      href: casePath(runId, a.scenarioId),
      icon: FileSearch,
    }))
    const all = [...screens, ...sc, ...cases, ...proj]
    const needle = q.trim().toLowerCase()
    return needle ? all.filter((i) => `${i.label} ${i.detail ?? ''}`.toLowerCase().includes(needle)) : all
  }, [q, runId, projectId, projects.data, scenarios.data, analysis.data])

  const go = (i: Item | undefined) => {
    if (!i) return
    close()
    navigate(i.href)
  }

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  let lastGroup = ''
  return (
    <>
          <div className="flex items-center gap-3 border-b border-line px-5">
            <Search className="size-5 text-dim" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setActive(0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setActive((a) => Math.min(a + 1, items.length - 1))
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setActive((a) => Math.max(a - 1, 0))
                } else if (e.key === 'Enter') {
                  e.preventDefault()
                  go(items[active])
                }
              }}
              placeholder="Jump to a project, screen, scenario or case…"
              className="h-14 flex-1 bg-transparent text-[1.05rem] outline-none placeholder:text-dim focus-visible:outline-none"
              role="combobox"
              aria-expanded
              aria-controls="palette-list"
              aria-activedescendant={items[active] ? `pal-${items[active].id}` : undefined}
              aria-label="Search"
            />
          </div>
          <ul id="palette-list" ref={listRef} role="listbox" className="scroll-thin max-h-[52vh] overflow-y-auto p-2">
            {items.length === 0 && <li className="px-4 py-8 text-center text-muted">No matches</li>}
            {items.map((i, idx) => {
              const header = i.group !== lastGroup
              lastGroup = i.group
              const Icon = i.icon
              return (
                <li key={i.id} role="presentation">
                  {header && <p className="px-3 pt-3 pb-1 font-mono text-[0.68rem] tracking-[0.16em] text-dim uppercase">{i.group}</p>}
                  <div
                    id={`pal-${i.id}`}
                    role="option"
                    aria-selected={idx === active}
                    data-active={idx === active}
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => go(i)}
                    className={cn('flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5', idx === active ? 'bg-raised text-fg' : 'text-muted')}
                  >
                    <Icon className={cn('size-4.5 shrink-0', idx === active ? 'text-fg' : 'text-dim')} aria-hidden />
                    <span className="truncate">{i.label}</span>
                    {i.detail && <span className="ml-auto truncate pl-4 text-[0.82rem] text-dim">{i.detail}</span>}
                  </div>
                </li>
              )
            })}
          </ul>
    </>
  )
}
