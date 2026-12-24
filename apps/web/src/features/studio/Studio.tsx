import { findStoryProblems } from '@ep/contracts'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { useConnections } from '../connections/connectionsApi.ts'
import { loginPath } from '../entry/returnPath.ts'
import type { Idea } from '../story-chat/chatLog.ts'
import { CastPanel } from './CastPanel.tsx'
import { DirectPanel } from './DirectPanel.tsx'
import { EndingsPanel } from './EndingsPanel.tsx'
import { PanelHeading } from './Labelled.tsx'
import { IconButton } from './LinesEditor.tsx'
import { MetersPanel } from './MetersPanel.tsx'
import { PublishDialog } from './PublishDialog.tsx'
import { RulesPanel } from './RulesPanel.tsx'
import { ScenePanel } from './ScenePanel.tsx'
import { StoryMap } from './StoryMap.tsx'
import { StudioChat, useStudioChat } from './StudioChat.tsx'
import { StudioStage } from './StudioStage.tsx'
import { moveTo, type Spot, STUDIO_TABS, StudioContext, type StudioTab } from './studioContext.ts'
import { type Opening, useStudio } from './useStudio.ts'

const PANELS = {
  scenes: ScenePanel,
  cast: CastPanel,
  meters: MetersPanel,
  endings: EndingsPanel,
  rules: RulesPanel,
} as const
const TAB_STICKER = {
  chat: 'sticker.sparkles',
  scenes: 'sticker.clapper',
  cast: 'sticker.masks',
  meters: 'sticker.heart',
  endings: 'sticker.trophy',
  rules: 'sticker.gear',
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
    directing: null,
    mover: '',
    frame: 0,
    replay: 0,
  })
  const goTo = useCallback((next: Parameters<typeof moveTo>[1]) => {
    setSpot((current) => moveTo(current, next))
  }, [])
  const [publishing, setPublishing] = useState(false)
  const problems = useMemo(() => findStoryProblems(story), [story])
  const { chat, offer } = useStudioChat({ studio, idea, goTo })
  const { isWorking } = chat
  const context = useMemo(
    // The AI and a hand on the same story at once would undo each other.
    () => ({ story, edit: isWorking ? () => {} : edit, spot, goTo }),
    [story, edit, isWorking, spot, goTo],
  )
  const play = async () => {
    if (problems.length > 0 || !signedIn) return setPublishing(true)
    const saved = await persist()
    if (saved) navigate(`/create/${saved.id}/play`)
  }
  const Panel = spot.directing ? DirectPanel : PANELS[spot.hand]
  // A phone has no room for the map and a talk at once.
  const isChatting = spot.tab === 'chat' && offer !== null
  return (
    <StudioContext value={context}>
      <div className="flex h-dvh flex-col overflow-hidden bg-ink text-cream">
        <StudioBar
          studio={isWorking ? { ...studio, undo: null, redo: null } : studio}
          problems={problems.length}
          onPlay={() => void play()}
          onPublish={() => setPublishing(true)}
          onRename={() => goTo({ tab: 'rules' })}
        />
        <main className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[5.5rem_1fr_25rem]">
          <TabRail
            tab={spot.tab}
            tabs={STUDIO_TABS.filter((tab) => tab !== 'chat' || offer)}
            onPick={(tab) => goTo({ tab })}
          />
          <div
            className={`flex min-h-0 min-w-0 shrink-0 flex-col lg:h-auto ${isChatting ? 'h-[26dvh]' : spot.directing === 'moves' ? 'h-[58dvh]' : 'h-[42dvh]'}`}
          >
            <StudioStage />
            {spot.directing !== 'moves' && (
              <div className={isChatting || spot.directing ? 'max-lg:hidden' : 'contents'}>
                <StoryMap problems={problems} />
              </div>
            )}
          </div>
          <section
            key={`${spot.tab}-${spot.directing !== null}`}
            aria-labelledby="studio-panel"
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto border-cream/10 bg-ink p-4 max-lg:border-t-2 lg:border-l-2"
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
}

const NEEDS_CARE = ['failed', 'full', 'refused', 'not-on-device']

function StudioBar({ studio, problems, onPlay, onPublish, onRename }: StudioBarProps) {
  const { t } = useTranslation('studio')
  const { story, status, undo, redo, persist } = studio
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
          {t(`save.${status}`)}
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
      <IconButton label={t('bar.undo')} disabled={!undo} onClick={() => undo?.()}>
        ↶
      </IconButton>
      <span className="max-sm:hidden">
        <IconButton label={t('bar.redo')} disabled={!redo} onClick={() => redo?.()}>
          ↷
        </IconButton>
      </span>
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
