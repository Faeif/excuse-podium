import {
  Background,
  type Connection,
  Controls,
  type Edge,
  Handle,
  MarkerType,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { memo, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconPlus, IconTrash } from '../../ui/StudioIcons.tsx'

export type EventNodeKind = 'prologue' | 'main' | 'side' | 'ending' | 'side_ending'

export interface StoryGraphNodeItem {
  id: string
  title: string
  subtitle?: string | undefined
  kind: EventNodeKind
  act?: number | undefined
  isOrphan?: boolean | undefined
  position?: { x: number; y: number } | undefined
}

export interface StoryGraphEdgeItem {
  id: string
  from: string
  to: string
  label?: string | undefined
}

interface EventCardData extends Record<string, unknown> {
  title: string
  subtitle: string
  kind: EventNodeKind
  kindLabel: string
  isOrphan: boolean
  orphanLabel: string
  selected: boolean
}

const KIND_ACCENT: Record<EventNodeKind, string> = {
  prologue: 'border-l-marquee',
  main: 'border-l-logic',
  side: 'border-l-saved',
  ending: 'border-l-drama',
  side_ending: 'border-l-chaos',
}

const EventNodeCard = memo(function EventNodeCard({ data }: NodeProps<Node<EventCardData>>) {
  const accent = KIND_ACCENT[data.kind] ?? 'border-l-logic'
  return (
    <div
      className={`group relative w-44 rounded-md border border-l-2 px-2.5 py-2 transition-colors ${accent} ${
        data.selected
          ? 'border-marquee/80 bg-ink-soft shadow-note'
          : 'border-cream/[0.12] bg-ink hover:border-cream/25'
      }`}
    >
      {/* Target drop handle on left edge */}
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2 !border !border-ink !bg-cream/55 transition-transform group-hover:!scale-125 group-hover:!bg-marquee"
      />

      <div className="flex items-center justify-between gap-1.5">
        <span className="text-micro font-medium text-cream/50">{data.kindLabel}</span>
        {data.isOrphan && (
          <span
            title={data.orphanLabel}
            className="rounded-pill bg-onair/20 px-1.5 py-0.2 text-micro font-semibold text-onair"
          >
            !
          </span>
        )}
      </div>
      <p className="mt-0.5 truncate text-caption font-semibold text-cream">{data.title}</p>
      {data.subtitle && <p className="mt-0.5 truncate text-micro text-cream/45">{data.subtitle}</p>}

      {/* Source drag handle on right edge (Frontia-style drag to connect) */}
      <Handle
        type="source"
        position={Position.Right}
        className="!size-2.5 !border !border-ink !bg-marquee opacity-70 transition-all group-hover:!scale-125 group-hover:opacity-100"
      />
    </div>
  )
})

const NODE_TYPES = { eventCard: EventNodeCard }

/** Compute clean deterministic left-to-right BFS column positions when auto-layout is active. */
function computeAutoLayout(
  nodes: readonly StoryGraphNodeItem[],
  edges: readonly StoryGraphEdgeItem[],
  startNodeId?: string,
): Map<string, { x: number; y: number }> {
  const depth = new Map<string, number>()
  const adj = new Map<string, string[]>()
  for (const e of edges) {
    const list = adj.get(e.from) ?? []
    list.push(e.to)
    adj.set(e.from, list)
  }
  const root = startNodeId || nodes[0]?.id
  if (root) {
    const queue: Array<[string, number]> = [[root, 0]]
    depth.set(root, 0)
    while (queue.length > 0) {
      const next = queue.shift()
      if (!next) break
      const [id, d] = next
      for (const to of adj.get(id) ?? []) {
        if (!depth.has(to)) {
          depth.set(to, d + 1)
          queue.push([to, d + 1])
        }
      }
    }
  }

  let maxDepth = 0
  for (const d of depth.values()) maxDepth = Math.max(maxDepth, d)

  const columns = new Map<number, StoryGraphNodeItem[]>()
  for (const node of nodes) {
    const col = depth.get(node.id) ?? maxDepth + 1
    const list = columns.get(col) ?? []
    list.push(node)
    columns.set(col, list)
  }

  const coords = new Map<string, { x: number; y: number }>()
  for (const [col, colNodes] of columns.entries()) {
    colNodes.forEach((n, rowIdx) => {
      coords.set(n.id, { x: col * 260 + 24, y: rowIdx * 116 + 24 })
    })
  }
  return coords
}

interface StoryFlowGraphProps {
  nodes: readonly StoryGraphNodeItem[]
  edges: readonly StoryGraphEdgeItem[]
  startNodeId?: string | undefined
  selectedId: string
  onSelect: (id: string) => void
  onAddNode: (kind: EventNodeKind) => void
  onConnectEdge: (from: string, to: string) => void
  onDeleteEdge: (from: string, to: string) => void
  onMoveNode?: ((id: string, pos: { x: number; y: number }) => void) | undefined
}

function StoryFlowGraphInner({
  nodes,
  edges,
  startNodeId,
  selectedId,
  onSelect,
  onAddNode,
  onConnectEdge,
  onDeleteEdge,
  onMoveNode,
}: StoryFlowGraphProps) {
  const { t } = useTranslation('studio')
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph')
  const [layoutMode, setLayoutMode] = useState<'auto' | 'manual'>('auto')
  const [dragPositions, setDragPositions] = useState<Record<string, { x: number; y: number }>>({})
  const [showAddMenu, setShowAddMenu] = useState(false)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)

  const kindLabelOf = useCallback(
    (kind: EventNodeKind): string => {
      switch (kind) {
        case 'prologue':
          return t('v6.nodeKindPrologue')
        case 'side':
          return t('v6.nodeKindSide')
        case 'ending':
          return t('v6.nodeKindEndingMain')
        case 'side_ending':
          return t('v6.nodeKindEndingSide')
        default:
          return t('v6.nodeKindMain')
      }
    },
    [t],
  )

  const autoPositions = useMemo(
    () => computeAutoLayout(nodes, edges, startNodeId),
    [nodes, edges, startNodeId],
  )

  const incomingSet = useMemo(() => {
    const s = new Set<string>()
    for (const e of edges) s.add(e.to)
    return s
  }, [edges])

  const rfNodes: Node<EventCardData>[] = useMemo(
    () =>
      nodes.map((n) => {
        const autoPos = autoPositions.get(n.id) ?? { x: 24, y: 24 }
        const livePos = dragPositions[n.id]
        const pos =
          layoutMode === 'manual' ? (livePos ?? n.position ?? autoPos) : (livePos ?? autoPos)
        const isRoot = n.id === (startNodeId || nodes[0]?.id)
        const isOrphan = !isRoot && !incomingSet.has(n.id)
        return {
          id: n.id,
          type: 'eventCard',
          position: pos,
          draggable: true,
          data: {
            title: n.title,
            subtitle: n.subtitle ?? '',
            kind: n.kind,
            kindLabel: kindLabelOf(n.kind),
            isOrphan,
            orphanLabel: t('v6.orphanWarning'),
            selected: n.id === selectedId,
          },
        }
      }),
    [
      nodes,
      autoPositions,
      dragPositions,
      layoutMode,
      startNodeId,
      incomingSet,
      kindLabelOf,
      t,
      selectedId,
    ],
  )

  const rfEdges: Edge[] = useMemo(
    () =>
      edges.map((e) => ({
        id: e.id,
        source: e.from,
        target: e.to,
        label: e.label ? e.label.slice(0, 28) : undefined,
        animated: e.from === selectedId || e.to === selectedId,
        selected: e.id === selectedEdgeId,
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        style: {
          stroke:
            e.id === selectedEdgeId
              ? 'var(--color-onair)'
              : e.from === selectedId
                ? 'var(--color-marquee)'
                : 'var(--color-muted)',
          strokeWidth: e.id === selectedEdgeId || e.from === selectedId ? 2 : 1.4,
        },
        labelStyle: { fill: 'var(--color-cream-dim)', fontSize: 10 },
        labelBgStyle: { fill: 'var(--color-ink)', fillOpacity: 0.9 },
      })),
    [edges, selectedId, selectedEdgeId],
  )

  const activeEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId],
  )

  const handleConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target || conn.source === conn.target) return
      onConnectEdge(conn.source, conn.target)
    },
    [onConnectEdge],
  )

  const handleNodeDrag = useCallback((_: unknown, node: Node<EventCardData>) => {
    setLayoutMode('manual')
    setDragPositions((prev) => ({
      ...prev,
      [node.id]: { x: node.position.x, y: node.position.y },
    }))
  }, [])

  const handleNodeDragStop = useCallback(
    (_: unknown, node: Node<EventCardData>) => {
      const rounded = {
        x: Math.round(node.position.x),
        y: Math.round(node.position.y),
      }
      setLayoutMode('manual')
      setDragPositions((prev) => ({ ...prev, [node.id]: rounded }))
      onMoveNode?.(node.id, rounded)
    },
    [onMoveNode],
  )

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink">
      {/* Top Graph Toolbar: View Toggle, Layout Mode, Disconnect Edge, + Add Event Menu */}
      <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-cream/[0.08] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-sm bg-cream/[0.05] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              className={`cursor-pointer rounded-tail px-2 py-1 text-micro font-medium ${
                viewMode === 'graph'
                  ? 'bg-cream/[0.14] text-cream'
                  : 'text-cream/55 hover:text-cream'
              }`}
            >
              {t('v4.flow.viewGraph')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`cursor-pointer rounded-tail px-2 py-1 text-micro font-medium ${
                viewMode === 'list'
                  ? 'bg-cream/[0.14] text-cream'
                  : 'text-cream/55 hover:text-cream'
              }`}
            >
              {t('v4.flow.viewList')}
            </button>
          </div>

          {viewMode === 'graph' && (
            <button
              type="button"
              onClick={() => {
                if (layoutMode === 'manual') {
                  setDragPositions({})
                  setLayoutMode('auto')
                } else {
                  setLayoutMode('manual')
                }
              }}
              className={`cursor-pointer rounded-sm px-2 py-1 text-micro font-medium transition-colors ${
                layoutMode === 'manual'
                  ? 'bg-marquee/15 text-marquee'
                  : 'bg-cream/[0.05] text-cream/65 hover:text-cream'
              }`}
            >
              {layoutMode === 'auto' ? t('v6.layoutAuto') : t('v6.layoutManual')}
            </button>
          )}
        </div>

        <div className="relative flex items-center gap-1.5">
          {activeEdge && (
            <button
              type="button"
              onClick={() => {
                onDeleteEdge(activeEdge.from, activeEdge.to)
                setSelectedEdgeId(null)
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-onair/20 px-2 py-1 text-micro font-semibold text-onair hover:bg-onair/30"
            >
              <IconTrash size={12} />
              {t('v6.disconnectEdge')}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddMenu((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-cream/[0.08] px-2.5 py-1 text-micro font-semibold text-cream hover:bg-cream/[0.15]"
          >
            <IconPlus size={12} />
            {t('v6.addNodeMenu').replace(/^\+\s*/, '')}
          </button>

          {showAddMenu && (
            <div className="absolute top-full right-0 z-40 mt-1.5 flex w-44 flex-col gap-0.5 rounded-md border border-cream/[0.16] bg-ink-soft p-1 shadow-float">
              {(
                [
                  ['main', t('v6.nodeKindMain')],
                  ['side', t('v6.nodeKindSide')],
                  ['ending', t('v6.nodeKindEndingMain')],
                  ['side_ending', t('v6.nodeKindEndingSide')],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    setShowAddMenu(false)
                    onAddNode(kind)
                  }}
                  className="cursor-pointer rounded-sm px-2.5 py-1.5 text-left text-caption text-cream hover:bg-cream/[0.08]"
                >
                  + {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Graph or List Body */}
      {viewMode === 'graph' ? (
        <div className="relative min-h-[320px] flex-1">
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={NODE_TYPES}
            onNodeClick={(_, node) => {
              setSelectedEdgeId(null)
              onSelect(node.id)
            }}
            onEdgeClick={(_, edge) => setSelectedEdgeId(edge.id)}
            onPaneClick={() => setSelectedEdgeId(null)}
            onNodeDrag={handleNodeDrag}
            onConnect={handleConnect}
            onNodeDragStop={handleNodeDragStop}
            fitView
            fitViewOptions={{ padding: 0.25 }}
            minZoom={0.35}
            maxZoom={1.6}
            proOptions={{ hideAttribution: true }}
            className="bg-ink"
          >
            <Background color="var(--color-ink-soft)" gap={20} size={1} />
            <Controls
              showInteractive={false}
              className="!border-cream/[0.12] !bg-ink-soft !text-cream [&>button]:!border-cream/[0.1] [&>button]:!bg-ink-soft [&>button]:!fill-cream [&>button:hover]:!bg-cream/[0.12]"
            />
          </ReactFlow>
          <p className="pointer-events-none absolute right-2 bottom-2 rounded-sm bg-ink/85 px-2 py-0.5 text-micro text-cream/45">
            {t('v6.edgeHintDrag')}
          </p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-3 [scrollbar-width:thin]">
          {nodes.map((n, idx) => {
            const isRoot = n.id === (startNodeId || nodes[0]?.id)
            const isOrphan = !isRoot && !incomingSet.has(n.id)
            const accent = KIND_ACCENT[n.kind] ?? 'border-l-logic'
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelect(n.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border border-l-4 px-3 py-2 text-left transition-colors ${accent} ${
                  n.id === selectedId
                    ? 'border-marquee bg-ink-soft'
                    : 'border-cream/[0.1] bg-cream/[0.03] hover:border-cream/25'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-micro text-cream/40">#{idx + 1}</span>
                    <span className="text-micro text-cream/55">{kindLabelOf(n.kind)}</span>
                  </div>
                  <p className="truncate text-caption font-semibold text-cream">{n.title}</p>
                </div>
                {isOrphan && (
                  <span className="shrink-0 rounded-pill bg-onair/20 px-2 py-0.5 text-micro text-onair">
                    {t('v6.orphanWarning')}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function StoryFlowGraph(props: StoryFlowGraphProps) {
  return (
    <ReactFlowProvider>
      <StoryFlowGraphInner {...props} />
    </ReactFlowProvider>
  )
}
