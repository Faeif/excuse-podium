import { type ConnectedApp, findStoryProblems } from '@ep/contracts'
import { type CSSProperties, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearch } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Logo } from '../../ui/Logo.tsx'
import { logoOfSite } from '../../ui/makers.ts'
import { Splitter } from '../../ui/Splitter.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { Dot } from '../connections/AppStatus.tsx'
import { useConnections } from '../connections/connectionsApi.ts'
import { loginPath } from '../entry/returnPath.ts'
import { useLibrary } from '../library/libraryApi.ts'
import { PANEL, updatePreferences, usePreferences } from '../settings/preferencesStore.ts'
import type { Idea } from '../story-chat/chatLog.ts'
import { CastPanel } from './CastPanel.tsx'
import { CoverPanel } from './CoverPanel.tsx'
import { SagaBoardCanvas } from './canvas/SagaBoardCanvas.tsx'
import { DirectPanel } from './DirectPanel.tsx'
import { DockEdge } from './DockEdge.tsx'
import { EndingsPanel } from './EndingsPanel.tsx'
import { ItemsPanel } from './ItemsPanel.tsx'
import { PanelHeading } from './Labelled.tsx'
import { IconButton } from './LinesEditor.tsx'
import { MetersPanel } from './MetersPanel.tsx'
import { PublishDialog } from './PublishDialog.tsx'
import { RulesPanel } from './RulesPanel.tsx'
import { ScenePanel } from './ScenePanel.tsx'
import { ShortcutsDialog } from './ShortcutsDialog.tsx'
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

interface StudioProps {
  opening: Opening
  signedIn: boolean
  /** What the creator typed before the studio opened. The AI starts on it right away. */
  idea?: Idea | null
  onAdded: (id: string) => void
}

/** One screen: the stage on top, the story under it, and whatever is chosen next to them. */
export function Studio({ opening, signedIn, idea, onAdded }: StudioProps) {
  const { t } = useTranslation('studio')
  const [, navigate] = useLocation()
  const search = useSearch()
  const initialCanvas = new URLSearchParams(search).get('mode') === 'canvas'
  const [viewMode, setViewMode] = useState<'form' | 'canvas'>(initialCanvas ? 'canvas' : 'form')
  const { state: connections } = useConnections(signedIn)
  const isShared = typeof connections === 'object' && connections.apps.length > 0
  const studio = useStudio(opening, { signedIn, isShared, onAdded })
  const { story, edit, persist } = studio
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
  const [publishing, setPublishing] = useState(false)
  const problems = useMemo(() => findStoryProblems(story), [story])
  const library = useLibrary(signedIn)
  const onDrawn = () => void library.refresh()
  const { chat, offer } = useStudioChat({ studio, idea, goTo, onDrawn })
  const { isWorking } = chat
  const base = useMemo(
    // The AI and a hand on the same story at once would undo each other.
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
          goTo({ tab: 'chat' })
          void chat.send({ text, mode: 'auto' })
        }
      : null
  const [isHelping, setHelping] = useState(false)
  const play = async (after?: string) => {
    if (problems.length > 0 || !signedIn) return setPublishing(true)
    const saved = await persist()
    if (saved) navigate(`/create/${saved.id}/play${after ? `?after=${after}` : ''}`)
  }
  const tryOpening = (after?: string) => void play(after)
  const context = { ...base, lineTools, library, brokenEffects, onEffectEnd, askAi, tryOpening }
  const step = (by: number) => {
    if (spot.directing === 'moves') return goTo({ frame: Math.max(0, spot.frame + by) })
    const { lines, at } = chosenLine(base)
    goTo({ line: Math.max(0, Math.min(lines.length - 1, at + by)) })
  }
  useShortcuts({
    play: () => goTo({ replay: spot.replay + 1 }),
    back: () => step(-1),
    forward: () => step(1),
    undo: isWorking ? null : studio.undo,
    redo: isWorking ? null : studio.redo,
    copy: lineTools.copy,
    cut: isWorking ? null : lineTools.cut,
    paste: isWorking ? null : lineTools.paste,
    duplicate: isWorking ? null : lineTools.duplicate,
    // Only what was ticked, so that a stray key cannot take a line away.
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
  // A phone has no room for the map and a talk at once.
  const isChatting = spot.tab === 'chat' && offer !== null
  const isMoving = spot.directing === 'moves'
  const { studioDock, studioPanel } = usePreferences()
  return (
    <StudioContext value={context}>
      <div className="flex h-dvh flex-col overflow-hidden bg-ink text-cream">
        <StudioBar
          studio={isWorking ? { ...studio, undo: null, redo: null } : studio}
          problems={problems.length}
          onPlay={() => void play()}
          onPublish={() => setPublishing(true)}
          onRename={() => goTo({ tab: 'cover' })}
          asPhone={spot.asPhone}
          onPhone={() => goTo({ asPhone: !spot.asPhone })}
          onHelp={() => setHelping(true)}
          viewMode={viewMode}
          onViewMode={setViewMode}
          apps={typeof connections === 'object' ? connections.apps : null}
        />
        {viewMode === 'canvas' ? (
          <SagaBoardCanvas
            story={story}
            storyId={studio.saved?.id}
            onEditStory={edit}
            onAskAi={
              askAi
                ? (prompt) => {
                    setViewMode('form')
                    askAi(prompt)
                  }
                : null
            }
            onPlay={() => void play()}
          />
        ) : (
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
                />
              ) : (
                <fieldset disabled={isWorking} className="contents">
                  <Panel />
                </fieldset>
              )}
            </section>
          </main>
        )}
        {isHelping && <ShortcutsDialog onClose={() => setHelping(false)} />}
        {publishing && (
          <PublishDialog
            problems={problems}
            saved={studio.saved}
            signedIn={signedIn}
            persist={persist}
            onPublished={studio.setSaved}
            onPlay={() => void play()}
            onClose={() => setPublishing(false)}
          />
        )}
      </div>
    </StudioContext>
  )
}

interface StudioBarProps {
  studio: ReturnType<typeof useStudio>
  problems: number
  onPlay: () => void
  onPublish: () => void
  onRename: () => void
  asPhone: boolean
  onPhone: () => void
  onHelp: () => void
  viewMode: 'form' | 'canvas'
  onViewMode: (mode: 'form' | 'canvas') => void
  /** Nothing while it is not known, or without an account. */
  apps: ConnectedApp[] | null
}

const NEEDS_CARE = ['failed', 'full', 'refused', 'not-on-device']

function StudioBar({
  studio,
  problems,
  onPlay,
  onPublish,
  onRename,
  asPhone,
  onPhone,
  onHelp,
  viewMode,
  onViewMode,
  apps,
}: StudioBarProps) {
  const { t, i18n } = useTranslation('studio')
  const { story, status, savedAt, undo, redo, persist } = studio
  const time = savedAt?.toLocaleTimeString(i18n.language, { timeStyle: 'short' })
  const isStuck = NEEDS_CARE.includes(status)
  return (
    <header className="flex items-center gap-1 border-b-2 border-cream/10 p-2 lg:gap-2 lg:px-4">
      <Link
        href="/create"
        aria-label={t('bar.back')}
        className="flex size-11 shrink-0 items-center justify-center rounded-md font-display text-title font-black hover:bg-ink-soft focus-visible:outline-3 focus-visible:outline-cream"
      >
        ‹
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="flex">
          <button
            type="button"
            onClick={onRename}
            className="min-w-0 cursor-pointer truncate font-display text-label font-black hover:text-marquee focus-visible:outline-3 focus-visible:outline-cream lg:text-lead"
          >
            {story.title || t('empty.title')}
          </button>
        </h1>
        <p
          role="status"
          className={`truncate text-caption ${isStuck ? 'font-bold text-onair' : 'text-cream-dim'}`}
        >
          {status === 'saved' && time ? t('save.savedAt', { time }) : t(`save.${status}`)}
        </p>
      </div>
      {status === 'full' && (
        // In a new tab, because this story is not saved anywhere yet.
        <a
          href="/settings?tab=plan"
          target="_blank"
          rel="noreferrer"
          className={buttonClass('secondary', 'sm')}
        >
          {t('save.plans')}
        </a>
      )}
      {(status === 'failed' || status === 'full') && (
        <Button size="sm" variant="secondary" onClick={() => void persist()}>
          {t('save.retry')}
        </Button>
      )}
      <div className="flex items-center rounded-pill border border-cream/20 bg-ink-soft p-0.5">
        <button
          type="button"
          onClick={() => onViewMode('form')}
          className={`cursor-pointer rounded-pill px-2.5 py-1 font-display text-micro font-bold transition-colors ${
            viewMode === 'form' ? 'bg-marquee text-ink' : 'text-cream-dim hover:text-cream'
          }`}
        >
          {t('canvas.viewForm')}
        </button>
        <button
          type="button"
          onClick={() => onViewMode('canvas')}
          className={`cursor-pointer rounded-pill px-2.5 py-1 font-display text-micro font-bold transition-colors ${
            viewMode === 'canvas' ? 'bg-marquee text-ink' : 'text-cream-dim hover:text-cream'
          }`}
        >
          {t('canvas.viewCanvas')}
        </button>
      </div>
      {apps && <AppChip apps={apps} story={studio.saved?.id} />}
      <IconButton label={t('bar.undo')} disabled={!undo} onClick={() => undo?.()}>
        ↶
      </IconButton>
      <span className="max-sm:hidden">
        <IconButton label={t('bar.redo')} disabled={!redo} onClick={() => redo?.()}>
          ↷
        </IconButton>
      </span>
      <div className="flex items-center gap-1 max-lg:hidden">
        <button
          type="button"
          aria-pressed={asPhone}
          onClick={onPhone}
          className="min-h-11 cursor-pointer rounded-md px-3 font-display text-caption font-bold text-cream-dim hover:bg-ink-soft hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:bg-ink-soft aria-pressed:text-marquee"
        >
          {t('bar.asPhone')}
        </button>
        <IconButton label={t('shortcut.heading')} onClick={onHelp}>
          ⌨
        </IconButton>
      </div>
      <Button size="sm" variant="secondary" onClick={onPlay}>
        {t('bar.play')}
      </Button>
      <Button size="sm" onClick={onPublish}>
        {t('bar.publish')}
        {problems > 0 && (
          <span className="rounded-pill bg-onair px-1.5 text-cream">
            {problems}
            <span className="sr-only">{t('bar.problems')}</span>
          </span>
        )}
      </Button>
    </header>
  )
}

/** Which AI app is connected, and whether it is at this story right now. */
function AppChip({ apps, story }: { apps: ConnectedApp[]; story: string | undefined }) {
  const { t } = useTranslation('studio')
  const atWork = apps.find(({ last }) => last?.isAtWork && last.story?.id === story)
  const app = atWork ?? apps[0]
  const label = !app
    ? t('bar.connect')
    : t(atWork ? 'bar.appAtWork' : 'bar.app', { name: app.name })
  return (
    <a
      href="/settings?tab=agents"
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      title={label}
      className={`flex min-h-11 min-w-0 items-center gap-2 rounded-pill px-2 font-display text-caption font-bold hover:bg-ink-soft focus-visible:outline-3 focus-visible:outline-cream ${atWork ? 'text-saved' : 'text-cream-dim max-lg:hidden'}`}
    >
      <Logo id={app ? logoOfSite(app.site) : 'mcp'} />
      {app && <Dot isAtWork={atWork !== undefined} />}
      <span className="max-w-48 truncate max-xl:hidden">{label}</span>
    </a>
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
      className="flex gap-1 border-cream/10 p-1 max-lg:order-last max-lg:border-t-2 max-lg:pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:flex-col lg:border-r-2 lg:p-2"
    >
      {tabs.map((id) => (
        <button
          key={id}
          type="button"
          aria-current={id === tab}
          onClick={() => onPick(id)}
          className="flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md font-display text-caption font-bold text-cream-dim transition-colors hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-current:bg-marquee aria-current:text-ink lg:min-h-18 lg:flex-none"
        >
          <Sticker id={TAB_STICKER[id]} size="xs" />
          {t(`tab.${id}`)}
        </button>
      ))}
    </nav>
  )
}
