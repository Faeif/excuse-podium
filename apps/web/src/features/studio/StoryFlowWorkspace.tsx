import {
  type CreatedStory,
  parseDirectedSceneScript,
  type StoryPrologue,
  serializeSceneToDirectedScript,
} from '@ep/contracts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldHelpTip } from '../../ui/FieldHelpTip.tsx'
import { IconPlus, IconSparkles } from '../../ui/StudioIcons.tsx'
import { DirectedSceneEditor } from './DirectedSceneEditor.tsx'
import {
  type EventNodeKind,
  StoryFlowGraph,
  type StoryGraphEdgeItem,
  type StoryGraphNodeItem,
} from './StoryFlowGraph.tsx'

export type FlowSubTab = 'graph' | 'world' | 'prologue'

/**
 * Unified "Story & Flow" Workspace (Frontia-style Interactive React Flow Graph + 0ms Synced DirectedSceneEditor
 * + Next Events inline trigger editor + World Bible 7,500 chars + Guided Prologues 1–5).
 * Single Source of Truth: editing `ฉากการนำเสนอ` compiles 2-way directly into `story.scenes[].lines` & `backdrop`
 * so the right-hand LivePlayPreview reflects every single line and cursor jump in 0ms!
 */
export function StoryFlowWorkspace({
  story,
  selectedNodeId,
  initialSubTab = 'graph',
  onSelectNode,
  onCursorFrameChange,
  onEdit,
  onExpandArc,
  onAskAi,
}: {
  story: CreatedStory
  selectedNodeId: string
  initialSubTab?: FlowSubTab | undefined
  onSelectNode: (id: string) => void
  onCursorFrameChange?: ((beatIndex: number) => void) | undefined
  onEdit: (change: (draft: CreatedStory) => CreatedStory) => void
  onExpandArc?: ((fromNodeId: string) => void) | undefined
  onAskAi?: ((prompt: string) => void) | null | undefined
}) {
  const { t } = useTranslation('studio')
  const [subTab, setSubTab] = useState<FlowSubTab>(initialSubTab)
  const [activePrologueIdx, setActivePrologueIdx] = useState(0)
  const [scriptModeByNode, setScriptModeByNode] = useState<Record<string, 'auto' | 'manual'>>({})
  const [graphSplitMode, setGraphSplitMode] = useState<'split' | 'graph-only' | 'editor-only'>(
    'split',
  )
  const [graphRatio, setGraphRatio] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('ep:studio:graphRatio'))
      return Number.isFinite(saved) && saved >= 24 && saved <= 72 ? saved : 46
    } catch {
      return 46
    }
  })
  const splitContainerRef = useRef<HTMLDivElement>(null)
  const splitDraggingRef = useRef(false)
  const [narrowPane, setNarrowPane] = useState(false)

  useEffect(() => {
    if (subTab !== 'graph') return
    const el = splitContainerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 900
      setNarrowPane(width < 640)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [subTab])

  const effectiveSplitMode: 'split' | 'graph-only' | 'editor-only' =
    narrowPane && graphSplitMode === 'split' ? 'editor-only' : graphSplitMode

  useEffect(() => {
    setSubTab(initialSubTab)
  }, [initialSubTab])

  const hasSagaGraph = Boolean(story.saga && story.saga.eventGraph.nodes.length > 0)

  const { flowNodes, flowEdges, startId } = useMemo(() => {
    if (hasSagaGraph && story.saga) {
      const nodes: StoryGraphNodeItem[] = story.saga.eventGraph.nodes.map((n) => ({
        id: n.id,
        title: n.title,
        subtitle: n.summary || `Act ${n.act}`,
        act: n.act,
        kind: (n.kind as EventNodeKind) ?? 'main',
        position: story.canvasLayout?.[n.id],
      }))
      const edges: StoryGraphEdgeItem[] = story.saga.eventGraph.edges.map((e, i) => ({
        id: `e-${e.from}-${e.to}-${i}`,
        from: e.from,
        to: e.to,
        label: e.conditionHint,
      }))
      return { flowNodes: nodes, flowEdges: edges, startId: story.saga.eventGraph.startNodeId }
    }
    const nodes: StoryGraphNodeItem[] = story.scenes.map((sc, i) => ({
      id: sc.id,
      title: sc.name,
      subtitle: sc.lines[0]?.say.slice(0, 44) || '',
      kind: i === 0 ? 'prologue' : 'main',
      position: story.canvasLayout?.[sc.id],
    }))
    const edges: StoryGraphEdgeItem[] = []
    for (const sc of story.scenes) {
      if (sc.after.kind === 'go' && sc.after.next !== 'finish') {
        edges.push({ id: `e-${sc.id}-${sc.after.next}`, from: sc.id, to: sc.after.next })
      } else if (sc.after.kind === 'ask') {
        sc.after.options.forEach((opt, idx) => {
          if (opt.next !== 'finish') {
            edges.push({
              id: `e-${sc.id}-${opt.next}-${idx}`,
              from: sc.id,
              to: opt.next,
              label: opt.label,
            })
          }
        })
      }
    }
    return { flowNodes: nodes, flowEdges: edges, startId: story.scenes[0]?.id }
  }, [hasSagaGraph, story.saga, story.scenes, story.canvasLayout])

  const activeId = selectedNodeId || startId || flowNodes[0]?.id || ''
  const activeSagaNode = story.saga?.eventGraph.nodes.find((n) => n.id === activeId)
  const activeScene = story.scenes.find((s) => s.id === activeId) ?? story.scenes[0]

  const activeNodeMode: 'auto' | 'manual' =
    activeSagaNode?.kind === 'prologue' ? 'manual' : (scriptModeByNode[activeId] ?? 'manual')

  // Serialize current scene lines into 1-line = 1-frame Directed Scene DSL so Editor & Preview share 1 source of truth.
  const activeSceneScript = useMemo(() => {
    if (activeScene) {
      return serializeSceneToDirectedScript(activeScene, {
        cast: story.cast,
        mediaAssets: story.mediaAssets,
      })
    }
    return activeSagaNode?.directorBrief ?? ''
  }, [activeScene, activeSagaNode, story.cast, story.mediaAssets])

  const applyDirectedScriptToScene = (rawScript: string, targetId: string) => {
    const parsed = parseDirectedSceneScript(rawScript, {
      cast: story.cast,
      mediaAssets: story.mediaAssets,
    })
    const fallbackBackdrop =
      activeScene?.backdrop ??
      activeSagaNode?.defaultBackdrop ??
      story.scenes[0]?.backdrop ??
      'backdrop.astra-grand-hall'
    const compiledLines =
      parsed.lines.length > 0
        ? parsed.lines.slice(0, 32).map((l) => ({
            ...(l.who ? { who: l.who } : {}),
            say: l.say.slice(0, 320),
            ...(l.pose ? { pose: l.pose } : {}),
          }))
        : [{ say: '' }]

    onEdit((draft) => {
      const hasMatchingScene = draft.scenes.some((s) => s.id === targetId)
      const nextScenes = hasMatchingScene
        ? draft.scenes.map((s) =>
            s.id === targetId
              ? {
                  ...s,
                  backdrop: parsed.backdrop ?? s.backdrop,
                  lines: compiledLines,
                }
              : s,
          )
        : [
            ...draft.scenes,
            {
              id: targetId,
              name: activeSagaNode?.title ?? targetId,
              backdrop: parsed.backdrop ?? fallbackBackdrop,
              lines: compiledLines,
              after: { kind: 'go' as const, next: 'finish' },
            },
          ]
      const nextSaga = draft.saga
        ? {
            ...draft.saga,
            eventGraph: {
              ...draft.saga.eventGraph,
              nodes: draft.saga.eventGraph.nodes.map((n) =>
                n.id === targetId
                  ? {
                      ...n,
                      defaultBackdrop: parsed.backdrop ?? n.defaultBackdrop,
                      directorBrief:
                        rawScript.trim().length >= 12 ? rawScript.slice(0, 1500) : n.directorBrief,
                    }
                  : n,
              ),
            },
          }
        : undefined
      return {
        ...draft,
        scenes: nextScenes,
        ...(nextSaga ? { saga: nextSaga } : {}),
      }
    })
  }

  const addNewEventNode = (kind: EventNodeKind) => {
    const nextNum = Math.max(story.scenes.length, story.saga?.eventGraph.nodes.length ?? 0) + 1
    const id = `event-${nextNum}-${Date.now().toString(36).slice(-3)}`
    const prevId = activeId || flowNodes.at(-1)?.id
    const defaultBackdrop =
      activeScene?.backdrop ??
      activeSagaNode?.defaultBackdrop ??
      story.scenes[0]?.backdrop ??
      'backdrop.astra-grand-hall'
    const labelPrefix =
      kind === 'ending'
        ? t('v6.nodeKindEndingMain')
        : kind === 'side_ending'
          ? t('v6.nodeKindEndingSide')
          : kind === 'side'
            ? t('v6.nodeKindSide')
            : t('v4.flow.newEvent')

    onEdit((draft) => {
      const nextScenes = [
        ...draft.scenes,
        {
          id,
          name: `${labelPrefix} ${nextNum}`,
          backdrop: defaultBackdrop,
          lines: [{ say: '' }],
          after: { kind: 'go' as const, next: 'finish' },
        },
      ]
      if (hasSagaGraph && draft.saga) {
        return {
          ...draft,
          scenes: nextScenes,
          saga: {
            ...draft.saga,
            eventGraph: {
              ...draft.saga.eventGraph,
              nodes: [
                ...draft.saga.eventGraph.nodes,
                {
                  id,
                  kind,
                  act: Math.max(1, activeSagaNode?.act ?? 1),
                  title: `${labelPrefix} ${nextNum}`,
                  summary: '',
                  directorBrief: t('v4.flow.defaultBrief'),
                  exitCriteria: t('v4.flow.defaultTrigger'),
                  minTurnsInNode: 1,
                  maxTurnsInNode: 6,
                  defaultBackdrop,
                  timeOfDay: 'noon',
                  defaultBgmMood: 'romance',
                  allowedCgIds: [],
                  featuredCastIds: draft.cast.slice(0, 2).map((c) => c.id),
                },
              ],
              edges: prevId
                ? [...draft.saga.eventGraph.edges, { from: prevId, to: id }]
                : draft.saga.eventGraph.edges,
            },
          },
        }
      }
      return {
        ...draft,
        scenes: nextScenes.map((s) =>
          s.id === prevId && s.after.kind === 'go' && s.after.next === 'finish'
            ? { ...s, after: { kind: 'go' as const, next: id } }
            : s,
        ),
      }
    })
    onSelectNode(id)
  }

  const handleConnectEdge = (from: string, to: string) => {
    if (from === to) return
    onEdit((draft) => {
      if (hasSagaGraph && draft.saga) {
        const exists = draft.saga.eventGraph.edges.some((e) => e.from === from && e.to === to)
        if (exists) return draft
        return {
          ...draft,
          saga: {
            ...draft.saga,
            eventGraph: {
              ...draft.saga.eventGraph,
              edges: [...draft.saga.eventGraph.edges, { from, to }],
            },
          },
        }
      }
      return {
        ...draft,
        scenes: draft.scenes.map((s) => {
          if (s.id !== from) return s
          if (s.after.kind === 'go') {
            return { ...s, after: { kind: 'go' as const, next: to } }
          }
          if (s.after.kind === 'ask' && s.after.options.length < 4) {
            const targetScene = draft.scenes.find((x) => x.id === to)
            return {
              ...s,
              after: {
                ...s.after,
                options: [
                  ...s.after.options,
                  {
                    id: `opt-${Date.now().toString(36)}`,
                    label: targetScene?.name ?? to,
                    next: to,
                  },
                ],
              },
            }
          }
          return s
        }),
      }
    })
  }

  const handleDeleteEdge = (from: string, to: string) => {
    onEdit((draft) => {
      if (hasSagaGraph && draft.saga) {
        return {
          ...draft,
          saga: {
            ...draft.saga,
            eventGraph: {
              ...draft.saga.eventGraph,
              edges: draft.saga.eventGraph.edges.filter((e) => !(e.from === from && e.to === to)),
            },
          },
        }
      }
      return {
        ...draft,
        scenes: draft.scenes.map((s) => {
          if (s.id !== from) return s
          if (s.after.kind === 'go' && s.after.next === to) {
            return { ...s, after: { kind: 'go' as const, next: 'finish' } }
          }
          if (s.after.kind === 'ask') {
            const remaining = s.after.options.filter((o) => o.next !== to)
            if (remaining.length >= 2) {
              return { ...s, after: { ...s.after, options: remaining } }
            }
            return { ...s, after: { kind: 'go' as const, next: remaining[0]?.next ?? 'finish' } }
          }
          return s
        }),
      }
    })
  }

  const handleMoveNode = (id: string, pos: { x: number; y: number }) => {
    onEdit((draft) => ({
      ...draft,
      canvasLayout: {
        ...(draft.canvasLayout ?? {}),
        [id]: pos,
      },
    }))
  }

  const outgoingEdges = useMemo(
    () => flowEdges.filter((e) => e.from === activeId),
    [flowEdges, activeId],
  )

  const prologues: StoryPrologue[] =
    story.prologues && story.prologues.length > 0
      ? story.prologues
      : [
          {
            id: 'prologue-1',
            title: story.scenes[0]?.name || t('v4.flow.prologueMain'),
            script: story.scenes[0]
              ? serializeSceneToDirectedScript(story.scenes[0], {
                  cast: story.cast,
                  mediaAssets: story.mediaAssets,
                })
              : '',
            choices:
              story.scenes[0]?.after.kind === 'ask'
                ? story.scenes[0].after.options.slice(0, 3).map((o) => o.label)
                : [],
            quest: '',
          },
        ]

  const currentPrologue: StoryPrologue = prologues[activePrologueIdx] ??
    prologues[0] ?? {
      id: 'prologue-1',
      title: t('v4.flow.prologueMain'),
      script: '',
      choices: [],
      quest: '',
    }

  const updatePrologue = (patch: Partial<StoryPrologue>) => {
    onEdit((draft) => {
      const list =
        draft.prologues && draft.prologues.length > 0 ? [...draft.prologues] : [...prologues]
      const updated = { ...currentPrologue, ...patch }
      list[activePrologueIdx] = updated

      // Single Source of Truth: sync Prologue #1 live into scenes[0] so Preview updates at 0ms!
      let nextScenes = draft.scenes
      if (activePrologueIdx === 0 && typeof patch.script === 'string' && draft.scenes[0]) {
        const parsed = parseDirectedSceneScript(patch.script, {
          cast: draft.cast,
          mediaAssets: draft.mediaAssets,
        })
        const lines =
          parsed.lines.length > 0
            ? parsed.lines.slice(0, 32).map((l) => ({
                ...(l.who ? { who: l.who } : {}),
                say: l.say.slice(0, 320),
                ...(l.pose ? { pose: l.pose } : {}),
              }))
            : [{ say: '' }]
        nextScenes = draft.scenes.map((sc, i) =>
          i === 0
            ? {
                ...sc,
                backdrop: parsed.backdrop ?? sc.backdrop,
                lines,
              }
            : sc,
        )
      }
      return { ...draft, prologues: list, scenes: nextScenes }
    })
  }

  const addPrologueVariant = () => {
    if (prologues.length >= 5) return
    const nextIdx = prologues.length
    onEdit((draft) => ({
      ...draft,
      prologues: [
        ...prologues,
        {
          id: `prologue-${nextIdx + 1}`,
          title: `${t('v4.flow.prologueTab')} ${nextIdx + 1}`,
          script: '',
          choices: [],
          quest: '',
        },
      ],
    }))
    setActivePrologueIdx(nextIdx)
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-ink">
      {/* Compact Frontia Workspace Header (no duplicate World/Prologue tabs — Left Sidebar is the single nav!) */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cream/[0.08] px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-caption font-semibold text-cream">
            {subTab === 'world'
              ? t('v4.flow.worldTab')
              : subTab === 'prologue'
                ? `${t('v4.flow.prologueTab')} (${prologues.length}/5)`
                : t('v4.flow.graphTab')}
          </span>
          {subTab === 'graph' && (
            <div className="inline-flex shrink-0 items-center rounded-md bg-cream/[0.05] p-0.5">
              {(narrowPane
                ? ([
                    ['graph-only', t('v6.paneGraphFull')],
                    ['editor-only', t('v6.paneEditorFull')],
                  ] as const)
                : ([
                    ['graph-only', t('v6.paneGraphFull')],
                    ['split', t('v6.paneSplit')],
                    ['editor-only', t('v6.paneEditorFull')],
                  ] as const)
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setGraphSplitMode(mode)}
                  className={`cursor-pointer whitespace-nowrap rounded-tail px-2 py-1 text-micro font-medium transition-colors ${
                    effectiveSplitMode === mode
                      ? 'bg-cream/[0.14] text-cream'
                      : 'text-cream/55 hover:text-cream'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onExpandArc && subTab === 'graph' && (
            <button
              type="button"
              onClick={() => onExpandArc(activeId)}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md bg-marquee/15 px-3 py-1.5 text-caption font-medium text-marquee transition-colors hover:bg-marquee/25"
            >
              <IconSparkles size={14} />
              {t('v4.flow.expandArc')}
            </button>
          )}
        </div>
      </div>

      {subTab === 'graph' && (
        <div ref={splitContainerRef} className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left: Resizable Interactive Drag-and-Connect React Flow Graph */}
          {effectiveSplitMode !== 'editor-only' && (
            <div
              style={
                effectiveSplitMode === 'split'
                  ? { flexBasis: `${graphRatio}%` }
                  : { flexBasis: '100%' }
              }
              className="min-h-0 min-w-0 shrink-0 grow-0 border-b border-cream/[0.08] md:border-r md:border-b-0"
            >
              <StoryFlowGraph
                nodes={flowNodes}
                edges={flowEdges}
                startNodeId={startId}
                selectedId={activeId}
                onSelect={onSelectNode}
                onAddNode={addNewEventNode}
                onConnectEdge={handleConnectEdge}
                onDeleteEdge={handleDeleteEdge}
                onMoveNode={handleMoveNode}
              />
            </div>
          )}

          {/* Drag Resize Handle between Graph and Node Inspector */}
          {effectiveSplitMode === 'split' && (
            <button
              type="button"
              aria-label={t('v6.resizeGraphSplit')}
              title={t('v6.resizeGraphSplit')}
              onDoubleClick={() => {
                setGraphRatio(46)
                try {
                  window.localStorage.removeItem('ep:studio:graphRatio')
                } catch {}
              }}
              onPointerDown={(e) => {
                e.preventDefault()
                splitDraggingRef.current = true
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                if (!splitDraggingRef.current || !splitContainerRef.current) return
                const rect = splitContainerRef.current.getBoundingClientRect()
                if (rect.width <= 0) return
                const pct = Math.max(
                  24,
                  Math.min(72, Math.round(((e.clientX - rect.left) / rect.width) * 100)),
                )
                setGraphRatio(pct)
                try {
                  window.localStorage.setItem('ep:studio:graphRatio', String(pct))
                } catch {}
              }}
              onPointerUp={(e) => {
                splitDraggingRef.current = false
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
              }}
              onPointerCancel={() => {
                splitDraggingRef.current = false
              }}
              className="group hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center bg-transparent transition-colors hover:bg-marquee/35 md:flex"
            >
              <span className="h-8 w-0.5 rounded-pill bg-cream/20 transition-colors group-hover:bg-marquee" />
            </button>
          )}

          {/* Center: Single-Source-of-Truth Frontia Node Inspector */}
          {effectiveSplitMode !== 'graph-only' && (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4 [scrollbar-width:thin]">
              <div className="flex items-center justify-between gap-2">
                <input
                  value={activeSagaNode?.title ?? activeScene?.name ?? ''}
                  onChange={(e) => {
                    const val = e.target.value
                    onEdit((draft) => {
                      const nextScenes = draft.scenes.map((s) =>
                        s.id === activeId ? { ...s, name: val } : s,
                      )
                      const nextSaga = draft.saga
                        ? {
                            ...draft.saga,
                            eventGraph: {
                              ...draft.saga.eventGraph,
                              nodes: draft.saga.eventGraph.nodes.map((n) =>
                                n.id === activeId ? { ...n, title: val } : n,
                              ),
                            },
                          }
                        : undefined
                      return {
                        ...draft,
                        scenes: nextScenes,
                        ...(nextSaga ? { saga: nextSaga } : {}),
                      }
                    })
                  }}
                  className="min-w-0 flex-1 rounded-sm bg-transparent text-lead font-semibold text-cream focus:bg-cream/[0.05] focus:px-2 focus:outline-none"
                />
                {onAskAi && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskAi(
                        t('v4.flow.askAiPolishNode', {
                          title: activeSagaNode?.title ?? activeScene?.name ?? '',
                        }),
                      )
                    }
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-cream/[0.07] px-2.5 py-1 text-micro font-medium text-cream/85 hover:bg-cream/[0.12]"
                  >
                    <IconSparkles size={13} />
                    {t('v4.flow.aiPolish')}
                  </button>
                )}
              </div>

              {/* Auto-Direct vs Manual Script Mode Toggle (Frontia style) */}
              {activeSagaNode && activeSagaNode.kind !== 'prologue' && (
                <div className="inline-flex self-start rounded-md bg-cream/[0.05] p-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setScriptModeByNode((prev) => ({ ...prev, [activeId]: 'manual' }))
                    }
                    className={`cursor-pointer rounded-sm px-2.5 py-1 text-micro font-medium transition-colors ${
                      activeNodeMode === 'manual'
                        ? 'bg-cream/[0.14] text-cream'
                        : 'text-cream/55 hover:text-cream'
                    }`}
                  >
                    {t('v6.modeManualScript')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScriptModeByNode((prev) => ({ ...prev, [activeId]: 'auto' }))}
                    className={`cursor-pointer rounded-sm px-2.5 py-1 text-micro font-medium transition-colors ${
                      activeNodeMode === 'auto'
                        ? 'bg-marquee/20 text-marquee'
                        : 'text-cream/55 hover:text-cream'
                    }`}
                  >
                    {t('v6.modeAutoDirect')}
                  </button>
                </div>
              )}

              {/* Trigger */}
              {activeSagaNode && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 text-caption font-medium text-cream/80">
                    <span>{t('v4.flow.triggerLabel')}</span>
                    <FieldHelpTip
                      text={t('v4.flow.triggerHelp')}
                      example={t('v4.flow.triggerExample')}
                    />
                  </div>
                  <input
                    value={activeSagaNode.exitCriteria}
                    onChange={(e) => {
                      const val = e.target.value
                      onEdit((draft) => {
                        if (!draft.saga) return draft
                        return {
                          ...draft,
                          saga: {
                            ...draft.saga,
                            eventGraph: {
                              ...draft.saga.eventGraph,
                              nodes: draft.saga.eventGraph.nodes.map((n) =>
                                n.id === activeId ? { ...n, exitCriteria: val } : n,
                              ),
                            },
                          },
                        }
                      })
                    }}
                    placeholder={t('v4.flow.triggerExample')}
                    className="h-10 rounded-md bg-cream/[0.05] px-3 text-small text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
                  />
                </div>
              )}

              {/* Directed Scene Script (0ms Live Synced to Preview — single clean header inside editor) */}
              {activeNodeMode === 'manual' ? (
                <div className="flex flex-col gap-1.5">
                  <DirectedSceneEditor
                    value={activeSceneScript}
                    cast={story.cast}
                    mediaAssets={story.mediaAssets}
                    placeholder={t('v4.flow.guidePlaceholder')}
                    onChange={(nextScript) => applyDirectedScriptToScene(nextScript, activeId)}
                    onCursorFrameChange={onCursorFrameChange}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <p className="rounded-md bg-marquee/10 px-3 py-2 text-micro text-marquee">
                    {t('v6.autoDirectHint')}
                  </p>
                  <textarea
                    rows={5}
                    maxLength={1500}
                    value={activeSagaNode?.directorBrief ?? ''}
                    onChange={(e) => {
                      const val = e.target.value
                      onEdit((draft) => {
                        if (!draft.saga) return draft
                        return {
                          ...draft,
                          saga: {
                            ...draft.saga,
                            eventGraph: {
                              ...draft.saga.eventGraph,
                              nodes: draft.saga.eventGraph.nodes.map((n) =>
                                n.id === activeId ? { ...n, directorBrief: val } : n,
                              ),
                            },
                          },
                        }
                      })
                    }}
                    placeholder={t('v4.flow.guidePlaceholder')}
                    className="w-full rounded-md bg-cream/[0.05] p-3 text-small leading-relaxed text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
                  />
                </div>
              )}

              {/* Frontia-style Next Events Card List with Inline Trigger Editing */}
              <div className="flex flex-col gap-2 rounded-md border border-cream/[0.08] bg-cream/[0.02] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-caption font-semibold text-cream/80">
                    {t('v6.nextEventsHeading')} ({outgoingEdges.length})
                  </span>
                </div>
                {outgoingEdges.length === 0 ? (
                  <p className="text-micro text-cream/45">{t('v6.noNextEvents')}</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {outgoingEdges.map((edge) => {
                      const targetNode = flowNodes.find((n) => n.id === edge.to)
                      return (
                        <div
                          key={edge.id}
                          className="flex flex-col gap-1.5 rounded-sm border border-cream/[0.1] bg-ink p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectNode(edge.to)}
                              className="cursor-pointer truncate text-caption font-semibold text-marquee hover:underline"
                            >
                              → {targetNode?.title ?? edge.to}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEdge(edge.from, edge.to)}
                              className="cursor-pointer text-micro text-cream/45 hover:text-onair"
                            >
                              {t('v6.disconnectEdge')}
                            </button>
                          </div>
                          {hasSagaGraph && (
                            <input
                              value={edge.label ?? ''}
                              maxLength={140}
                              onChange={(e) => {
                                const nextHint = e.target.value
                                onEdit((draft) => {
                                  if (!draft.saga) return draft
                                  return {
                                    ...draft,
                                    saga: {
                                      ...draft.saga,
                                      eventGraph: {
                                        ...draft.saga.eventGraph,
                                        edges: draft.saga.eventGraph.edges.map((ed) =>
                                          ed.from === edge.from && ed.to === edge.to
                                            ? {
                                                ...ed,
                                                ...(nextHint.trim()
                                                  ? { conditionHint: nextHint }
                                                  : { conditionHint: undefined }),
                                              }
                                            : ed,
                                        ),
                                      },
                                    },
                                  }
                                })
                              }}
                              placeholder={t('v4.flow.triggerExample')}
                              className="h-8 rounded-sm bg-cream/[0.04] px-2.5 text-micro text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/25 focus:outline-none"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Event World Prompt Override */}
              {activeSagaNode && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 text-caption font-medium text-cream/80">
                    <span>{t('v4.flow.eventOverrideLabel')}</span>
                    <FieldHelpTip text={t('v4.flow.eventOverrideHelp')} />
                  </div>
                  <textarea
                    rows={3}
                    maxLength={7500}
                    value={story.eventPromptOverrides?.[activeId] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value
                      onEdit((draft) => {
                        const next = { ...(draft.eventPromptOverrides ?? {}) }
                        if (val.trim()) next[activeId] = val
                        else delete next[activeId]
                        return { ...draft, eventPromptOverrides: next }
                      })
                    }}
                    placeholder={t('v4.flow.eventOverridePlaceholder')}
                    className="w-full rounded-md bg-cream/[0.04] p-3 text-caption text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'world' && (
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 overflow-y-auto p-5 [scrollbar-width:thin]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <h2 className="text-lead font-semibold text-cream">{t('v4.flow.worldHeading')}</h2>
              <FieldHelpTip text={t('v4.flow.worldHelp')} />
            </div>
            <span className="font-mono text-micro text-cream/45 tabular-nums">
              {(story.saga?.worldBible.premise ?? story.synopsis ?? '').length} / 7,500
            </span>
          </div>
          <textarea
            rows={14}
            maxLength={7500}
            value={story.saga?.worldBible.premise ?? story.synopsis ?? ''}
            onChange={(e) => {
              const val = e.target.value
              const singleLineSynopsis = val
                .replace(/[\r\n\t]+/g, ' ')
                .replace(/\s{2,}/g, ' ')
                .trim()
                .slice(0, 3750)
              onEdit((draft) => ({
                ...draft,
                synopsis: singleLineSynopsis,
                ...(draft.saga
                  ? {
                      saga: {
                        ...draft.saga,
                        worldBible: { ...draft.saga.worldBible, premise: val.slice(0, 7500) },
                      },
                    }
                  : {}),
              }))
            }}
            placeholder={t('v4.flow.worldPlaceholder')}
            className="w-full rounded-md bg-cream/[0.04] p-4 text-small leading-relaxed text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
          />
        </div>
      )}

      {subTab === 'prologue' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[200px_1fr]">
          {/* Prologue variant list (1/5) */}
          <div className="flex flex-col gap-2 border-r border-cream/[0.08] p-3">
            <div className="flex items-center justify-between">
              <span className="text-caption font-medium text-cream/65">
                {t('v4.flow.prologueTab')} {prologues.length}/5
              </span>
              {prologues.length < 5 && (
                <button
                  type="button"
                  onClick={addPrologueVariant}
                  className="cursor-pointer rounded-sm bg-cream/[0.08] p-1 text-cream hover:bg-cream/[0.14]"
                >
                  <IconPlus size={14} />
                </button>
              )}
            </div>
            {prologues.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePrologueIdx(idx)}
                className={`cursor-pointer rounded-md px-3 py-2 text-left text-small transition-colors ${
                  idx === activePrologueIdx
                    ? 'bg-cream/[0.1] font-medium text-cream'
                    : 'text-cream/60 hover:bg-cream/[0.05] hover:text-cream'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>

          {/* Numbered Stepper Editor with Live-Synced DirectedSceneEditor */}
          <div className="flex flex-col gap-5 overflow-y-auto p-5 [scrollbar-width:thin]">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-small font-medium text-cream">
                <span className="flex size-5 items-center justify-center rounded-pill bg-cream/[0.12] text-micro">
                  1
                </span>
                <span>{t('v4.flow.prologueScript')}</span>
                <span className="text-marquee">*</span>
                <FieldHelpTip text={t('v4.flow.prologueScriptHelp')} example="{bg::Lobby}" />
              </div>
              <DirectedSceneEditor
                value={currentPrologue.script}
                cast={story.cast}
                mediaAssets={story.mediaAssets}
                placeholder={t('v4.flow.guidePlaceholder')}
                onChange={(script) => updatePrologue({ script })}
                onCursorFrameChange={activePrologueIdx === 0 ? onCursorFrameChange : undefined}
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 text-small font-medium text-cream">
                <span className="flex size-5 items-center justify-center rounded-pill bg-cream/[0.12] text-micro">
                  2
                </span>
                <span>{t('v4.flow.prologueChoices')}</span>
                <FieldHelpTip text={t('v4.flow.prologueChoicesHelp')} />
              </div>
              {[0, 1, 2].map((i) => (
                <input
                  key={i}
                  maxLength={500}
                  value={currentPrologue.choices[i] ?? ''}
                  onChange={(e) => {
                    const next = [...currentPrologue.choices]
                    next[i] = e.target.value
                    updatePrologue({ choices: next.filter((c) => c.trim().length > 0) })
                  }}
                  placeholder={`${t('v4.flow.choicePlaceholder')} ${i + 1}`}
                  className="h-10 rounded-md bg-cream/[0.05] px-3 text-small text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
                />
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-small font-medium text-cream">
                <span className="flex size-5 items-center justify-center rounded-pill bg-cream/[0.12] text-micro">
                  3
                </span>
                <span>{t('v4.flow.questLabel')}</span>
                <FieldHelpTip text={t('v4.flow.questHelp')} />
              </div>
              <input
                maxLength={120}
                value={currentPrologue.quest}
                onChange={(e) => updatePrologue({ quest: e.target.value })}
                placeholder={t('v4.flow.questPlaceholder')}
                className="h-10 rounded-md bg-cream/[0.05] px-3 text-small text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
