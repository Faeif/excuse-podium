import { useMemo, useState } from 'react'
import { computeVerticalEventLayout } from '../features/studio/canvas/sugiyamaLayout.ts'
import { IconBookOpen, IconList, IconLock, IconMapBranch, IconPlus } from '../ui/StudioIcons.tsx'

export interface FlowGraphNode {
  id: string
  title: string
  subtitle?: string | undefined
  kind: 'prologue' | 'main' | 'side' | 'ending' | 'scene'
  actLabel?: string | undefined
  summary?: string | undefined
  unlocked?: boolean | undefined
  isCurrent?: boolean | undefined
}

export interface FlowGraphEdge {
  from: string
  to: string
  label?: string | undefined
}

function verticalBezier(x1: number, y1: number, x2: number, y2: number): string {
  const dy = Math.max(26, Math.abs(y2 - y1) * 0.52)
  return `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`
}

/**
 * Shared Frontia-grade Vertical Event Flowchart (Top -> Down Compact Pill Nodes + Smooth S-Curves).
 * Used identically in:
 * - Studio (`เรื่องราว & แผนผัง` 3-column editor)
 * - Player (`EventGraphModal` with Fog-of-War, Golden Walked Trail, and Branch Rewind)
 */
export function VerticalEventFlowGraph({
  nodes,
  edges,
  startNodeId,
  selectedId,
  mode,
  lockedLabel = '???',
  graphLabel = 'Graph',
  listLabel = 'List',
  addLabel,
  onSelect,
  onAddNode,
}: {
  nodes: readonly FlowGraphNode[]
  edges: readonly FlowGraphEdge[]
  startNodeId?: string | undefined
  selectedId?: string | undefined
  mode: 'studio' | 'player'
  lockedLabel?: string
  graphLabel?: string
  listLabel?: string
  addLabel?: string | undefined
  onSelect?: ((node: FlowGraphNode) => void) | undefined
  onAddNode?: (() => void) | undefined
}) {
  const [view, setView] = useState<'graph' | 'list'>('graph')

  const layout = useMemo(
    () =>
      computeVerticalEventLayout(
        nodes.map((n) => n.id),
        edges,
        startNodeId,
        { nodeW: 216, nodeH: 50, gapX: 28, gapY: 48, padX: 32, padY: 28 },
      ),
    [nodes, edges, startNodeId],
  )

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink">
      {/* Compact toolbar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cream/[0.08] px-3 py-2">
        <div className="inline-flex rounded-md bg-cream/[0.05] p-0.5">
          <button
            type="button"
            onClick={() => setView('graph')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-2.5 py-1 text-caption font-medium transition-colors ${
              view === 'graph' ? 'bg-cream/[0.12] text-cream' : 'text-cream/55 hover:text-cream'
            }`}
          >
            <IconMapBranch size={14} />
            {graphLabel}
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-2.5 py-1 text-caption font-medium transition-colors ${
              view === 'list' ? 'bg-cream/[0.12] text-cream' : 'text-cream/55 hover:text-cream'
            }`}
          >
            <IconList size={14} />
            {listLabel}
          </button>
        </div>

        {mode === 'studio' && onAddNode && addLabel && (
          <button
            type="button"
            onClick={onAddNode}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-cream/[0.08] px-2.5 py-1 text-caption font-medium text-cream transition-colors hover:bg-cream/[0.14]"
          >
            <IconPlus size={14} />
            {addLabel}
          </button>
        )}
      </div>

      {view === 'list' ? (
        <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-3 [scrollbar-width:thin]">
          {nodes.map((node, idx) => {
            const visible = mode === 'studio' || node.unlocked || node.kind === 'prologue'
            const isSelected = selectedId === node.id || node.isCurrent
            return (
              <button
                key={node.id}
                type="button"
                disabled={mode === 'player' && !visible}
                onClick={() => onSelect?.(node)}
                className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-marquee/70 bg-marquee/[0.12] text-cream'
                    : visible
                      ? 'cursor-pointer border-cream/[0.08] bg-cream/[0.03] text-cream/90 hover:border-cream/25 hover:bg-cream/[0.06]'
                      : 'cursor-not-allowed border-cream/[0.05] bg-cream/[0.02] text-cream/35'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="font-mono text-micro text-cream/45 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-small font-medium">
                      {visible ? node.title : lockedLabel}
                    </p>
                    {(node.subtitle || node.actLabel) && (
                      <p className="truncate text-micro text-cream/50">
                        {node.actLabel ? `${node.actLabel} · ` : ''}
                        {node.subtitle ?? ''}
                      </p>
                    )}
                  </div>
                </div>
                {mode === 'player' && !visible && (
                  <IconLock size={13} className="shrink-0 text-cream/35" />
                )}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="relative flex-1 overflow-auto bg-ink [scrollbar-width:thin]">
          <div
            className="relative mx-auto"
            style={{ width: layout.width, height: layout.height, minWidth: '100%' }}
          >
            <svg
              aria-hidden="true"
              width={layout.width}
              height={layout.height}
              className="pointer-events-none absolute inset-0"
            >
              {edges.map((e) => {
                const a = layout.coords[e.from]
                const b = layout.coords[e.to]
                if (!a || !b) return null
                const fromNode = nodeById.get(e.from)
                const toNode = nodeById.get(e.to)
                const walked =
                  mode === 'player' &&
                  Boolean(fromNode?.unlocked || fromNode?.kind === 'prologue') &&
                  Boolean(toNode?.unlocked || toNode?.isCurrent)
                const locked = mode === 'player' && !walked
                const d = verticalBezier(
                  a.x + layout.nodeW / 2,
                  a.y + layout.nodeH,
                  b.x + layout.nodeW / 2,
                  b.y,
                )
                return (
                  <path
                    key={`${e.from}->${e.to}`}
                    d={d}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={walked ? 2 : 1.4}
                    strokeDasharray={locked ? '4 4' : undefined}
                    className={
                      walked
                        ? 'text-marquee/85'
                        : mode === 'studio'
                          ? 'text-cream/25'
                          : 'text-cream/15'
                    }
                  />
                )
              })}
            </svg>

            {nodes.map((node) => {
              const pos = layout.coords[node.id]
              if (!pos) return null
              const visible = mode === 'studio' || node.unlocked || node.kind === 'prologue'
              const isActive = selectedId === node.id || node.isCurrent
              const isEnding = node.kind === 'ending'
              const isPrologue = node.kind === 'prologue'

              return (
                <button
                  key={node.id}
                  type="button"
                  disabled={mode === 'player' && !visible}
                  onClick={() => onSelect?.(node)}
                  style={{
                    transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                    width: layout.nodeW,
                    height: layout.nodeH,
                  }}
                  className={`absolute top-0 left-0 flex items-center gap-2.5 rounded-md border px-3 text-left transition-colors ${
                    isActive
                      ? 'cursor-pointer border-marquee bg-marquee/[0.16] text-cream ring-1 ring-marquee/40'
                      : visible
                        ? isEnding
                          ? 'cursor-pointer border-logic/45 bg-ink-soft text-cream hover:border-logic'
                          : 'cursor-pointer border-cream/[0.12] bg-ink-soft text-cream/90 hover:border-cream/35 hover:bg-cream/[0.06]'
                        : 'cursor-not-allowed border-cream/[0.06] bg-ink-soft/50 text-cream/35'
                  }`}
                >
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-tail text-micro ${
                      isPrologue
                        ? 'bg-marquee text-ink'
                        : isEnding
                          ? 'bg-logic/25 text-cream'
                          : visible
                            ? 'bg-cream/[0.08] text-cream/80'
                            : 'bg-cream/[0.04] text-cream/30'
                    }`}
                  >
                    {visible ? <IconBookOpen size={13} /> : <IconLock size={12} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-caption font-medium leading-tight">
                      {visible ? node.title : lockedLabel}
                    </span>
                    <span className="block truncate text-micro leading-tight text-cream/45">
                      {visible
                        ? (node.subtitle ?? node.actLabel ?? node.kind)
                        : (node.actLabel ?? lockedLabel)}
                    </span>
                  </span>
                  {node.isCurrent && (
                    <span className="size-2 shrink-0 animate-pulse rounded-pill bg-marquee" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
