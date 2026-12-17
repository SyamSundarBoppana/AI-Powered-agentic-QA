import { useEffect, useMemo } from 'react'
import { Background, BackgroundVariant, Controls, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow, type Edge } from '@xyflow/react'
import '@xyflow/react/dist/base.css'
import type { AppMap, Journey } from '@/types'
import { layoutAppMap } from './layout'
import { ScreenNode, type ScreenFlowNode } from './ScreenNode'

const nodeTypes = { screen: ScreenNode }
const AMBER = '#f59e0b'

type GraphProps = { map: AppMap; journey?: Journey; freshId?: string; selectedId?: string; onSelect?: (id: string) => void }

function Graph({ map, journey, freshId, selectedId, onSelect }: GraphProps) {
  const { fitView } = useReactFlow()
  const positions = useMemo(() => layoutAppMap(map), [map])
  const inJourney = useMemo(() => new Set(journey?.screenIds ?? []), [journey])
  const journeyPairs = useMemo(() => {
    const ids = journey?.screenIds ?? []
    return new Set(ids.slice(1).map((id, i) => `${ids[i]}>${id}`))
  }, [journey])

  const nodes: ScreenFlowNode[] = map.screens.map((s) => ({
    id: s.id,
    type: 'screen',
    position: positions[s.id],
    draggable: false,
    data: {
      screen: s,
      apis: map.apiCalls.filter((c) => c.screenId === s.id),
      highlighted: inJourney.has(s.id),
      dimmed: !!journey && !inJourney.has(s.id),
      fresh: s.id === freshId,
      step: journey ? journey.screenIds.indexOf(s.id) + 1 || undefined : undefined,
      selected: s.id === selectedId,
    },
  }))

  const ids = new Set(map.screens.map((s) => s.id))
  const edges: Edge[] = []
  for (const s of map.screens)
    for (const t of s.linksTo) {
      if (!ids.has(t)) continue
      const hot = journeyPairs.has(`${s.id}>${t}`)
      edges.push({
        id: `${s.id}>${t}`,
        source: s.id,
        target: t,
        animated: hot,
        style: { stroke: hot ? AMBER : journey ? 'rgba(16,24,40,0.08)' : 'rgba(16,24,40,0.3)', strokeWidth: hot ? 2.5 : 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color: hot ? AMBER : '#98a2b3', width: 18, height: 18 },
      })
    }
  // Journey hops that aren't plain links (e.g. a redirect) still get drawn.
  for (const pair of journeyPairs) {
    if (edges.some((e) => e.id === pair)) continue
    const [source, target] = pair.split('>')
    if (ids.has(source) && ids.has(target))
      edges.push({ id: pair, source, target, animated: true, style: { stroke: AMBER, strokeWidth: 2.5, strokeDasharray: '6 4' }, markerEnd: { type: MarkerType.ArrowClosed, color: AMBER } })
  }

  // Re-fit once nodes are measured, and whenever new screens appear.
  useEffect(() => {
    const t1 = window.setTimeout(() => void fitView({ padding: '7%' }), 80)
    const t2 = window.setTimeout(() => void fitView({ padding: '7%', duration: 400 }), 450)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [map.screens.length, fitView])

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: '7%' }}
      minZoom={0.3}
      maxZoom={1.6}
      nodesConnectable={false}
      elementsSelectable={false}
      onNodeClick={(_, n) => onSelect?.(n.id)}
      attributionPosition="bottom-left"
      aria-label="App map of discovered screens"
    >
      <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="rgba(16,24,40,0.12)" />
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  )
}

export function AppMapGraph(props: GraphProps) {
  return (
    <ReactFlowProvider>
      <Graph {...props} />
    </ReactFlowProvider>
  )
}
