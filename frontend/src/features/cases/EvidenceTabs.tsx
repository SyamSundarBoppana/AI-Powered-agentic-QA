import { Fragment, useState, type WheelEvent } from 'react'
import { Download, Film, Image as ImageIcon, Network, SquareTerminal, Waypoints, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react'
import type { TestResult } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { evidenceUrl } from '@/services/api'
import { Button, buttonClass } from '@/components/Button'
import { Dialog, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/Overlay'
import { EmptyState } from '@/components/States'
import { maskSensitive, maskUrl } from '@/utils/mask'
import { formatDuration } from '@/utils/format'
import { cn } from '@/lib/cn'
import { statusTone } from './EvidenceTimeline'

function ZoomableScreenshot({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false)
  const [scale, setScale] = useState(1)
  const clamp = (v: number) => Math.min(4, Math.max(1, Math.round(v * 4) / 4))
  const onWheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    setScale((s) => clamp(s - e.deltaY / 400))
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative block w-full overflow-hidden rounded-xl border border-line bg-ink"
        aria-label="Open screenshot full size"
      >
        <img src={src} alt={alt} className="max-h-[28rem] w-full object-contain object-top" />
        <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface/95 px-2.5 py-1.5 text-[0.82rem] text-muted group-hover:text-fg">
          <Maximize2 className="size-4" /> Zoom
        </span>
      </button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v)
          setScale(1)
        }}
        title="Screenshot"
        description="Ctrl + scroll or the buttons to zoom"
        className="w-[min(95vw,90rem)]"
        footer={
          <>
            <Button size="sm" onClick={() => setScale((s) => clamp(s - 0.5))} aria-label="Zoom out" disabled={scale <= 1}>
              <ZoomOut />
            </Button>
            <span className="tnum w-14 text-center font-mono text-[0.9rem]">{Math.round(scale * 100)}%</span>
            <Button size="sm" onClick={() => setScale((s) => clamp(s + 0.5))} aria-label="Zoom in" disabled={scale >= 4}>
              <ZoomIn />
            </Button>
          </>
        }
      >
        <div className="scroll-thin max-h-[70vh] overflow-auto rounded-lg bg-ink" onWheel={onWheel} data-testid="screenshot-zoom">
          <img src={src} alt={alt} style={{ width: `${scale * 100}%` }} className="max-w-none transition-[width] duration-200" />
        </div>
      </Dialog>
    </>
  )
}

function NetworkTable({ results }: { results: TestResult[] }) {
  const rows = results.flatMap((r) => (r.evidence.network ?? []).map((n) => ({ ...n, layer: r.layer })))
  const [openRow, setOpenRow] = useState<number | null>(null)
  if (!rows.length) return <EmptyState title="No network entries" icon={<Network />} />
  return (
    <table className="w-full text-left text-[0.88rem]" data-testid="har-table">
      <thead className="font-mono text-[0.7rem] tracking-[0.12em] text-dim uppercase">
        <tr className="border-b border-line">
          <th className="px-3 py-2 font-normal">Layer</th>
          <th className="px-3 py-2 font-normal">Method</th>
          <th className="px-3 py-2 font-normal">URL</th>
          <th className="px-3 py-2 font-normal">Status</th>
          <th className="px-3 py-2 text-right font-normal">Time</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {rows.map((r, i) => (
          <Fragment key={i}>
            <tr
              className={cn('cursor-pointer border-b border-line hover:bg-raised', r.correlationId && 'bg-signal-soft/40')}
              onClick={() => setOpenRow(openRow === i ? null : i)}
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setOpenRow(openRow === i ? null : i)}
              aria-expanded={openRow === i}
            >
              <td className="px-3 py-2 text-dim uppercase">{r.layer}</td>
              <td className="px-3 py-2">{r.method}</td>
              <td className="max-w-0 truncate px-3 py-2 text-muted" title={maskUrl(r.url)}>
                {maskUrl(r.url)}
              </td>
              <td className="px-3 py-2">
                <span className={cn('rounded border px-1.5 py-0.5 text-[0.8rem]', statusTone(r.status))}>{r.status}</span>
              </td>
              <td className="tnum px-3 py-2 text-right text-dim">{formatDuration(r.durationMs)}</td>
            </tr>
            {openRow === i && (
              <tr className="border-b border-line bg-ink">
                <td colSpan={5} className="space-y-2 px-3 py-3">
                  {r.correlationId && <p className="text-[0.8rem] font-medium text-fg">correlation id {r.correlationId}</p>}
                  <p className="text-[0.75rem] text-dim uppercase">Request body</p>
                  <pre className="overflow-x-auto text-[0.8rem] whitespace-pre-wrap text-muted">{r.requestBody ? maskSensitive(r.requestBody) : '—'}</pre>
                  <p className="text-[0.75rem] text-dim uppercase">Response body</p>
                  <pre className="overflow-x-auto text-[0.8rem] whitespace-pre-wrap text-muted">{r.responseBody ? maskSensitive(r.responseBody) : '—'}</pre>
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}

const levelCls = { log: 'text-muted', info: 'text-muted', warn: 'text-v-frontend', error: 'text-v-backend' } as const

export function EvidenceTabs({ ui, api }: { ui?: TestResult; api?: TestResult }) {
  const { demo } = useDemoMode()
  const results = [ui, api].filter(Boolean) as TestResult[]
  const har = evidenceUrl(ui?.evidence.har ?? api?.evidence.har)
  const screenshot = evidenceUrl(ui?.evidence.screenshot)
  const video = evidenceUrl(ui?.evidence.video)
  const trace = evidenceUrl(ui?.evidence.trace ?? api?.evidence.trace)
  const consoleLines = results.flatMap((r) => r.evidence.console ?? [])

  return (
    <Tabs defaultValue="screenshot" data-testid="evidence-tabs">
      <TabsList>
        <TabsTrigger value="screenshot">
          <ImageIcon /> Screenshot
        </TabsTrigger>
        <TabsTrigger value="video">
          <Film /> Video
        </TabsTrigger>
        <TabsTrigger value="network">
          <Network /> Network
        </TabsTrigger>
        <TabsTrigger value="console">
          <SquareTerminal /> Console
        </TabsTrigger>
        <TabsTrigger value="trace">
          <Waypoints /> Trace
        </TabsTrigger>
      </TabsList>
      <div className="p-4">
        <TabsContent value="screenshot">
          {screenshot ? <ZoomableScreenshot src={screenshot} alt="Screenshot at the failing step" /> : <EmptyState title="No screenshot captured" icon={<ImageIcon />} />}
        </TabsContent>
        <TabsContent value="video">
          {video ? (
            <video src={video} controls className="w-full rounded-xl border border-line bg-raised" />
          ) : (
            <EmptyState title="No video recorded" icon={<Film />}>
              {demo ? 'The sample data has no video. A real run attaches the Playwright video of the failing test here.' : 'The executor did not attach a video to this case.'}
            </EmptyState>
          )}
        </TabsContent>
        <TabsContent value="network">
          {har && (
            <div className="mb-3 flex items-center gap-3 text-[0.88rem] text-muted">
              <span>Full network log of the failing test (HAR, sensitive values masked)</span>
              <a href={har} download className={buttonClass('secondary', 'sm', 'ml-auto')} data-testid="har-download">
                <Download /> Download HAR{demo ? ' (sample)' : ''}
              </a>
            </div>
          )}
          <NetworkTable results={results} />
        </TabsContent>
        <TabsContent value="console">
          {consoleLines.length ? (
            <pre className="scroll-thin max-h-80 overflow-auto well p-3 font-mono text-[0.84rem] leading-relaxed" data-testid="console-log">
              {consoleLines.map((c, i) => (
                <div key={i} className={cn('flex gap-3', levelCls[c.level])}>
                  <span className="w-12 shrink-0 text-dim uppercase">{c.level}</span>
                  <span className="whitespace-pre-wrap">{maskSensitive(c.text)}</span>
                </div>
              ))}
            </pre>
          ) : (
            <EmptyState title="Console was clean" icon={<SquareTerminal />} />
          )}
        </TabsContent>
        <TabsContent value="trace">
          {trace ? (
            <div className="flex items-center gap-4 rounded-xl border border-line bg-raised p-4">
              <Waypoints className="size-6 text-dim" aria-hidden />
              <div className="flex-1">
                <p className="font-medium">Playwright trace</p>
                <p className="text-[0.88rem] text-muted">
                  Open with <code className="font-mono">npx playwright show-trace trace.zip</code>
                </p>
              </div>
              <a href={trace} download className={buttonClass('secondary', 'sm')}>
                <Download /> Download
              </a>
            </div>
          ) : (
            <EmptyState title="No trace file" icon={<Waypoints />}>
              {demo ? 'The sample data has no trace. A real run attaches the Playwright trace.zip here.' : 'No Playwright trace was attached to this case.'}
            </EmptyState>
          )}
        </TabsContent>
      </div>
    </Tabs>
  )
}
