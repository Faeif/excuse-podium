import {
  evaluateProductionQuality,
  findStoryProblems,
  type StoryBuildJobSnapshot,
} from '@ep/contracts'
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearch } from 'wouter'
import { Button } from '../../ui/Button.tsx'
import { Splitter } from '../../ui/Splitter.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import {
  IconMapBranch,
  IconPalette,
  IconPanelLeft,
  IconPanelRight,
  IconRedo,
  IconSliders,
  IconUndo,
} from '../../ui/StudioIcons.tsx'
import { Dot } from '../connections/AppStatus.tsx'
import { useConnections } from '../connections/connectionsApi.ts'
import { listBuildJobs, startBuildJob, streamBuildJob } from '../create/buildApi.ts'
import { fetchMyStory } from '../create/madeStories.ts'
import { loginPath } from '../entry/returnPath.ts'
import { useLibrary } from '../library/libraryApi.ts'
import { PANEL, updatePreferences, usePreferences } from '../settings/preferencesStore.ts'
import type { Idea } from '../story-chat/chatLog.ts'
import { BuildProgressTheater } from './BuildProgressTheater.tsx'
import { CastPanel } from './CastPanel.tsx'
import { CoverPanel } from './CoverPanel.tsx'
import { SagaBoardCanvas } from './canvas/SagaBoardCanvas.tsx'
import { DirectPanel } from './DirectPanel.tsx'
import { DockEdge } from './DockEdge.tsx'
import { EndingsPanel } from './EndingsPanel.tsx'
import { ItemsPanel } from './ItemsPanel.tsx'
import { PanelHeading } from './Labelled.tsx'
import { LivePlayPreview } from './LivePlayPreview.tsx'
import { MediaMatrixWorkspace } from './MediaMatrixWorkspace.tsx'
import { MetersPanel } from './MetersPanel.tsx'
import { PublishDialog } from './PublishDialog.tsx'
import { RulesPanel } from './RulesPanel.tsx'
import { ScenePanel } from './ScenePanel.tsx'
import { SettingsPublishWorkspace } from './SettingsPublishWorkspace.tsx'
import { ShortcutsDialog } from './ShortcutsDialog.tsx'
import { StoryFlowWorkspace } from './StoryFlowWorkspace.tsx'
import { StoryMap } from './StoryMap.tsx'
import { StudioChat, useStudioChat } from './StudioChat.tsx'
import { StudioStage } from './StudioStage.tsx'
import {
  chosenLine,
  moveTo,
  type Spot,
  STUDIO_TABS,
  StudioContext,
  type StudioTab,
} from './studioContext.ts'
import { useLineTools } from './useLineTools.ts'
import { useShortcuts } from './useShortcuts.ts'
import { type Opening, useStudio } from './useStudio.ts'

const PANELS = {
  scenes: ScenePanel,
  cast: CastPanel,
  items: ItemsPanel,
  meters: MetersPanel,
  endings: EndingsPanel,
  rules: RulesPanel,
  cover: CoverPanel,
} as const

const TAB_STICKER = {
  chat: 'sticker.sparkles',
  scenes: 'sticker.clapper',
  cast: 'sticker.masks',
  items: 'sticker.tools',
  meters: 'sticker.heart',
  endings: 'sticker.trophy',
  rules: 'sticker.gear',
  cover: 'sticker.star',
} as const

type PrimaryWorkspaceTab = 'flow' | 'media' | 'settings'

interface StudioProps {
  opening: Opening
  signedIn: boolean
  idea?: Idea | null
  onAdded: (id: string) => void
}

/**
 * Unified Base44/Lovable × Frontia Co-Director Studio:
 * - Zero-overlap 3 primary tabs (`Story & Flow` | `Cast & Media` | `Settings & Publish`)
 * - Collapsible Left AI Co-Director Rail (chat + inline Plan/Progress/Publish cards)
 * - Persistent Right Live Playable Preview Pane (9:16 mobile / 16:9 desktop + Point-and-Edit)
 * - Opt-in `Pro` mode preserving classic 8-panel editor + 120fps SagaBoardCanvas + MCP sync
 */
export function Studio({ opening, signedIn, idea, onAdded }: StudioProps) {
  const { t, i18n } = useTranslation('studio')
  const [, navigate] = useLocation()
  const search = useSearch()
  const query = new URLSearchParams(search)
  const initialJobId = query.get('job')
  const wantsPublishTab = query.get('publish') === '1'
  const wantsLegacyCanvas = query.get('mode') === 'canvas'

  const [primaryTab, setPrimaryTab] = useState<PrimaryWorkspaceTab>(
    wantsPublishTab ? 'settings' : 'flow',
  )
  const [proMode, setProMode] = useState<'off' | 'classic' | 'canvas'>(
    wantsLegacyCanvas ? 'canvas' : 'off',
  )
  const [showAiRail, setShowAiRail] = useState(Boolean(idea) || query.get('mode') === 'plan')
  const [showPreview, setShowPreview] = useState(true)
  const [aiWidth, setAiWidth] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('ep:studio:aiWidth'))
      return Number.isFinite(saved) && saved >= 260 && saved <= 540 ? saved : 340
    } catch {
      return 340
    }
  })
  const [previewWidth, setPreviewWidth] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('ep:studio:previewWidth'))
      return Number.isFinite(saved) && saved >= 300 && saved <= 780 ? saved : 420
    } catch {
      return 420
    }
  })
  const [draggingPane, setDraggingPane] = useState<'ai' | 'preview' | null>(null)
  const [mobilePane, setMobilePane] = useState<'ai' | 'flow' | 'media' | 'preview'>(
    idea ? 'ai' : 'flow',
  )
  const [selectedNodeId, setSelectedNodeId] = useState<string>('')

  const [activeJobId, setActiveJobId] = useState<string | null>(initialJobId)
  const [buildJob, setBuildJob] = useState<StoryBuildJobSnapshot | null>(null)

  const { state: connections } = useConnections(signedIn)
  const isShared = typeof connections === 'object' && connections.apps.length > 0
  const studio = useStudio(opening, { signedIn, isShared, onAdded })
  const { story, edit, persist, setSaved, status, savedAt, undo, redo } = studio

  const [spot, setSpot] = useState<Spot>({
    tab: idea ? 'chat' : 'scenes',
    hand: 'scenes',
    scene: '',
    line: 0,
    cast: '',
    ending: '',
    thing: '',
    item: '',
    directing: null,
    mover: '',
    frame: 0,
    replay: 0,
    picked: [],
    asPhone: false,
    isWide: false,
  })
  const goTo = useCallback((next: Parameters<typeof moveTo>[1]) => {
    setSpot((current) => moveTo(current, next))
  }, [])

  const [publishingModal, setPublishingModal] = useState(false)
  const [isHelping, setHelping] = useState(false)
  const problems = useMemo(() => findStoryProblems(story), [story])
  const readiness = useMemo(() => evaluateProductionQuality(story), [story])
  const library = useLibrary(signedIn)
  const onDrawn = () => void library.refresh()
  const { chat, offer } = useStudioChat({ studio, idea, goTo, onDrawn })
  const { isWorking } = chat

  // Auto-detect an active build job even when navigating back to /create/:id without ?job=
  const savedStoryId = studio.saved?.id
  useEffect(() => {
    if (!signedIn || !savedStoryId || activeJobId) return
    let alive = true
    void listBuildJobs(savedStoryId).then((jobs) => {
      if (!alive) return
      const live = jobs.find((j) => j.status === 'queued' || j.status === 'running')
      if (live) {
        setBuildJob(live)
        setActiveJobId(live.id)
      }
    })
    return () => {
      alive = false
    }
  }, [signedIn, savedStoryId, activeJobId])

  // Keep latest callbacks in a ref so the SSE effect depends ONLY on [activeJobId]
  // (prevents tearing down & re-opening EventSource on every setBuildJob re-render!)
  const buildCallbacksRef = useRef({
    edit,
    setSaved,
    refreshLibrary: library.refresh,
  })
  buildCallbacksRef.current = { edit, setSaved, refreshLibrary: library.refresh }

  // Stream live 6-stage Autonomous Build Job over SSE (keeps Cloud Run at 100% unthrottled CPU!)
  useEffect(() => {
    if (!activeJobId) return
    let alive = true
    let handledTerminal = false
    const stop = streamBuildJob(activeJobId, (snap) => {
      if (!alive) return
      setBuildJob(snap)
      if (snap.status === 'completed' && !handledTerminal) {
        handledTerminal = true
        window.history.replaceState(null, '', `/create/${snap.storyId}`)
        void Promise.all([
          fetchMyStory(snap.storyId).catch(() => null),
          buildCallbacksRef.current.refreshLibrary().catch(() => undefined),
        ]).then(([fresh]) => {
          if (alive && fresh) {
            buildCallbacksRef.current.edit(() => fresh.draft)
            buildCallbacksRef.current.setSaved(fresh)
            setShowPreview(true)
          }
          // Brief 100% celebration before seamlessly opening the populated Studio
          window.setTimeout(() => {
            if (alive) {
              setActiveJobId(null)
              setBuildJob(null)
            }
          }, 700)
        })
      } else if ((snap.status === 'failed' || snap.status === 'cancelled') && !handledTerminal) {
        handledTerminal = true
        setActiveJobId(null)
      }
    })
    return () => {
      alive = false
      stop()
    }
  }, [activeJobId])

  const base = useMemo(
    () => ({ story, edit: isWorking ? () => {} : edit, spot, goTo }),
    [story, edit, isWorking, spot, goTo],
  )
  const lineTools = useLineTools(base)
  const [brokenEffects, setBroken] = useState<Readonly<Record<string, string>>>({})
  const onEffectEnd = useCallback(
    (id: string, why = '') => setBroken((known) => ({ ...known, [id]: why })),
    [],
  )
  const askAi =
    offer && signedIn
      ? (text: string) => {
          setShowAiRail(true)
          setMobilePane('ai')
          goTo({ tab: 'chat' })
          void chat.send({ text, mode: 'auto' })
        }
      : null

  const play = async (after?: string) => {
    if (problems.length > 0 || !signedIn) {
      setPrimaryTab('settings')
      setProMode('off')
      return
    }
    const saved = await persist()
    if (saved) navigate(`/create/${saved.id}/play${after ? `?after=${after}` : ''}`)
  }

  const handleExpandArc = async (fromNodeId: string) => {
    const saved = await persist()
    if (!saved) return
    const res = await startBuildJob({
      storyId: saved.id,
      idempotencyKey: `expand-${saved.id}-${Date.now()}`,
      mode: 'expand_arc',
      packageId: 'quick-2d',
      isSoulOnly: false,
      locale: story.locale,
      genre: story.genre ?? 'romance',
      audience: 'all',
      viewMode: story.presentation?.viewMode ?? 'drama',
      stylePreset: story.styleBible?.preset ?? 'webtoon-sharp',
      prompt: `Continue and branch 6 new story events after node "${fromNodeId}" for "${story.title}": ${story.synopsis || story.tagline}`,
      referenceAssetIds: story.styleBible?.referenceAssetIds ?? [],
      extraCast: 0,
      extraCgs: 0,
      customBackdrops: 0,
      includeCutscene: false,
      fromNodeId,
    })
    if (res.ok) {
      setBuildJob(res.job)
      setActiveJobId(res.job.id)
    }
  }

  const context = {
    ...base,
    lineTools,
    library,
    brokenEffects,
    onEffectEnd,
    askAi,
    tryOpening: (after?: string) => void play(after),
  }

  const step = (by: number) => {
    if (spot.directing === 'moves') return goTo({ frame: Math.max(0, spot.frame + by) })
    const { lines, at } = chosenLine(base)
    goTo({ line: Math.max(0, Math.min(lines.length - 1, at + by)) })
  }

  useShortcuts({
    play: () => goTo({ replay: spot.replay + 1 }),
    back: () => step(-1),
    forward: () => step(1),
    undo: isWorking ? null : undo,
    redo: isWorking ? null : redo,
    copy: lineTools.copy,
    cut: isWorking ? null : lineTools.cut,
    paste: isWorking ? null : lineTools.paste,
    duplicate: isWorking ? null : lineTools.duplicate,
    remove: lineTools.picked.length > 0 && !isWorking ? lineTools.remove : null,
    save: () => void persist(),
    try: () => void play(),
    leave: () =>
      spot.isWide
        ? goTo({ isWide: false })
        : goTo(spot.picked.length > 0 ? { picked: [] } : { directing: null }),
    help: () => setHelping(true),
  })

  const Panel = spot.directing ? DirectPanel : PANELS[spot.hand]
  const isChatting = spot.tab === 'chat' && offer !== null
  const isMoving = spot.directing === 'moves'
  const { studioDock, studioPanel } = usePreferences()
  const apps = typeof connections === 'object' ? connections.apps : null
  const time = savedAt?.toLocaleTimeString(i18n.language, { timeStyle: 'short' })

  return (
    <StudioContext value={context}>
      <div className="flex h-dvh flex-col overflow-hidden bg-ink font-sans text-cream">
        {/* Clean 52px Unified Studio Top Bar (Zero Overlap) */}
        <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-cream/[0.08] bg-ink px-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/create"
              aria-label={t('bar.back')}
              className="flex size-8 shrink-0 items-center justify-center rounded-sm text-lead text-cream/65 hover:bg-cream/[0.08] hover:text-cream"
            >
              ‹
            </Link>
            <input
              aria-label={t('v4.publish.titleField')}
              value={story.title}
              onChange={(e) => edit((d) => ({ ...d, title: e.target.value.slice(0, 80) }))}
              placeholder={t('empty.title')}
              className="w-36 truncate rounded-sm bg-transparent px-1.5 py-1 text-small font-semibold text-cream hover:bg-cream/[0.05] focus:bg-cream/[0.08] focus:outline-none sm:w-52"
            />
            <span className="hidden items-center gap-1.5 rounded-pill bg-cream/[0.04] px-2.5 py-1 text-micro text-cream/55 md:inline-flex">
              <span
                className={`size-1.5 rounded-pill ${
                  status === 'saved' ? 'bg-saved' : status === 'failed' ? 'bg-onair' : 'bg-marquee'
                }`}
              />
              {status === 'saved' && time ? t('save.savedAt', { time }) : t(`save.${status}`)}
            </span>
          </div>

          {/* Center: 3 Zero-Overlap Primary Workspace Tabs */}
          <nav className="hidden items-center rounded-md bg-cream/[0.05] p-0.5 lg:flex">
            {(
              [
                ['flow', IconMapBranch, t('v4.tabs.flow')],
                ['media', IconPalette, t('v4.tabs.media')],
                ['settings', IconSliders, t('v4.tabs.settings')],
              ] as const
            ).map(([id, Icon, label]) => {
              const active = proMode === 'off' && primaryTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setProMode('off')
                    setPrimaryTab(id)
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-3 py-1 text-caption font-medium transition-colors ${
                    active ? 'bg-cream/[0.14] text-cream' : 'text-cream/60 hover:text-cream'
                  }`}
                >
                  <Icon size={14} />
                  {label}
                </button>
              )
            })}
          </nav>

          {/* Right Controls: Undo/Redo, AI Rail, Preview Pane, Pro Toggle, MCP dot, Publish */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={!undo || isWorking}
              onClick={() => undo?.()}
              aria-label={t('bar.undo')}
              className="hidden size-8 cursor-pointer items-center justify-center rounded-sm bg-cream/[0.05] text-cream/70 hover:text-cream disabled:opacity-30 sm:inline-flex"
            >
              <IconUndo size={14} />
            </button>
            <button
              type="button"
              disabled={!redo || isWorking}
              onClick={() => redo?.()}
              aria-label={t('bar.redo')}
              className="hidden size-8 cursor-pointer items-center justify-center rounded-sm bg-cream/[0.05] text-cream/70 hover:text-cream disabled:opacity-30 sm:inline-flex"
            >
              <IconRedo size={14} />
            </button>

            {offer && (
              <button
                type="button"
                onClick={() => setShowAiRail((v) => !v)}
                className={`hidden h-8 cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-caption font-medium transition-colors lg:inline-flex ${
                  showAiRail
                    ? 'bg-marquee/15 text-marquee'
                    : 'bg-cream/[0.05] text-cream/65 hover:text-cream'
                }`}
              >
                <IconPanelLeft size={14} />
                {t('v4.bar.aiRail')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className={`hidden h-8 cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-caption font-medium transition-colors lg:inline-flex ${
                showPreview
                  ? 'bg-cream/[0.14] text-cream'
                  : 'bg-cream/[0.05] text-cream/65 hover:text-cream'
              }`}
            >
              <IconPanelRight size={14} />
              {t('v4.bar.preview')}
            </button>

            <button
              type="button"
              onClick={() =>
                setProMode((m) => (m === 'off' ? 'classic' : m === 'classic' ? 'canvas' : 'off'))
              }
              className={`hidden h-8 cursor-pointer items-center gap-1 rounded-sm px-2.5 text-micro font-medium transition-colors sm:inline-flex ${
                proMode !== 'off'
                  ? 'bg-logic/25 text-cream'
                  : 'bg-cream/[0.05] text-cream/55 hover:text-cream'
              }`}
            >
              {proMode === 'off' ? 'Pro' : proMode === 'classic' ? 'Pro · Form' : 'Pro · Canvas'}
            </button>

            {apps && apps.length > 0 && (
              <Link
                href="/settings?tab=agents"
                title={t(status === 'elsewhere' ? 'bar.appAtWork' : 'bar.app', {
                  name: apps[0]?.name ?? 'MCP',
                })}
                className="hidden h-8 items-center gap-1.5 rounded-sm bg-cream/[0.05] px-2 text-micro text-cream/75 sm:inline-flex"
              >
                <Dot isAtWork={status === 'elsewhere'} />
                MCP
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                setProMode('off')
                setPrimaryTab('settings')
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-3.5 text-caption font-semibold text-ink transition-opacity hover:opacity-95"
            >
              <span>{t('bar.publish')}</span>
              <span className="rounded-pill bg-ink/15 px-1.5 py-0.5 font-mono text-micro tabular-nums">
                {readiness.score}
              </span>
            </button>
          </div>
        </header>

        {/* Full-Screen Animated Build Progress Theater while AI generates a new episode */}
        {buildJob &&
        buildJob.mode !== 'expand_arc' &&
        (buildJob.status === 'queued' ||
          buildJob.status === 'running' ||
          buildJob.status === 'completed' ||
          buildJob.status === 'failed') ? (
          <BuildProgressTheater
            job={buildJob}
            onEnterStudio={() => {
              const targetId = buildJob.storyId
              if (targetId) {
                window.history.replaceState(null, '', `/create/${targetId}`)
                void Promise.all([
                  fetchMyStory(targetId).catch(() => null),
                  buildCallbacksRef.current.refreshLibrary().catch(() => undefined),
                ]).then(([fresh]) => {
                  if (fresh) {
                    buildCallbacksRef.current.edit(() => fresh.draft)
                    buildCallbacksRef.current.setSaved(fresh)
                  }
                })
              }
              setBuildJob(null)
              setActiveJobId(null)
            }}
          />
        ) : proMode === 'canvas' ? (
          <SagaBoardCanvas
            story={story}
            storyId={studio.saved?.id}
            onEditStory={edit}
            onAskAi={askAi}
            onPlay={() => void play()}
          />
        ) : proMode === 'classic' ? (
          <main
            style={{ '--dock': `${studioDock}px`, '--panel': `${studioPanel}px` } as CSSProperties}
            className={`flex min-h-0 flex-1 flex-col lg:grid ${spot.isWide && isMoving ? 'lg:grid-cols-[5.5rem_minmax(0,1fr)]' : 'lg:grid-cols-[5.5rem_minmax(20rem,1fr)_auto_minmax(20rem,var(--panel))]'}`}
          >
            <TabRail
              tab={spot.tab}
              tabs={STUDIO_TABS.filter((tab) => tab !== 'chat' || offer)}
              onPick={(tab) => goTo({ tab })}
            />
            <div
              className={`flex min-h-0 min-w-0 shrink-0 flex-col lg:h-auto ${spot.isWide ? 'flex-1' : isChatting ? 'h-[26dvh]' : isMoving ? 'h-[58dvh]' : 'h-[42dvh]'}`}
            >
              <div className={spot.isWide && !isMoving ? 'hidden' : 'contents'}>
                <StudioStage />
              </div>
              {!isMoving && (
                <div className={isChatting || spot.directing ? 'max-lg:hidden' : 'contents'}>
                  {!spot.isWide && <DockEdge />}
                  <StoryMap problems={problems} />
                </div>
              )}
            </div>
            {!(spot.isWide && isMoving) && (
              <Splitter
                label={t('bar.panelWidth')}
                axis="x"
                value={studioPanel}
                {...PANEL}
                onChange={(next) => updatePreferences({ studioPanel: next })}
              />
            )}
            <section
              key={`${spot.tab}-${spot.directing !== null}`}
              aria-labelledby="studio-panel"
              className={`flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto border-cream/10 bg-ink p-4 max-lg:border-t-2 ${spot.isWide ? (isMoving ? 'hidden' : 'max-lg:hidden') : ''}`}
            >
              <div className={isChatting ? 'max-lg:sr-only' : 'contents'}>
                <PanelHeading>
                  <span id="studio-panel">
                    {t(spot.directing ? 'direct.heading' : `tab.${spot.tab}`)}
                  </span>
                </PanelHeading>
              </div>
              {isChatting ? (
                <StudioChat
                  chat={chat}
                  offer={offer}
                  signIn={signedIn ? null : loginPath('/create/new')}
                  onPlay={() => void play()}
                  onPublishNow={() => {
                    setProMode('off')
                    setPrimaryTab('settings')
                  }}
                />
              ) : (
                <fieldset disabled={isWorking} className="contents">
                  <Panel />
                </fieldset>
              )}
            </section>
          </main>
        ) : (
          /* Unified v4.2 Split Workspace: Resizable Left AI | Center Active Tab | Resizable Right 1:1 Device Preview */
          <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* Collapsible & Resizable Left AI Co-Director Rail */}
            {offer && (showAiRail || mobilePane === 'ai') && (
              <>
                <aside
                  style={{ '--ai-w': `${aiWidth}px` } as CSSProperties}
                  className={`flex min-h-0 flex-col border-r border-cream/[0.08] bg-ink p-3 lg:w-[var(--ai-w)] lg:shrink-0 ${
                    mobilePane === 'ai' ? 'flex-1 lg:flex-none' : 'hidden lg:flex'
                  }`}
                >
                  <StudioChat
                    chat={chat}
                    offer={offer}
                    signIn={signedIn ? null : loginPath('/create/new')}
                    onPlay={() => setShowPreview(true)}
                    onPublishNow={() => {
                      setPrimaryTab('settings')
                      setMobilePane('flow')
                    }}
                  />
                </aside>
                <PaneDragDivider
                  label={t('v4.bar.resizeAi')}
                  side="left"
                  onDragState={(active) => setDraggingPane(active ? 'ai' : null)}
                  onDelta={(dx) => {
                    setAiWidth((w) => {
                      const next = Math.max(260, Math.min(540, Math.round(w + dx)))
                      try {
                        window.localStorage.setItem('ep:studio:aiWidth', String(next))
                      } catch {}
                      return next
                    })
                  }}
                  onReset={() => {
                    setAiWidth(340)
                    try {
                      window.localStorage.removeItem('ep:studio:aiWidth')
                    } catch {}
                  }}
                />
              </>
            )}

            {/* Center Workspace (3 Zero-Overlap Tabs) */}
            <section
              className={`min-h-0 min-w-0 flex-1 ${
                mobilePane === 'ai' || mobilePane === 'preview' ? 'hidden lg:block' : 'block'
              }`}
            >
              {primaryTab === 'flow' && (
                <StoryFlowWorkspace
                  story={story}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  onEdit={isWorking ? () => {} : edit}
                  onExpandArc={signedIn ? (fromId) => void handleExpandArc(fromId) : undefined}
                  onAskAi={askAi}
                />
              )}
              {primaryTab === 'media' && (
                <MediaMatrixWorkspace
                  story={story}
                  onEdit={isWorking ? () => {} : edit}
                  onAskAi={askAi}
                />
              )}
              {primaryTab === 'settings' && (
                <SettingsPublishWorkspace
                  story={story}
                  saved={studio.saved}
                  signedIn={signedIn}
                  persist={persist}
                  onEdit={isWorking ? () => {} : edit}
                  onPublished={studio.setSaved}
                />
              )}
            </section>

            {/* Persistent Dockable & Resizable Right 1:1 WYSIWYG Preview */}
            {(showPreview || mobilePane === 'preview') && (
              <>
                <PaneDragDivider
                  label={t('v4.bar.resizePreview')}
                  side="right"
                  onDragState={(active) => setDraggingPane(active ? 'preview' : null)}
                  onDelta={(dx) => {
                    setPreviewWidth((w) => {
                      const next = Math.max(300, Math.min(780, Math.round(w - dx)))
                      try {
                        window.localStorage.setItem('ep:studio:previewWidth', String(next))
                      } catch {}
                      return next
                    })
                  }}
                  onReset={() => {
                    setPreviewWidth(420)
                    try {
                      window.localStorage.removeItem('ep:studio:previewWidth')
                    } catch {}
                  }}
                />
                <aside
                  style={{ '--pv-w': `${previewWidth}px` } as CSSProperties}
                  className={`min-h-0 border-l border-cream/[0.08] lg:w-[var(--pv-w)] lg:shrink-0 ${
                    mobilePane === 'preview' ? 'flex-1 lg:flex-none' : 'hidden lg:block'
                  }`}
                >
                  <LivePlayPreview
                    story={story}
                    focusSceneId={selectedNodeId}
                    isDraggingPane={draggingPane !== null}
                    onPickTarget={askAi ?? undefined}
                  />
                </aside>
              </>
            )}
          </main>
        )}

        {/* Mobile Bottom Switcher (< 1024px) */}
        {proMode === 'off' && (
          <nav className="grid shrink-0 grid-cols-4 border-t border-cream/[0.08] bg-ink p-1 lg:hidden">
            {(
              [
                ['ai', t('v4.bar.aiRail')],
                ['flow', t('v4.tabs.flow')],
                ['media', t('v4.tabs.media')],
                ['preview', t('v4.bar.preview')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMobilePane(id)
                  if (id === 'flow' || id === 'media') setPrimaryTab(id)
                }}
                className={`cursor-pointer rounded-sm py-2 text-center text-micro font-medium ${
                  mobilePane === id ? 'bg-cream/[0.12] text-cream' : 'text-cream/55'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        )}

        {isHelping && <ShortcutsDialog onClose={() => setHelping(false)} />}
        {publishingModal && (
          <PublishDialog
            problems={problems}
            saved={studio.saved}
            signedIn={signedIn}
            persist={persist}
            onPublished={studio.setSaved}
            onPlay={() => void play()}
            onClose={() => setPublishingModal(false)}
          />
        )}
      </div>
    </StudioContext>
  )
}

function PaneDragDivider({
  label,
  side,
  onDelta,
  onReset,
  onDragState,
}: {
  label: string
  side: 'left' | 'right'
  onDelta: (dx: number) => void
  onReset: () => void
  onDragState: (dragging: boolean) => void
}) {
  const [dragging, setDragging] = useState(false)
  const lastX = useRef(0)

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-resize-side={side}
      onDoubleClick={onReset}
      onPointerDown={(e) => {
        e.preventDefault()
        lastX.current = e.clientX
        setDragging(true)
        onDragState(true)
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!dragging) return
        const dx = e.clientX - lastX.current
        if (dx !== 0) {
          lastX.current = e.clientX
          onDelta(dx)
        }
      }}
      onPointerUp={(e) => {
        if (!dragging) return
        setDragging(false)
        onDragState(false)
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
      }}
      onPointerCancel={() => {
        setDragging(false)
        onDragState(false)
      }}
      className={`group relative hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center transition-colors lg:flex ${
        dragging ? 'bg-marquee/60' : 'bg-transparent hover:bg-marquee/35'
      }`}
    >
      <span
        className={`h-8 w-0.5 rounded-pill transition-colors ${
          dragging ? 'bg-marquee' : 'bg-cream/20 group-hover:bg-marquee'
        }`}
      />
    </button>
  )
}

function TabRail({
  tab,
  tabs,
  onPick,
}: {
  tab: StudioTab
  tabs: readonly StudioTab[]
  onPick: (tab: StudioTab) => void
}) {
  const { t } = useTranslation('studio')
  return (
    <nav
      aria-label={t('bar.tabs')}
      className="flex gap-1 overflow-x-auto border-b border-cream/10 bg-ink-soft/60 p-1.5 lg:flex-col lg:border-r lg:border-b-0"
    >
      {tabs.map((id) => {
        const active = id === tab
        return (
          <Button
            key={id}
            size="sm"
            variant={active ? 'primary' : 'ghost'}
            onClick={() => onPick(id)}
            className="flex shrink-0 flex-col gap-0.5 px-2 py-1.5 text-micro"
          >
            <Sticker id={TAB_STICKER[id]} size="sm" />
            <span>{t(`tab.${id}`)}</span>
          </Button>
        )
      })}
    </nav>
  )
}
