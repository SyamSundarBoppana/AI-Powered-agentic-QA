import { Ban, FormInput, Monitor, Network, X } from 'lucide-react'
import type { AppMap } from '@/types'
import { Button } from '@/components/Button'
import { Label, Panel, PanelHeader } from '@/components/Panel'
import { maskUrl } from '@/utils/mask'

const methodCls: Record<string, string> = {
  GET: 'text-v-env',
  POST: 'text-v-pass',
  PUT: 'text-v-frontend',
  PATCH: 'text-v-frontend',
  DELETE: 'text-v-backend',
}

/** US-02 AC1/AC3: what the Explorer recorded for one screen, including what it deliberately did not do. */
export function ScreenDetails({ map, screenId, onClose }: { map: AppMap; screenId: string; onClose: () => void }) {
  const s = map.screens.find((x) => x.id === screenId)
  if (!s) return null
  const apis = map.apiCalls.filter((c) => c.screenId === s.id)
  const links = s.linksTo.map((id) => map.screens.find((x) => x.id === id)?.title ?? id)
  return (
    <Panel data-testid="screen-details">
      <PanelHeader
        eyebrow="Screen"
        title={
          <span className="flex items-center gap-2">
            <Monitor className="size-4.5 text-dim" aria-hidden /> {s.title}
          </span>
        }
        actions={
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Close screen details">
            <X />
          </Button>
        }
      />
      <div className="space-y-4 p-5">
        <p className="font-mono text-[0.9rem] text-muted">{maskUrl(s.path)}</p>
        <div>
          <Label className="mb-1.5 flex items-center gap-1.5">
            <FormInput className="size-3.5" aria-hidden /> Fields · <span className="tnum">{s.fields}</span> in <span className="tnum">{s.forms}</span> {s.forms === 1 ? 'form' : 'forms'}
          </Label>
          {s.fieldNames?.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {s.fieldNames.map((f) => (
                <li key={f} className="rounded-md border border-line bg-raised px-2 py-0.5 text-[0.85rem]">
                  {f}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.88rem] text-dim">{s.fields ? 'Field names not recorded.' : 'No input fields on this screen.'}</p>
          )}
        </div>
        <div>
          <Label className="mb-1.5 flex items-center gap-1.5">
            <Network className="size-3.5" aria-hidden /> API calls · <span className="tnum">{apis.length}</span>
          </Label>
          {apis.length ? (
            <ul className="space-y-1 font-mono text-[0.84rem]">
              {apis.map((c) => (
                <li key={c.id} className="flex items-center gap-2">
                  <span className={`w-14 shrink-0 font-semibold ${methodCls[c.method] ?? 'text-muted'}`}>{c.method}</span>
                  <span className="min-w-0 truncate">{maskUrl(c.path)}</span>
                  {c.status != null && <span className={`ml-auto tnum ${c.status >= 500 ? 'text-v-backend' : c.status >= 400 ? 'text-v-frontend' : 'text-dim'}`}>{c.status}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.88rem] text-dim">No API calls seen from this screen.</p>
          )}
        </div>
        {s.skipped && s.skipped.length > 0 && (
          <div data-testid="skipped-actions">
            <Label className="mb-1.5 flex items-center gap-1.5">
              <Ban className="size-3.5" aria-hidden /> Not clicked (blocked or out of scope)
            </Label>
            <ul className="space-y-1">
              {s.skipped.map((a) => (
                <li key={a} className="flex items-center gap-2 rounded-md border border-v-backend/25 bg-v-backend/5 px-2.5 py-1 text-[0.88rem]">
                  <Ban className="size-3.5 shrink-0 text-v-backend" aria-hidden /> {a}
                </li>
              ))}
            </ul>
          </div>
        )}
        {links.length > 0 && (
          <p className="text-[0.85rem] text-muted">
            Leads to: <span className="text-fg">{links.join(', ')}</span>
          </p>
        )}
      </div>
    </Panel>
  )
}
