import { assetUrl, hasAsset } from '@ep/assets'
import type { CreatedStory } from '@ep/contracts'
import { color } from '@ep/tokens'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../../lib/thaiWrap.ts'
import { type CanvasCardData, CanvasInspector } from './CanvasInspector.tsx'
import { CanvasLayoutStore } from './canvasStore.ts'
import { type SnapGuide, SpatialHashGrid } from './spatialIndex.ts'
import { computeBoardLayout, type NodeCoord } from './sugiyamaLayout.ts'

const CARD_W = 240
const CARD_H_ASSET = 196
const CARD_H_GRAPH = 136
const MIN_ZOOM = 0.25
const MAX_ZOOM = 2.2

interface CanvasEdge {
  id: string
  from: string
  to: string
  kind: 'ref' | 'dag'
  label?: string
}

function bezierPath(a: NodeCoord, aH: number, b: NodeCoord, bH: number): string {
  const x1 = a.x + CARD_W
  const y1 = a.y + aH / 2
  const x2 = b.x
  const y2 = b.y + bH / 2
  const dx = Math.max(60, Math.abs(x2 - x1) * 0.45)
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
}

/**
 * 120fps Purist-Style Free-Drag Studio Canvas:
 * - Zone 1 (Left): Visual Asset & Character Reference Board with Golden Bezier Ref Wires
 * - Zone 2 (Right): Interactive Event-Graph DAG (up to 90 nodes) + Classic Scene Graph
 * - Zero React re-renders during drag (direct rAF GPU `translate3d` + incremental O(degree) SVG paths)
 * - 512px Spatial Hash Grid for magnetic snap guides + 3-tier Semantic LOD + <canvas> Minimap
 */
export function SagaBoardCanvas({
  story,
  storyId,
  onEditStory,
  onAskAi,
  onPlay,
}: {
  story: CreatedStory
  storyId?: string | undefined
  onEditStory: (change: (draft: CreatedStory) => CreatedStory) => void
  onAskAi: ((text: string) => void) | null
  onPlay: () => void
}) {
  const { t } = useTranslation('studio')

  // Build unified cards & wires from Story + SagaSpec
  const { cards, edges, startNodeId } = useMemo(() => {
    const outCards: CanvasCardData[] = []
    const outEdges: CanvasEdge[] = []

    // Zone 1: Character Sheets + Backdrops + Saga Event CGs
    for (const member of story.cast) {
      const aid = member.portrait
      outCards.push({
        id: `cast:${member.id}`,
        zone: 'asset',
        kind: 'cast',
        title: member.name,
        subtitle: member.about,
        badge: 'CAST ANCHOR',
        assetId: aid,
        imageUrl: aid && hasAsset(aid) ? assetUrl(aid, 512) : undefined,
        prompt: member.about,
      })
    }
    if (story.saga) {
      for (const cg of story.saga.eventCgs) {
        outCards.push({
          id: `cg:${cg.id}`,
          zone: 'asset',
          kind: 'cg',
          title: cg.id,
          subtitle: cg.caption,
          badge: 'EVENT CG',
          assetId: cg.assetId,
          imageUrl: hasAsset(cg.assetId) ? assetUrl(cg.assetId, 512) : undefined,
          prompt: cg.caption,
          refs: story.cast.slice(0, 2).map((c) => c.portrait ?? c.id),
        })
        // Wire first 2 cast anchors into each Event CG visually
        for (const c of story.cast.slice(0, 2)) {
          outEdges.push({
            id: `ref:${c.id}->${cg.id}`,
            from: `cast:${c.id}`,
            to: `cg:${cg.id}`,
            kind: 'ref',
          })
        }
      }
    }

    // Zone 2: Saga Event-Graph Nodes (if present) OR Classic Story Scenes
    if (story.saga && story.saga.eventGraph.nodes.length > 0) {
      for (const node of story.saga.eventGraph.nodes) {
        outCards.push({
          id: `node:${node.id}`,
          zone: 'graph',
          kind: 'event',
          nodeId: node.id,
          title: node.title,
          subtitle: node.summary ?? node.directorBrief.slice(0, 90),
          badge: `ACT ${node.act} · ${node.kind.toUpperCase()}`,
          assetId: node.defaultBackdrop,
          imageUrl: hasAsset(node.defaultBackdrop)
            ? assetUrl(node.defaultBackdrop, 512)
            : undefined,
          prompt: node.directorBrief,
          videoUrl: node.videoUrl,
        })
      }
      for (const edge of story.saga.eventGraph.edges) {
        outEdges.push({
          id: `dag:${edge.from}->${edge.to}`,
          from: `node:${edge.from}`,
          to: `node:${edge.to}`,
          kind: 'dag',
          label: edge.conditionHint,
        })
      }
    } else {
      for (let i = 0; i < story.scenes.length; i++) {
        const sc = story.scenes[i]
        if (!sc) continue
        outCards.push({
          id: `scene:${sc.id}`,
          zone: 'graph',
          kind: 'scene',
          title: sc.name,
          subtitle: sc.lines[0]?.say ?? '',
          badge: `SCENE ${i + 1}`,
          assetId: sc.backdrop,
          imageUrl: sc.backdrop && hasAsset(sc.backdrop) ? assetUrl(sc.backdrop, 512) : undefined,
        })
        const prevScene = i > 0 ? story.scenes[i - 1] : undefined
        if (prevScene) {
          outEdges.push({
            id: `scene:${prevScene.id}->${sc.id}`,
            from: `scene:${prevScene.id}`,
            to: `scene:${sc.id}`,
            kind: 'dag',
          })
        }
      }
    }

    return {
      cards: outCards,
      edges: outEdges,
      startNodeId: story.saga ? `node:${story.saga.eventGraph.startNodeId}` : undefined,
    }
  }, [story])

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])
  const assetCards = useMemo(() => cards.filter((c) => c.zone === 'asset'), [cards])

  // Compute default Sugiyama layout merged with saved story.canvasLayout
  const computedDefaults = useMemo(
    () =>
      computeBoardLayout(
        cards.map((c) => ({
          id: c.id,
          zone: c.zone,
          colHint: c.kind === 'cast' ? 0 : c.kind === 'cg' ? 1 : 0,
        })),
        edges.map((e) => ({ from: e.from, to: e.to })),
        startNodeId,
      ),
    [cards, edges, startNodeId],
  )

  const storeRef = useRef<CanvasLayoutStore | null>(null)
  if (!storeRef.current) {
    storeRef.current = new CanvasLayoutStore({ ...computedDefaults, ...(story.canvasLayout ?? {}) })
  }
  const store = storeRef.current
  const gridRef = useRef(new SpatialHashGrid())
  const [, forceTick] = useState(0)

  // Hydrate newly added MCP nodes without overwriting manually dragged coordinates
  useEffect(() => {
    const missing: Record<string, NodeCoord> = {}
    let hasMissing = false
    for (const [id, pt] of Object.entries(computedDefaults)) {
      if (!store.get(id)) {
        missing[id] = story.canvasLayout?.[id] ?? pt
        hasMissing = true
      }
    }
    if (hasMissing) store.hydrate(missing)
  }, [computedDefaults, story.canvasLayout, store])

  // Rebuild spatial hash whenever committed layout updates
  const rebuildSpatialHash = useCallback(() => {
    const grid = gridRef.current
    grid.clear()
    for (const c of cards) {
      const pt = store.get(c.id) ?? computedDefaults[c.id] ?? { x: 80, y: 80 }
      grid.upsert({
        id: c.id,
        x: pt.x,
        y: pt.y,
        w: CARD_W,
        h: c.zone === 'asset' ? CARD_H_ASSET : CARD_H_GRAPH,
      })
    }
  }, [cards, computedDefaults, store])

  useEffect(() => {
    rebuildSpatialHash()
    const unsub = store.subscribe(() => {
      rebuildSpatialHash()
      forceTick((n) => n + 1)
    })
    return () => {
      unsub()
      store.dispose()
    }
  }, [store, rebuildSpatialHash])

  // Viewport transform (pan + cursor-anchored zoom)
  const [viewport, setViewport] = useState({ x: 40, y: 40, zoom: 0.78 })
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport

  const [selectedId, setSelectedId] = useState<string | null>(cards[0]?.id ?? null)
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([])
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const containerRef = useRef<HTMLDivElement>(null)
  const minimapRef = useRef<HTMLCanvasElement>(null)
  const cardElRefs = useRef(new Map<string, HTMLDivElement>())
  const edgePathRefs = useRef(new Map<string, SVGPathElement>())

  // Precompute adjacency map for O(degree) incremental SVG wire updates during drag
  const incidentEdges = useMemo(() => {
    const map = new Map<string, CanvasEdge[]>()
    for (const e of edges) {
      const a = map.get(e.from) ?? []
      a.push(e)
      map.set(e.from, a)
      const b = map.get(e.to) ?? []
      b.push(e)
      map.set(e.to, b)
    }
    return map
  }, [edges])

  // Draw lightweight <canvas> minimap
  useEffect(() => {
    const cvs = minimapRef.current
    if (!cvs) return
    const ctx = cvs.getContext('2d')
    if (!ctx) return
    const W = cvs.width
    const H = cvs.height
    ctx.clearRect(0, 0, W, H)
    if (cards.length === 0) return

    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY
    for (const c of cards) {
      const pt = store.get(c.id) ?? computedDefaults[c.id] ?? { x: 0, y: 0 }
      minX = Math.min(minX, pt.x)
      minY = Math.min(minY, pt.y)
      maxX = Math.max(maxX, pt.x + CARD_W)
      maxY = Math.max(maxY, pt.y + CARD_H_ASSET)
    }
    const spanX = Math.max(600, maxX - minX + 120)
    const spanY = Math.max(400, maxY - minY + 120)
    const scale = Math.min((W - 16) / spanX, (H - 16) / spanY)

    for (const c of cards) {
      const pt = store.get(c.id) ?? computedDefaults[c.id] ?? { x: 0, y: 0 }
      const rx = 8 + (pt.x - minX) * scale
      const ry = 8 + (pt.y - minY) * scale
      const rw = Math.max(4, CARD_W * scale)
      const rh = Math.max(3, (c.zone === 'asset' ? CARD_H_ASSET : CARD_H_GRAPH) * scale)
      ctx.globalAlpha = c.id === selectedId ? 0.95 : c.zone === 'asset' ? 0.72 : 0.48
      ctx.fillStyle =
        c.id === selectedId ? color.marquee : c.zone === 'asset' ? color.logic : color['cream-dim']
      ctx.fillRect(rx, ry, rw, rh)
    }
    ctx.globalAlpha = 1
  })

  // Keyboard shortcuts: Cmd/Ctrl+Z undo, Cmd/Ctrl+Shift+Z redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement | null)?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA') return
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
        store.schedulePersist(storyId, setSaveState)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store, storyId])

  // Cursor-anchored wheel zoom & trackpad pan
  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const vp = viewportRef.current
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.exp(-e.deltaY * 0.004)
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, vp.zoom * factor))
      const cx = e.clientX - rect.left
      const cy = e.clientY - rect.top
      const worldX = (cx - vp.x) / vp.zoom
      const worldY = (cy - vp.y) / vp.zoom
      setViewport({
        x: cx - worldX * nextZoom,
        y: cy - worldY * nextZoom,
        zoom: nextZoom,
      })
    } else {
      setViewport({
        ...vp,
        x: vp.x - e.deltaX,
        y: vp.y - e.deltaY,
      })
    }
  }, [])

  // Background canvas pan
  const onBackgroundPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.target !== e.currentTarget) return
    const startX = e.clientX
    const startY = e.clientY
    const originVp = { ...viewportRef.current }
    const onMove = (ev: PointerEvent) => {
      setViewport({
        ...originVp,
        x: originVp.x + (ev.clientX - startX),
        y: originVp.y + (ev.clientY - startY),
      })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }, [])

  // 120fps Zero-React-Render Card Drag Handler (mutates GPU transform + incident SVG paths inside rAF!)
  const startCardDrag = useCallback(
    (card: CanvasCardData, e: React.PointerEvent) => {
      e.stopPropagation()
      setSelectedId(card.id)
      const startPt = store.get(card.id) ?? computedDefaults[card.id] ?? { x: 80, y: 80 }
      const before = { ...startPt }
      const startClientX = e.clientX
      const startClientY = e.clientY
      const cardH = card.zone === 'asset' ? CARD_H_ASSET : CARD_H_GRAPH
      const attached = incidentEdges.get(card.id) ?? []

      let pendingX = before.x
      let pendingY = before.y
      let rafId = 0

      const flushFrame = () => {
        rafId = 0
        const snapped = gridRef.current.findSnapGuides(
          { id: card.id, x: pendingX, y: pendingY, w: CARD_W, h: cardH },
          8,
        )
        const nx = snapped.x
        const ny = snapped.y
        store.setTransient(card.id, nx, ny)

        // Direct GPU compositor update (zero React reconciliation!)
        const el = cardElRefs.current.get(card.id)
        if (el) el.style.transform = `translate3d(${nx}px, ${ny}px, 0)`

        // Incremental O(degree) SVG Bezier edge updates
        for (const edge of attached) {
          const pathEl = edgePathRefs.current.get(edge.id)
          if (!pathEl) continue
          const fromPt = store.get(edge.from) ?? computedDefaults[edge.from]
          const toPt = store.get(edge.to) ?? computedDefaults[edge.to]
          if (!fromPt || !toPt) continue
          const fH = cardMap.get(edge.from)?.zone === 'asset' ? CARD_H_ASSET : CARD_H_GRAPH
          const tH = cardMap.get(edge.to)?.zone === 'asset' ? CARD_H_ASSET : CARD_H_GRAPH
          pathEl.setAttribute('d', bezierPath(fromPt, fH, toPt, tH))
        }

        setSnapGuides(snapped.guides)
      }

      const onMove = (ev: PointerEvent) => {
        const z = viewportRef.current.zoom
        pendingX = before.x + (ev.clientX - startClientX) / z
        pendingY = before.y + (ev.clientY - startClientY) / z
        if (!rafId) rafId = window.requestAnimationFrame(flushFrame)
      }

      const onUp = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          flushFrame()
        }
        setSnapGuides([])
        const after = store.get(card.id) ?? before
        store.commitMoves([{ id: card.id, before, after: { ...after } }])
        store.schedulePersist(storyId, setSaveState)
      }

      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    },
    [store, computedDefaults, incidentEdges, cardMap, storyId],
  )

  const handleTidyBoard = () => {
    const fresh = computeBoardLayout(
      cards.map((c) => ({
        id: c.id,
        zone: c.zone,
        colHint: c.kind === 'cast' ? 0 : c.kind === 'cg' ? 1 : 0,
      })),
      edges.map((e) => ({ from: e.from, to: e.to })),
      startNodeId,
    )
    const moves = Object.entries(fresh).map(([id, after]) => ({
      id,
      before: store.get(id) ?? after,
      after,
    }))
    store.commitMoves(moves)
    store.schedulePersist(storyId, setSaveState)
    setViewport({ x: 36, y: 36, zoom: 0.72 })
  }

  const handleFitView = () => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect || cards.length === 0) return
    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY
    for (const c of cards) {
      const pt = store.get(c.id) ?? computedDefaults[c.id] ?? { x: 0, y: 0 }
      minX = Math.min(minX, pt.x)
      minY = Math.min(minY, pt.y)
      maxX = Math.max(maxX, pt.x + CARD_W)
      maxY = Math.max(maxY, pt.y + CARD_H_ASSET)
    }
    const w = Math.max(300, maxX - minX + 120)
    const h = Math.max(300, maxY - minY + 120)
    const z = Math.max(MIN_ZOOM, Math.min(1.1, Math.min(rect.width / w, rect.height / h)))
    setViewport({ x: (rect.width - w * z) / 2 - minX * z + 40, y: 40 - minY * z, zoom: z })
  }

  const handleAddEventNode = () => {
    onEditStory((draft) => {
      const baseSaga = draft.saga ?? {
        worldBible: {
          premise:
            draft.synopsis && draft.synopsis.length >= 20
              ? draft.synopsis
              : `${draft.title || 'New Saga'} — interactive branching anime saga.`,
          rules: [],
          toneTags: draft.tags ?? [],
          writingStyle: 'light-novel' as const,
          worldClock: { startTime: '16:14', startDayLabel: 'Day 1' },
        },
        castVoices: {},
        lorebook: [],
        eventGraph: {
          startNodeId: 'p01-start',
          nodes: [],
          edges: [],
        },
        eventCgs: [],
      }
      const nextNum = baseSaga.eventGraph.nodes.length + 1
      const id = `ev-${String(nextNum).padStart(2, '0')}`
      const last = baseSaga.eventGraph.nodes.at(-1)
      const backdrop = draft.scenes[0]?.backdrop ?? 'backdrop.game-show-stage'
      return {
        ...draft,
        saga: {
          ...baseSaga,
          eventGraph: {
            startNodeId:
              baseSaga.eventGraph.nodes.length === 0 ? id : baseSaga.eventGraph.startNodeId,
            nodes: [
              ...baseSaga.eventGraph.nodes,
              {
                id,
                kind: nextNum === 1 ? 'prologue' : 'main',
                act: Math.min(5, Math.floor(nextNum / 10) + 1),
                title: `Event #${nextNum}`,
                directorBrief: 'Advance the scene with vivid sensory tension and character banter.',
                exitCriteria: 'Player decides the next move.',
                minTurnsInNode: 2,
                maxTurnsInNode: 5,
                defaultBackdrop: backdrop,
                timeOfDay: 'sunset',
                defaultBgmMood: 'academy',
                allowedCgIds: [],
                featuredCastIds: [],
              },
            ],
            edges: last
              ? [...baseSaga.eventGraph.edges, { from: last.id, to: id }]
              : baseSaga.eventGraph.edges,
          },
        },
      }
    })
  }

  const handleUpdateEventNode = (
    nodeId: string,
    patch: { title?: string; directorBrief?: string; videoUrl?: string | null },
  ) => {
    onEditStory((draft) => {
      if (!draft.saga) return draft
      return {
        ...draft,
        saga: {
          ...draft.saga,
          eventGraph: {
            ...draft.saga.eventGraph,
            nodes: draft.saga.eventGraph.nodes.map((n) => {
              if (n.id !== nodeId) return n
              const updated = {
                ...n,
                ...(patch.title !== undefined && { title: patch.title }),
                ...(patch.directorBrief !== undefined && { directorBrief: patch.directorBrief }),
              }
              if (patch.videoUrl === null) {
                const { videoUrl: _drop, ...rest } = updated
                return rest
              }
              if (patch.videoUrl !== undefined) {
                return { ...updated, videoUrl: patch.videoUrl }
              }
              return updated
            }),
          },
        },
      }
    })
  }

  const lod: 'micro' | 'compact' | 'full' =
    viewport.zoom < 0.36 ? 'micro' : viewport.zoom < 0.62 ? 'compact' : 'full'
  const selectedCard = selectedId ? (cardMap.get(selectedId) ?? null) : null

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-ink">
      {/* Infinite Dot-Grid Canvas Viewport */}
      <div
        ref={containerRef}
        data-testid="saga-board-canvas"
        onWheel={onWheel}
        onPointerDown={onBackgroundPointerDown}
        className="relative flex-1 cursor-grab overflow-hidden bg-ink active:cursor-grabbing"
        style={{
          backgroundImage: 'radial-gradient(var(--color-cream-dim) 1px, transparent 1px)',
          backgroundSize: `${Math.max(12, 24 * viewport.zoom)}px ${Math.max(12, 24 * viewport.zoom)}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        }}
      >
        {/* Floating Top-Center Canvas Toolbar */}
        <div className="pointer-events-auto absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-pill border border-cream/20 bg-ink-soft/90 px-3 py-1.5 shadow-float backdrop-blur-md">
          <button
            type="button"
            onClick={handleTidyBoard}
            className="cursor-pointer rounded-pill border border-cream/15 bg-ink px-3 py-1 font-display text-micro font-bold text-cream hover:border-marquee hover:text-marquee"
          >
            {t('canvas.tidyBoard')}
          </button>
          <button
            type="button"
            onClick={handleFitView}
            className="cursor-pointer rounded-pill border border-cream/15 bg-ink px-3 py-1 font-display text-micro font-bold text-cream hover:border-marquee hover:text-marquee"
          >
            {t('canvas.fitView')}
          </button>
          <button
            type="button"
            onClick={handleAddEventNode}
            className="cursor-pointer rounded-pill border border-marquee/60 bg-marquee px-3 py-1 font-display text-micro font-black text-ink"
          >
            {t('canvas.addNode')}
          </button>
          <button
            type="button"
            disabled={!store.canUndo()}
            onClick={() => {
              store.undo()
              store.schedulePersist(storyId, setSaveState)
            }}
            className="cursor-pointer rounded-pill border border-cream/15 bg-ink px-2 py-1 font-mono text-micro text-cream disabled:opacity-35"
          >
            ↶
          </button>
          <button
            type="button"
            disabled={!store.canRedo()}
            onClick={() => {
              store.redo()
              store.schedulePersist(storyId, setSaveState)
            }}
            className="cursor-pointer rounded-pill border border-cream/15 bg-ink px-2 py-1 font-mono text-micro text-cream disabled:opacity-35"
          >
            ↷
          </button>
          <span className="px-1.5 font-mono text-micro text-cream-dim tabular-nums">
            {t('canvas.zoomLabel', { pct: Math.round(viewport.zoom * 100) })}
          </span>
          {saveState === 'saving' && (
            <span className="text-micro text-marquee">{t('canvas.savingLayout')}</span>
          )}
          {saveState === 'saved' && (
            <span className="text-micro text-saved">{t('canvas.savedLayout')}</span>
          )}
        </div>

        {/* GPU-Transformed World Layer */}
        <div
          className="pointer-events-none absolute top-0 left-0 origin-top-left will-change-transform"
          style={{
            transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
          }}
        >
          {/* SVG Magnetic Bezier Wires + Alignment Snap Guides */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 overflow-visible"
            width={1}
            height={1}
          >
            {edges.map((edge) => {
              const a = store.get(edge.from) ?? computedDefaults[edge.from]
              const b = store.get(edge.to) ?? computedDefaults[edge.to]
              if (!a || !b) return null
              const aH = cardMap.get(edge.from)?.zone === 'asset' ? CARD_H_ASSET : CARD_H_GRAPH
              const bH = cardMap.get(edge.to)?.zone === 'asset' ? CARD_H_ASSET : CARD_H_GRAPH
              return (
                <path
                  key={edge.id}
                  ref={(el) => {
                    if (el) edgePathRefs.current.set(edge.id, el)
                    else edgePathRefs.current.delete(edge.id)
                  }}
                  d={bezierPath(a, aH, b, bH)}
                  fill="none"
                  stroke={edge.kind === 'ref' ? 'var(--color-marquee)' : 'var(--color-cream-dim)'}
                  strokeOpacity={edge.kind === 'ref' ? 0.55 : 0.45}
                  strokeWidth={edge.kind === 'ref' ? 2.5 : 2}
                  strokeDasharray={edge.kind === 'ref' ? '6 4' : undefined}
                />
              )
            })}
            {snapGuides.map((g) => (
              <line
                key={`${g.axis}-${g.pos}-${g.from}-${g.to}`}
                x1={g.axis === 'x' ? g.pos : g.from}
                y1={g.axis === 'y' ? g.pos : g.from}
                x2={g.axis === 'x' ? g.pos : g.to}
                y2={g.axis === 'y' ? g.pos : g.to}
                stroke="var(--color-marquee)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            ))}
          </svg>

          {/* Draggable Asset & Event-Graph Cards (3-Tier Semantic LOD) */}
          {cards.map((card) => {
            const pt = store.get(card.id) ?? computedDefaults[card.id] ?? { x: 80, y: 80 }
            const isSelected = card.id === selectedId
            const h = card.zone === 'asset' ? CARD_H_ASSET : CARD_H_GRAPH
            return (
              <div
                key={card.id}
                ref={(el) => {
                  if (el) cardElRefs.current.set(card.id, el)
                  else cardElRefs.current.delete(card.id)
                }}
                data-canvas-card={card.id}
                onPointerDown={(e) => startCardDrag(card, e)}
                style={{
                  width: CARD_W,
                  height: h,
                  transform: `translate3d(${pt.x}px, ${pt.y}px, 0)`,
                }}
                className={`pointer-events-auto absolute top-0 left-0 flex cursor-move flex-col overflow-hidden rounded-card border-2 shadow-float select-none will-change-transform ${
                  isSelected
                    ? 'z-20 border-marquee bg-ink-soft ring-2 ring-marquee/35'
                    : card.zone === 'asset'
                      ? 'z-10 border-logic/40 bg-ink-soft/95 hover:border-marquee/70'
                      : 'z-10 border-cream/20 bg-ink-soft/95 hover:border-marquee/70'
                }`}
              >
                {lod === 'micro' ? (
                  <div className="flex size-full items-center justify-center p-2 text-center font-display text-caption font-black text-cream">
                    <span className="line-clamp-2">{card.title}</span>
                  </div>
                ) : (
                  <>
                    {card.imageUrl && (
                      <div
                        className={`relative w-full overflow-hidden bg-ink ${
                          card.zone === 'asset' ? 'h-28' : 'h-16'
                        }`}
                      >
                        <img
                          src={card.imageUrl}
                          alt=""
                          draggable={false}
                          loading="lazy"
                          className={`size-full ${
                            card.kind === 'cast' ? 'object-contain object-top' : 'object-cover'
                          }`}
                        />
                        {card.badge && lod === 'full' && (
                          <span className="absolute top-1.5 left-1.5 rounded bg-ink/85 px-1.5 py-0.5 font-mono text-micro font-bold text-marquee">
                            {card.badge}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex flex-1 flex-col justify-between gap-1 p-2.5">
                      <p className="line-clamp-1 font-display text-caption font-black text-cream">
                        {keepThaiWords(card.title)}
                      </p>
                      {lod === 'full' && card.subtitle && (
                        <p className="line-clamp-2 text-micro leading-snug text-cream-dim">
                          {keepThaiWords(card.subtitle)}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>

        {/* Bottom-Right Lightweight <canvas> Minimap */}
        <canvas
          ref={minimapRef}
          width={176}
          height={112}
          className="pointer-events-none absolute right-3 bottom-3 z-20 rounded-card border border-cream/20 bg-ink/85 shadow-float backdrop-blur-sm max-sm:hidden"
        />
      </div>

      {/* Purist-Style Right Model & Reference Inspector */}
      <CanvasInspector
        card={selectedCard}
        allAssetCards={assetCards}
        canAskAi={Boolean(onAskAi)}
        onAskAi={(prompt) => onAskAi?.(prompt)}
        onUpdateEventNode={handleUpdateEventNode}
        onPlayStory={onPlay}
      />
    </div>
  )
}
