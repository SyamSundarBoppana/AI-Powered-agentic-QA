import { memo } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { motion } from 'framer-motion'
import { FormInput, Monitor } from 'lucide-react'
import type { ApiCallRef, Screen } from '@/types'
import { cn } from '@/lib/cn'
import { NODE_W } from './layout'

export type ScreenNodeData = {
  screen: Screen
  apis: ApiCallRef[]
  /** part of the highlighted journey */
  highlighted: boolean
  /** another journey is highlighted and this screen isn't in it */
  dimmed: boolean
  /** most recently discovered during a live run */
  fresh: boolean
  step?: number
  /** open in the details panel */
  selected?: boolean
}
export type ScreenFlowNode = Node<ScreenNodeData, 'screen'>

const methodCls: Record<string, string> = {
  GET: 'text-v-env',
  POST: 'text-v-pass',
  PUT: 'text-v-frontend',
  PATCH: 'text-v-frontend',
  DELETE: 'text-v-backend',
}

export const ScreenNode = memo(function ScreenNode({ data }: NodeProps<ScreenFlowNode>) {
  const { screen, apis, highlighted, dimmed, fresh, step, selected } = data
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.7, y: 12 }}
      animate={{ opacity: dimmed ? 0.28 : 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      style={{ width: NODE_W }}
      className={cn(
        'relative rounded-[14px] border bg-surface p-3.5 text-left transition-[border-color,box-shadow] duration-300',
        highlighted ? 'border-signal shadow-[0_0_28px_rgb(245_158_11/0.35)]' : 'border-line-strong',
        selected && 'cursor-default ring-2 ring-fg ring-offset-2',
        !selected && 'cursor-pointer hover:border-fg/50',
        fresh && !highlighted && 'animate-pulse-signal border-signal',
      )}
      data-testid={`screen-node-${screen.id}`}
      data-highlighted={highlighted}
      data-dimmed={dimmed}
    >
      <Handle type="target" position={Position.Left} className="!size-2 !border-0 !bg-line-strong" />
      <Handle type="source" position={Position.Right} className="!size-2 !border-0 !bg-line-strong" />
      {step != null && (
        <span className="tnum absolute -top-3 -left-3 flex size-7 items-center justify-center rounded-full bg-signal font-mono text-[0.8rem] font-bold text-white">{step}</span>
      )}
      <div className="flex items-center gap-2">
        <Monitor className={cn('size-4 shrink-0', highlighted ? 'text-signal' : 'text-dim')} aria-hidden />
        <p className="truncate font-display text-[1.05rem] font-semibold">{screen.title}</p>
      </div>
      <p className="mt-1 truncate font-mono text-[0.8rem] text-muted">{screen.path}</p>
      <p className="mt-2 flex items-center gap-1.5 text-[0.78rem] text-dim">
        <FormInput className="size-3.5" aria-hidden />
        {screen.forms} {screen.forms === 1 ? 'form' : 'forms'} · {screen.fields} {screen.fields === 1 ? 'field' : 'fields'}
      </p>
      {apis.length > 0 && (
        <ul className="mt-2.5 space-y-1 border-t border-line pt-2.5" aria-label="API calls">
          {apis.slice(0, 4).map((a) => (
            <li key={a.id} className="flex items-center gap-1.5 rounded-md bg-ink px-2 py-0.5 font-mono text-[0.72rem]">
              <span className={cn('font-semibold', methodCls[a.method] ?? 'text-muted')}>{a.method}</span>
              <span className="truncate text-muted">{a.path}</span>
              {a.status != null && a.status >= 400 && <span className="ml-auto text-v-backend">{a.status}</span>}
            </li>
          ))}
        </ul>
      )}
    </motion.div>
  )
})
