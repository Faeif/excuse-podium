import type { CreatedStory, StoryPrologue } from '@ep/contracts'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type FlowGraphEdge,
  type FlowGraphNode,
  VerticalEventFlowGraph,
} from '../../components/VerticalEventFlowGraph.tsx'
import { FieldHelpTip } from '../../ui/FieldHelpTip.tsx'
import { IconPlus, IconSparkles } from '../../ui/StudioIcons.tsx'

/**
 * Tab 1: Unified "Story & Flow" Workspace (Frontia-style Vertical Event Graph + Node Inspector + World + Prologues 1/5).
 * Zero overlap with the persistent right LivePlayPreview pane.
 */
export function StoryFlowWorkspace({
  story,
  selectedNodeId,
  onSelectNode,
  onEdit,
  onExpandArc,
  onAskAi,
}: {
  story: CreatedStory
  selectedNodeId: string
  onSelectNode: (id: string) => void
  onEdit: (change: (draft: CreatedStory) => CreatedStory) => void
  onExpandArc?: ((fromNodeId: string) => void) | undefined
  onAskAi?: ((prompt: string) => void) | null | undefined
}) {
  const { t } = useTranslation('studio')
  const [subTab, setSubTab] = useState<'graph' | 'world' | 'prologue'>('graph')
  const [atQuery, setAtQuery] = useState<string | null>(null)
  const [activePrologueIdx, setActivePrologueIdx] = useState(0)

  const hasSagaGraph = Boolean(story.saga && story.saga.eventGraph.nodes.length > 0)

  const { flowNodes, flowEdges, startId } = useMemo(() => {
    if (hasSagaGraph && story.saga) {
      const nodes: FlowGraphNode[] = story.saga.eventGraph.nodes.map((n) => ({
        id: n.id,
        title: n.title,
        subtitle: n.summary || `Act ${n.act}`,
        actLabel: `Act ${n.act}`,
        kind: n.kind,
        unlocked: true,
      }))
      const edges: FlowGraphEdge[] = story.saga.eventGraph.edges.map((e) => ({
        from: e.from,
        to: e.to,
        label: e.conditionHint,
      }))
      return { flowNodes: nodes, flowEdges: edges, startId: story.saga.eventGraph.startNodeId }
    }
    const nodes: FlowGraphNode[] = story.scenes.map((sc, i) => ({
      id: sc.id,
      title: sc.name,
      subtitle: sc.lines[0]?.say.slice(0, 44) || '',
      kind: i === 0 ? 'prologue' : 'scene',
      unlocked: true,
    }))
    const edges: FlowGraphEdge[] = []
    for (const sc of story.scenes) {
      if (sc.after.kind === 'go' && sc.after.next !== 'finish') {
        edges.push({ from: sc.id, to: sc.after.next })
      } else if (sc.after.kind === 'ask') {
        for (const opt of sc.after.options) {
          if (opt.next !== 'finish') edges.push({ from: sc.id, to: opt.next, label: opt.label })
        }
      }
    }
    return { flowNodes: nodes, flowEdges: edges, startId: story.scenes[0]?.id }
  }, [hasSagaGraph, story.saga, story.scenes])

  const activeId = selectedNodeId || startId || flowNodes[0]?.id || ''
  const activeSagaNode = story.saga?.eventGraph.nodes.find((n) => n.id === activeId)
  const activeScene = story.scenes.find((s) => s.id === activeId) ?? story.scenes[0]

  const mediaSuggestions = useMemo(() => {
    const media = (story.mediaAssets ?? []).map((m) => `{bg::${m.name}}`)
    const cast = story.cast.map((c) => `${c.name}::""`)
    return [...media, ...cast]
  }, [story.mediaAssets, story.cast])

  const addNewEventNode = () => {
    if (hasSagaGraph && story.saga) {
      const nextNum = story.saga.eventGraph.nodes.length + 1
      const id = `event-${nextNum}-${Date.now().toString(36).slice(-3)}`
      const prevId = activeId || story.saga.eventGraph.nodes.at(-1)?.id
      onEdit((draft) => {
        if (!draft.saga) return draft
        return {
          ...draft,
          saga: {
            ...draft.saga,
            eventGraph: {
              ...draft.saga.eventGraph,
              nodes: [
                ...draft.saga.eventGraph.nodes,
                {
                  id,
                  kind: 'main',
                  act: Math.max(1, activeSagaNode?.act ?? 1),
                  title: `${t('v4.flow.newEvent')} ${nextNum}`,
                  summary: '',
                  directorBrief: t('v4.flow.defaultBrief'),
                  exitCriteria: t('v4.flow.defaultTrigger'),
                  minTurnsInNode: 1,
                  maxTurnsInNode: 6,
                  defaultBackdrop:
                    activeSagaNode?.defaultBackdrop ??
                    draft.scenes[0]?.backdrop ??
                    'backdrop.astra-grand-hall',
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
      })
      onSelectNode(id)
      return
    }
    const nextNum = story.scenes.length + 1
    const id = `scene-${nextNum}`
    onEdit((draft) => ({
      ...draft,
      scenes: [
        ...draft.scenes,
        {
          id,
          name: `${t('v4.flow.newEvent')} ${nextNum}`,
          backdrop: draft.scenes[0]?.backdrop ?? 'backdrop.astra-grand-hall',
          lines: [{ say: '' }],
          after: { kind: 'go', next: 'finish' },
        },
      ],
    }))
    onSelectNode(id)
  }

  const prologues: StoryPrologue[] =
    story.prologues && story.prologues.length > 0
      ? story.prologues
      : [
          {
            id: 'prologue-1',
            title: story.scenes[0]?.name || t('v4.flow.prologueMain'),
            script: (story.scenes[0]?.lines ?? [])
              .map((l) => (l.who ? `${l.who}::"${l.say}"` : l.say))
              .join('\n'),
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
      list[activePrologueIdx] = { ...currentPrologue, ...patch }
      return { ...draft, prologues: list }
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
      {/* Clean Sub-Nav */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cream/[0.08] px-4 py-2">
        <div className="inline-flex rounded-md bg-cream/[0.05] p-0.5">
          {(
            [
              ['graph', t('v4.flow.graphTab')],
              ['world', t('v4.flow.worldTab')],
              ['prologue', `${t('v4.flow.prologueTab')} (${prologues.length}/5)`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`cursor-pointer rounded-sm px-3 py-1.5 text-caption font-medium transition-colors ${
                subTab === id ? 'bg-cream/[0.12] text-cream' : 'text-cream/55 hover:text-cream'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {onExpandArc && (
          <button
            type="button"
            onClick={() => onExpandArc(activeId)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-marquee/15 px-3 py-1.5 text-caption font-medium text-marquee transition-colors hover:bg-marquee/25"
          >
            <IconSparkles size={14} />
            {t('v4.flow.expandArc')}
          </button>
        )}
      </div>

      {subTab === 'graph' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(250px,0.95fr)_minmax(290px,1.05fr)]">
          {/* Left: Vertical Compact Event Graph */}
          <div className="min-h-0 border-r border-cream/[0.08]">
            <VerticalEventFlowGraph
              nodes={flowNodes}
              edges={flowEdges}
              startNodeId={startId}
              selectedId={activeId}
              mode="studio"
              graphLabel={t('v4.flow.viewGraph')}
              listLabel={t('v4.flow.viewList')}
              addLabel={t('v4.flow.addEvent')}
              onSelect={(n) => onSelectNode(n.id)}
              onAddNode={addNewEventNode}
            />
          </div>

          {/* Center: Clean Frontia-Style Node Inspector */}
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 [scrollbar-width:thin]">
            <div className="flex items-center justify-between gap-2">
              <input
                value={activeSagaNode?.title ?? activeScene?.name ?? ''}
                onChange={(e) => {
                  const val = e.target.value
                  onEdit((draft) => {
                    if (hasSagaGraph && draft.saga) {
                      return {
                        ...draft,
                        saga: {
                          ...draft.saga,
                          eventGraph: {
                            ...draft.saga.eventGraph,
                            nodes: draft.saga.eventGraph.nodes.map((n) =>
                              n.id === activeId ? { ...n, title: val } : n,
                            ),
                          },
                        },
                      }
                    }
                    return {
                      ...draft,
                      scenes: draft.scenes.map((s) =>
                        s.id === activeId ? { ...s, name: val } : s,
                      ),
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

            {/* Director Guide / Script with @ asset autocomplete */}
            <div className="relative flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-caption font-medium text-cream/80">
                  <span>{t('v4.flow.guideLabel')}</span>
                  <FieldHelpTip text={t('v4.flow.guideHelp')} example="{bg::Cafe}" />
                </div>
                <span className="text-micro text-cream/40">{t('v4.flow.atHint')}</span>
              </div>
              <textarea
                rows={7}
                value={
                  activeSagaNode?.directorBrief ??
                  (activeScene?.lines ?? [])
                    .map((l) => (l.who ? `${l.who}::"${l.say}"` : l.say))
                    .join('\n')
                }
                onChange={(e) => {
                  const val = e.target.value
                  const match = val.match(/@([^\s]*)$/)
                  setAtQuery(match ? (match[1] ?? '') : null)
                  onEdit((draft) => {
                    if (hasSagaGraph && draft.saga) {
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
                    }
                    const parsedLines = val
                      .split('\n')
                      .filter((r) => r.trim().length > 0)
                      .slice(0, 16)
                      .map((row) => {
                        const m = row.match(/^([^:]+)::"?(.+?)"?$/)
                        if (m?.[1] && m[2]) {
                          const who = draft.cast.find(
                            (c) => c.id === m[1]?.trim() || c.name === m[1]?.trim(),
                          )?.id
                          return { ...(who ? { who } : {}), say: m[2].slice(0, 320) }
                        }
                        return { say: row.slice(0, 320) }
                      })
                    return {
                      ...draft,
                      scenes: draft.scenes.map((s) =>
                        s.id === activeId
                          ? { ...s, lines: parsedLines.length > 0 ? parsedLines : [{ say: '' }] }
                          : s,
                      ),
                    }
                  })
                }}
                placeholder={t('v4.flow.guidePlaceholder')}
                className="w-full rounded-md bg-cream/[0.05] p-3 font-sans text-small leading-relaxed text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
              />
              {atQuery !== null && mediaSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 rounded-md border border-cream/15 bg-ink-soft p-2">
                  {mediaSuggestions
                    .filter((tag) => tag.toLowerCase().includes(atQuery.toLowerCase()))
                    .slice(0, 6)
                    .map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setAtQuery(null)
                          if (hasSagaGraph && activeSagaNode) {
                            const nextText = activeSagaNode.directorBrief.replace(/@[^\s]*$/, tag)
                            onEdit((draft) =>
                              draft.saga
                                ? {
                                    ...draft,
                                    saga: {
                                      ...draft.saga,
                                      eventGraph: {
                                        ...draft.saga.eventGraph,
                                        nodes: draft.saga.eventGraph.nodes.map((n) =>
                                          n.id === activeId ? { ...n, directorBrief: nextText } : n,
                                        ),
                                      },
                                    },
                                  }
                                : draft,
                            )
                          }
                        }}
                        className="cursor-pointer rounded-sm bg-cream/[0.08] px-2 py-1 font-mono text-micro text-marquee hover:bg-cream/[0.15]"
                      >
                        {tag}
                      </button>
                    ))}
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
              {(story.saga?.worldBible.premise ?? story.synopsis ?? '').length} / 1200
            </span>
          </div>
          <textarea
            rows={12}
            value={story.saga?.worldBible.premise ?? story.synopsis ?? ''}
            onChange={(e) => {
              const val = e.target.value
              onEdit((draft) => ({
                ...draft,
                synopsis: val.slice(0, 600),
                ...(draft.saga
                  ? {
                      saga: {
                        ...draft.saga,
                        worldBible: { ...draft.saga.worldBible, premise: val.slice(0, 1200) },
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

          {/* Numbered Stepper Editor (Frontia 11_editor_prologue.png) */}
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
              <textarea
                rows={8}
                value={currentPrologue.script}
                onChange={(e) => updatePrologue({ script: e.target.value })}
                placeholder={t('v4.flow.guidePlaceholder')}
                className="w-full rounded-md bg-cream/[0.05] p-3 text-small leading-relaxed text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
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
