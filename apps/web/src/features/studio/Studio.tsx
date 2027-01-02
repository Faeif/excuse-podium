import { findStoryProblems, type StoryBuildJobSnapshot } from '@ep/contracts'
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearch } from 'wouter'
import {
  IconBookOpen,
  IconFilm,
  IconHeart,
  IconImage,
  IconMapBranch,
  IconMessageCircle,
  IconPalette,
  IconPanelLeft,
  IconPanelRight,
  IconRedo,
  IconSliders,
  IconSparkles,
  IconStage,
  IconUndo,
  IconUsers,
} from '../../ui/StudioIcons.tsx'
import { Dot } from '../connections/AppStatus.tsx'
import { useConnections } from '../connections/connectionsApi.ts'
import { listBuildJobs, startBuildJob, streamBuildJob } from '../create/buildApi.ts'
import { fetchMyStory } from '../create/madeStories.ts'
import { loginPath } from '../entry/returnPath.ts'
import { useLibrary } from '../library/libraryApi.ts'
import type { Idea } from '../story-chat/chatLog.ts'
import { BuildProgressTheater } from './BuildProgressTheater.tsx'
import { LivePlayPreview } from './LivePlayPreview.tsx'
import { MediaMatrixWorkspace } from './MediaMatrixWorkspace.tsx'
import { PublishDialog } from './PublishDialog.tsx'
import { type SettingsFocusSection, SettingsPublishWorkspace } from './SettingsPublishWorkspace.tsx'
import { ShortcutsDialog } from './ShortcutsDialog.tsx'
import { type SoulStudioSection, SoulStudioWorkspace } from './SoulStudioWorkspace.tsx'
import { StageDirectorWorkspace } from './StageDirectorWorkspace.tsx'
import { type FlowSubTab, StoryFlowWorkspace } from './StoryFlowWorkspace.tsx'
import { StudioChat, useStudioChat } from './StudioChat.tsx'
import { chosenLine, moveTo, type Spot, StudioContext } from './studioContext.ts'
import { useLineTools } from './useLineTools.ts'
import { useShortcuts } from './useShortcuts.ts'
import { type Opening, useStudio } from './useStudio.ts'

type PrimaryWorkspaceTab = 'flow' | 'stage' | 'media' | 'settings'

interface StudioProps {
  opening: Opening
  signedIn: boolean
  idea?: Idea | null
  onAdded: (id: string) => void
}

/**
 * Unified Excuse Podium Studio v5:
 * - Zero split-brain: 4 unified obsidian tabs (`Story & Flow` | `Stage Director` | `Cast & Media` | `Settings & Publish`)
 * - Inactive tabs strictly unmount to keep client RAM & GPU light.
 * - Collapsible & resizable Left AI Co-Director Rail + Persistent Right 1:1 iPhone/Desktop Preview Pane.
 */
export function Studio({ opening, signedIn, idea, onAdded }: StudioProps) {
  const { t, i18n } = useTranslation('studio')
  const [, navigate] = useLocation()
  const search = useSearch()
  const query = new URLSearchParams(search)
  const initialJobId = query.get('job')
  const wantsPublishTab = query.get('publish') === '1'

  const [primaryTab, setPrimaryTab] = useState<PrimaryWorkspaceTab>(
    wantsPublishTab ? 'settings' : 'flow',
  )
  const [flowSubTab, setFlowSubTab] = useState<FlowSubTab>('graph')
  const [mediaSubTab, setMediaSubTab] = useState<'cast' | 'backdrop'>('cast')
  const [settingsSection, setSettingsSection] = useState<SettingsFocusSection>(
    wantsPublishTab ? 'publish' : 'look',
  )
  const [soulSection, setSoulSection] = useState<SoulStudioSection>(
    wantsPublishTab ? 'publish' : 'profile',
  )
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ep:studio:sidebarCollapsed') === '1'
    } catch {
      return false
    }
  })
  const [advancedOpen, setAdvancedOpen] = useState(true)
  const [focusBeatIndex, setFocusBeatIndex] = useState<number | undefined>(undefined)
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
  const [viewportW, setViewportW] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  )
  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Mathematically guarantee the center workspace stays >= 460px wide even when AI Rail + Preview are both open on 1280-1366px laptops!
  const effectiveSidebarCollapsed =
    sidebarCollapsed || (showAiRail && showPreview && viewportW < 1500)
  const reservedSidebarW = effectiveSidebarCollapsed ? 56 : 200
  const maxSideTotal = Math.max(540, viewportW - reservedSidebarW - 460)
  const effectiveAiWidth =
    showAiRail && showPreview
      ? Math.max(260, Math.min(aiWidth, Math.floor(maxSideTotal * 0.48)))
      : aiWidth
  const effectivePreviewWidth =
    showAiRail && showPreview
      ? Math.max(280, Math.min(previewWidth, Math.floor(maxSideTotal * 0.52)))
      : previewWidth
  const [draggingPane, setDraggingPane] = useState<'ai' | 'preview' | null>(null)
  const [mobilePane, setMobilePane] = useState<'ai' | 'flow' | 'stage' | 'media' | 'preview'>(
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

  const apps = typeof connections === 'object' ? connections.apps : null
  const time = savedAt?.toLocaleTimeString(i18n.language, { timeStyle: 'short' })
  const isSoulProject = Boolean(story.presentation?.isSoulOnly || story.format === 'chat-rp')

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('ep:studio:sidebarCollapsed', next ? '1' : '0')
      } catch {}
      return next
    })
  }

  return (
    <StudioContext value={context}>
      <div className="flex h-dvh flex-col overflow-hidden bg-ink font-sans text-cream">
        {/* Clean 52px Frontia Top Bar (Zero Duplicate Navigation Tabs — Left Sidebar is Single Navigation Source) */}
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
              className="w-40 truncate rounded-sm bg-transparent px-1.5 py-1 text-small font-semibold text-cream hover:bg-cream/[0.05] focus:bg-cream/[0.08] focus:outline-none sm:w-64"
            />
            <span className="hidden rounded-pill bg-cream/[0.06] px-2 py-0.5 text-micro font-medium text-cream/70 sm:inline-flex">
              {isSoulProject ? t('v6.studioBadgeSoul') : t('v6.studioBadgeEpisode')}
            </span>
            <span className="hidden items-center gap-1.5 rounded-pill bg-cream/[0.04] px-2.5 py-1 text-micro text-cream/55 md:inline-flex">
              <span
                className={`size-1.5 rounded-pill ${
                  status === 'saved' ? 'bg-saved' : status === 'failed' ? 'bg-onair' : 'bg-marquee'
                }`}
              />
              {status === 'saved' && time ? t('save.savedAt', { time }) : t(`save.${status}`)}
            </span>
          </div>

          {/* Right Controls: Undo/Redo, AI Rail, Preview Pane, MCP dot, Publish */}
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
                if (isSoulProject) {
                  setSoulSection('publish')
                } else {
                  setPrimaryTab('settings')
                  setSettingsSection('publish')
                }
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-4 text-caption font-semibold text-ink transition-opacity hover:opacity-95"
            >
              <span>{t('bar.publish')}</span>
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
        ) : (
          /* Unified v6 Split Workspace: Frontia 3-Group Sidebar | Resizable AI Rail | Active Workspace | Resizable 1:1 Live Preview */
          <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* Collapsible Frontia Left Navigation Sidebar (52px Icon Rail <-> 196px Full, 100% Working Items w/ Icons!) */}
            <aside
              className={`hidden shrink-0 flex-col gap-3 overflow-y-auto border-r border-cream/[0.08] bg-ink py-3 transition-[width] duration-150 [scrollbar-width:thin] lg:flex ${
                effectiveSidebarCollapsed ? 'w-13 items-center px-1.5' : 'w-49 px-2.5'
              }`}
            >
              {/* Collapse/Expand Rail Toggle */}
              <div
                className={`flex w-full items-center ${effectiveSidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'}`}
              >
                {!effectiveSidebarCollapsed && (
                  <span className="text-micro font-semibold tracking-wide text-cream/40">
                    {isSoulProject ? t('v6.studioBadgeSoul') : t('v6.studioBadgeEpisode')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  title={
                    effectiveSidebarCollapsed ? t('v6.expandSidebar') : t('v6.collapseSidebar')
                  }
                  aria-label={
                    effectiveSidebarCollapsed ? t('v6.expandSidebar') : t('v6.collapseSidebar')
                  }
                  className="flex size-7 cursor-pointer items-center justify-center rounded-sm text-cream/55 hover:bg-cream/[0.07] hover:text-cream"
                >
                  <IconPanelLeft size={14} />
                </button>
              </div>

              {isSoulProject ? (
                /* Calm Frontia × Khui AI 5-Item Soul Sidebar (Zero Episode Clutter) */
                <div className="flex w-full flex-col gap-1">
                  {(
                    [
                      ['profile', IconUsers, t('v6.soulNavProfile')],
                      ['openings', IconMessageCircle, t('v6.soulNavOpenings')],
                      ['missions', IconHeart, t('v6.soulNavMissions')],
                      ['lorebook', IconBookOpen, t('v6.soulNavLorebook')],
                      ['publish', IconSparkles, t('v6.soulNavPublish')],
                    ] as const
                  ).map(([id, Icon, label]) => {
                    const active = soulSection === id
                    return (
                      <button
                        key={id}
                        type="button"
                        title={label}
                        onClick={() => setSoulSection(id)}
                        className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-left text-caption font-medium transition-colors ${
                          effectiveSidebarCollapsed ? 'justify-center px-0' : ''
                        } ${
                          active
                            ? 'bg-marquee/15 text-marquee'
                            : 'text-cream/65 hover:bg-cream/[0.05] hover:text-cream'
                        }`}
                      >
                        <Icon size={15} className="shrink-0" />
                        {!effectiveSidebarCollapsed && <span className="truncate">{label}</span>}
                      </button>
                    )
                  })}
                </div>
              ) : (
                /* Frontia Episode Studio 3-Group Sidebar (100% Wired to Real Sub-Tabs & Sections!) */
                <>
                  {/* Group 1: พื้นฐาน (Basics) */}
                  <div className="flex w-full flex-col gap-0.5">
                    {!effectiveSidebarCollapsed && (
                      <p className="px-2 pb-1 text-micro font-semibold tracking-wide text-cream/40">
                        {t('v6.groupBasics')}
                      </p>
                    )}
                    {(
                      [
                        [
                          'world',
                          IconBookOpen,
                          t('v6.navWorld'),
                          primaryTab === 'flow' && flowSubTab === 'world',
                          () => {
                            setPrimaryTab('flow')
                            setFlowSubTab('world')
                          },
                        ],
                        [
                          'cast',
                          IconUsers,
                          t('v6.navCast'),
                          primaryTab === 'media' && mediaSubTab === 'cast',
                          () => {
                            setPrimaryTab('media')
                            setMediaSubTab('cast')
                          },
                        ],
                        [
                          'media',
                          IconImage,
                          t('v6.navMedia'),
                          primaryTab === 'media' && mediaSubTab === 'backdrop',
                          () => {
                            setPrimaryTab('media')
                            setMediaSubTab('backdrop')
                          },
                        ],
                        [
                          'prologue',
                          IconFilm,
                          t('v6.navPrologue'),
                          primaryTab === 'flow' && flowSubTab === 'prologue',
                          () => {
                            setPrimaryTab('flow')
                            setFlowSubTab('prologue')
                          },
                        ],
                      ] as const
                    ).map(([id, Icon, label, active, onClick]) => (
                      <button
                        key={id}
                        type="button"
                        title={label}
                        onClick={onClick}
                        className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-caption font-medium transition-colors ${
                          effectiveSidebarCollapsed ? 'justify-center px-0 py-2' : ''
                        } ${
                          active
                            ? 'bg-cream/[0.12] text-cream'
                            : 'text-cream/65 hover:bg-cream/[0.05] hover:text-cream'
                        }`}
                      >
                        <Icon size={15} className="shrink-0" />
                        {!effectiveSidebarCollapsed && <span className="truncate">{label}</span>}
                      </button>
                    ))}
                  </div>

                  {/* Group 2: ตั้งค่าตอน (Episode Settings — Real Runtime Controls!) */}
                  <div className="flex w-full flex-col gap-0.5 border-t border-cream/[0.07] pt-3">
                    {!effectiveSidebarCollapsed && (
                      <p className="px-2 pb-1 text-micro font-semibold tracking-wide text-cream/40">
                        {t('v6.groupEpisode')}
                      </p>
                    )}
                    {(
                      [
                        ['look', IconPalette, t('v6.navPresentation')],
                        ['ai', IconSliders, t('v6.navAiSettings')],
                        ['publish', IconSparkles, t('v6.navPublish')],
                      ] as const
                    ).map(([sec, Icon, label]) => {
                      const active = primaryTab === 'settings' && settingsSection === sec
                      return (
                        <button
                          key={sec}
                          type="button"
                          title={label}
                          onClick={() => {
                            setPrimaryTab('settings')
                            setSettingsSection(sec)
                          }}
                          className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-caption font-medium transition-colors ${
                            effectiveSidebarCollapsed ? 'justify-center px-0 py-2' : ''
                          } ${
                            active
                              ? 'bg-cream/[0.12] text-cream'
                              : 'text-cream/65 hover:bg-cream/[0.05] hover:text-cream'
                          }`}
                        >
                          <Icon size={15} className="shrink-0" />
                          {!effectiveSidebarCollapsed && <span className="truncate">{label}</span>}
                        </button>
                      )
                    })}
                  </div>

                  {/* Group 3: ฟีเจอร์ขั้นสูง (Advanced — Collapsible) */}
                  <div className="flex w-full flex-col gap-0.5 border-t border-cream/[0.07] pt-3">
                    {!effectiveSidebarCollapsed && (
                      <button
                        type="button"
                        onClick={() => setAdvancedOpen((v) => !v)}
                        className="flex cursor-pointer items-center justify-between px-2 pb-1 text-micro font-semibold tracking-wide text-cream/45 hover:text-cream/75"
                      >
                        <span>{t('v6.groupAdvanced')}</span>
                        <span>{advancedOpen ? '▾' : '▸'}</span>
                      </button>
                    )}
                    {(effectiveSidebarCollapsed || advancedOpen) && (
                      <>
                        <button
                          type="button"
                          title={t('v6.navStoryDesign')}
                          onClick={() => {
                            setPrimaryTab('flow')
                            setFlowSubTab('graph')
                          }}
                          className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-caption font-medium transition-colors ${
                            effectiveSidebarCollapsed ? 'justify-center px-0 py-2' : ''
                          } ${
                            primaryTab === 'flow' && flowSubTab === 'graph'
                              ? 'bg-marquee/15 text-marquee'
                              : 'text-cream/65 hover:bg-cream/[0.05] hover:text-cream'
                          }`}
                        >
                          <IconMapBranch size={15} className="shrink-0" />
                          {!effectiveSidebarCollapsed && (
                            <span className="truncate">{t('v6.navStoryDesign')}</span>
                          )}
                        </button>
                        <button
                          type="button"
                          title={t('v6.navStagePro')}
                          onClick={() => setPrimaryTab('stage')}
                          className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-caption font-medium transition-colors ${
                            effectiveSidebarCollapsed ? 'justify-center px-0 py-2' : ''
                          } ${
                            primaryTab === 'stage'
                              ? 'bg-marquee/15 text-marquee'
                              : 'text-cream/65 hover:bg-cream/[0.05] hover:text-cream'
                          }`}
                        >
                          <IconStage size={15} className="shrink-0" />
                          {!effectiveSidebarCollapsed && (
                            <span className="truncate">{t('v6.navStagePro')}</span>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}

              {/* Bottom Director Guide Link */}
              {!effectiveSidebarCollapsed && (
                <div className="mt-auto w-full border-t border-cream/[0.07] pt-3">
                  <Link
                    href="/docs"
                    className="block rounded-sm px-2.5 py-1.5 text-micro font-medium text-cream/55 transition-colors hover:bg-cream/[0.05] hover:text-marquee"
                  >
                    {t('bar.guide', { defaultValue: 'Director Guide ↗' })}
                  </Link>
                </div>
              )}
            </aside>

            {/* Collapsible & Resizable Left AI Co-Director Rail */}
            {offer && (showAiRail || mobilePane === 'ai') && (
              <>
                <aside
                  style={{ '--ai-w': `${effectiveAiWidth}px` } as CSSProperties}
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

            {/* Center Workspace: Strictly Separated Soul Studio vs Episode Studio (Inactive Tabs Unmounted for Low RAM) */}
            <section
              className={`min-h-0 min-w-0 flex-1 ${
                mobilePane === 'ai' || mobilePane === 'preview' ? 'hidden lg:block' : 'block'
              }`}
            >
              {isSoulProject ? (
                <SoulStudioWorkspace
                  story={story}
                  saved={studio.saved}
                  signedIn={signedIn}
                  section={soulSection}
                  persist={persist}
                  onEdit={isWorking ? () => {} : edit}
                  onPublished={studio.setSaved}
                />
              ) : (
                <>
                  {primaryTab === 'flow' && (
                    <StoryFlowWorkspace
                      story={story}
                      selectedNodeId={selectedNodeId}
                      initialSubTab={flowSubTab}
                      onSelectNode={(id) => {
                        setSelectedNodeId(id)
                        setFocusBeatIndex(0)
                      }}
                      onCursorFrameChange={setFocusBeatIndex}
                      onEdit={isWorking ? () => {} : edit}
                      onExpandArc={signedIn ? (fromId) => void handleExpandArc(fromId) : undefined}
                      onAskAi={askAi}
                    />
                  )}
                  {primaryTab === 'stage' && (
                    <StageDirectorWorkspace
                      selectedSceneId={selectedNodeId}
                      onSelectScene={setSelectedNodeId}
                    />
                  )}
                  {primaryTab === 'media' && (
                    <MediaMatrixWorkspace
                      story={story}
                      initialTab={mediaSubTab}
                      onEdit={isWorking ? () => {} : edit}
                      onAskAi={askAi}
                    />
                  )}
                  {primaryTab === 'settings' && (
                    <SettingsPublishWorkspace
                      story={story}
                      saved={studio.saved}
                      signedIn={signedIn}
                      focusSection={settingsSection}
                      persist={persist}
                      onEdit={isWorking ? () => {} : edit}
                      onPublished={studio.setSaved}
                    />
                  )}
                </>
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
                  style={{ '--pv-w': `${effectivePreviewWidth}px` } as CSSProperties}
                  className={`min-h-0 border-l border-cream/[0.08] lg:w-[var(--pv-w)] lg:shrink-0 ${
                    mobilePane === 'preview' ? 'flex-1 lg:flex-none' : 'hidden lg:block'
                  }`}
                >
                  <LivePlayPreview
                    story={story}
                    storyId={studio.saved?.id}
                    focusSceneId={selectedNodeId}
                    focusBeatIndex={focusBeatIndex}
                    isDraggingPane={draggingPane !== null}
                    onSelectScene={(id) => {
                      setSelectedNodeId(id)
                      setFocusBeatIndex(0)
                    }}
                    onPickTarget={askAi ?? undefined}
                  />
                </aside>
              </>
            )}
          </main>
        )}

        {/* Mobile Bottom Switcher (< 1024px) */}
        <nav className="grid shrink-0 grid-cols-5 border-t border-cream/[0.08] bg-ink p-1 lg:hidden">
          {(
            [
              ['ai', t('v4.bar.aiRail')],
              ['flow', t('v4.tabs.flow')],
              ['stage', t('v4.tabs.stage')],
              ['media', t('v4.tabs.media')],
              ['preview', t('v4.bar.preview')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMobilePane(id)
                if (id === 'flow' || id === 'stage' || id === 'media') setPrimaryTab(id)
              }}
              className={`cursor-pointer truncate rounded-sm py-2 text-center text-micro font-medium ${
                mobilePane === id ? 'bg-cream/[0.12] text-cream' : 'text-cream/55'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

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
