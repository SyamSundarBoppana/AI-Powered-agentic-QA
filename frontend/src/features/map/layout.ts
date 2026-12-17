import dagre from '@dagrejs/dagre'
import type { AppMap } from '@/types'

export const NODE_W = 236
export const nodeHeight = (apiCount: number) => 118 + Math.min(apiCount, 4) * 26

/** Left-to-right auto layout of screens (nodes) and navigation (edges). */
export function layoutAppMap(map: AppMap): Record<string, { x: number; y: number }> {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'LR', nodesep: 36, ranksep: 64, marginx: 20, marginy: 20 })
  g.setDefaultEdgeLabel(() => ({}))
  const ids = new Set(map.screens.map((s) => s.id))
  for (const s of map.screens) {
    const apis = map.apiCalls.filter((c) => c.screenId === s.id).length
    g.setNode(s.id, { width: NODE_W, height: nodeHeight(apis) })
  }
  for (const s of map.screens) for (const t of s.linksTo) if (ids.has(t)) g.setEdge(s.id, t)
  dagre.layout(g)
  const out: Record<string, { x: number; y: number }> = {}
  for (const s of map.screens) {
    const n = g.node(s.id)
    out[s.id] = { x: n.x - n.width / 2, y: n.y - n.height / 2 }
  }
  return out
}
