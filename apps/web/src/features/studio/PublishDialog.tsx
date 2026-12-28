import {
  type CreatedStory,
  type SavedStory,
  type StoryProblem,
  unreachedEndings,
} from '@ep/contracts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Switch } from '../../ui/Switch.tsx'
import { AgeGate } from '../age/AgeGate.tsx'
import { ListingRequest } from '../community/ListingRequest.tsx'
import { publishMyStory } from '../create/madeStories.ts'
import { PublishedCard } from '../create/PublishedCard.tsx'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { PenName } from '../creators/PenName.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { CoverPreview } from './CoverPanel.tsx'
import { type Spot, useStudioContext } from './studioContext.ts'

interface PublishDialogProps {
  problems: readonly StoryProblem[]
  saved: SavedStory | null
  signedIn: boolean
  persist: () => Promise<SavedStory | null>
  onPublished: (saved: SavedStory) => void
  onPlay: () => void
  onClose: () => void
}

const REFUSALS = ['failed', 'refused', 'pictureGone', 'adultWords', 'adultFront', 'age'] as const

function whyRefused(error: unknown, isAdult: boolean): (typeof REFUSALS)[number] {
  if (!(error instanceof SaveRejected)) return 'failed'
  if (error.code === 'ADULTS_ONLY' && error.status === 403) return 'age'
  if (error.code === 'ADULTS_ONLY') return isAdult ? 'adultFront' : 'adultWords'
  if (error.status !== 422 || !error.code) return 'failed'
  return error.code === 'PICTURE_GONE' ? 'pictureGone' : 'refused'
}

/** The way out to other players: fix what is missing, play it once, publish. */
export function PublishDialog(props: PublishDialogProps) {
  const { problems, saved, signedIn, persist, onPublished, onPlay, onClose } = props
  const { t } = useTranslation('studio')
  const { story, edit } = useStudioContext()
  const dialog = useRef<HTMLDialogElement>(null)
  const [state, setState] = useState<'idle' | 'publishing' | 'done' | (typeof REFUSALS)[number]>(
    'idle',
  )
  useEffect(() => dialog.current?.showModal(), [])
  const isWritten = problems.length === 0
  const publish = async () => {
    setState('publishing')
    const current = await persist()
    if (!current) return setState('failed')
    try {
      onPublished(await publishMyStory(current.id))
      setState('done')
    } catch (error) {
      setState(whyRefused(error, story.adult ?? false))
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label={t('publish.heading')}
      onClose={onClose}
      className="m-auto max-h-[92dvh] w-[min(32rem,94vw)] flex-col gap-4 overflow-y-auto rounded-card border-3 border-ink bg-ink-soft p-5 text-cream shadow-stage backdrop:bg-ink/80 open:flex"
    >
      <header className="flex items-center justify-between gap-3">
        <h2 className="font-display text-title font-black italic">{t('publish.heading')}</h2>
        <Button size="sm" variant="ghost" onClick={() => dialog.current?.close()}>
          {t('close')}
        </Button>
      </header>
      {state === 'done' && saved ? (
        <>
          <PublishedCard sharePath={`/s/${saved.slug}`} />
          <Link href={`/create/new?partOf=${saved.id}`} className={buttonClass('secondary', 'lg')}>
            {t('part.write')}
          </Link>
          <PenName />
          <ListingRequest storyId={saved.id} />
        </>
      ) : (
        <>
          <Cover onGo={() => dialog.current?.close()} />
          <Check isDone={isWritten} text={t('publish.written')}>
            {!isWritten && <ProblemList problems={problems} onGo={() => dialog.current?.close()} />}
          </Check>
          {isWritten && <LostEndings onGo={() => dialog.current?.close()} />}
          {signedIn ? (
            <Check isDone={saved?.finished ?? false} text={t('publish.finished')}>
              <Button size="sm" variant="secondary" disabled={!isWritten} onClick={onPlay}>
                {t('publish.play')}
              </Button>
            </Check>
          ) : (
            <Check isDone={false} text={t('publish.signIn')}>
              <Link href={loginPath('/create/new')} className={buttonClass('secondary', 'sm')}>
                {t('publish.signInCta')}
              </Link>
            </Check>
          )}
          <Switch isOn={story.remix} onChange={(remix) => edit((now) => ({ ...now, remix }))}>
            <strong className="block font-display text-label">{t('publish.remix')}</strong>
            <span className="text-caption text-cream-dim">{t('publish.remixHint')}</span>
          </Switch>
          <Switch
            isOn={story.adult ?? false}
            onChange={(isOn) => {
              setState('idle')
              edit(({ adult: _, ...now }) => (isOn ? { ...now, adult: true } : now))
            }}
          >
            <strong className="block font-display text-label">{t('publish.adult')}</strong>
            <span className="text-caption text-cream-dim">{t('publish.adultHint')}</span>
          </Switch>
          {story.adult && signedIn && <AgeGate here="/create" />}
          {state !== 'idle' && state !== 'publishing' && state !== 'done' && (
            <p role="alert" className="text-label font-bold text-onair">
              {t(`publish.${state}`)}
            </p>
          )}
          <Button
            size="lg"
            disabled={!isWritten || !saved?.finished || state === 'publishing'}
            onClick={() => void publish()}
          >
            {t(
              state === 'publishing'
                ? 'publish.publishing'
                : saved?.version
                  ? 'publish.again'
                  : 'publish.publish',
            )}
          </Button>
          {saved?.version && (
            <Link href={`/s/${saved.slug}`} className="text-center text-label underline">
              {t('publish.open')}
            </Link>
          )}
          {saved?.version && <ListingRequest storyId={saved.id} />}
        </>
      )}
    </dialog>
  )
}

/** The last look at what everybody else sees first. */
function Cover({ onGo }: { onGo: () => void }) {
  const { goTo } = useStudioContext()
  const { t } = useTranslation('studio')
  return (
    <section className="flex items-center gap-4 rounded-md bg-ink p-4">
      <CoverPreview className="w-32" />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        <p className="text-small text-balance text-cream-dim">{t('cover.seen')}</p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            goTo({ tab: 'cover' })
            onGo()
          }}
        >
          {t('cover.change')}
        </Button>
      </div>
    </section>
  )
}

function Check({
  isDone,
  text,
  children,
}: {
  isDone: boolean
  text: string
  children: React.ReactNode
}) {
  const { t } = useTranslation('studio')
  return (
    <section className="flex gap-3">
      <span
        role="img"
        aria-label={t(isDone ? 'publish.done' : 'publish.todo')}
        className={`flex size-8 shrink-0 items-center justify-center rounded-pill font-display text-label font-black ${isDone ? 'bg-saved text-ink' : 'border-2 border-cream/40 text-cream-dim'}`}
      >
        {isDone ? '✓' : ''}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <h3 className="font-display text-label font-bold">{text}</h3>
        {children}
      </div>
    </section>
  )
}

/** Where a problem is, in the creator's own words, and how to get there. */
function locate(
  story: CreatedStory,
  { at, code }: StoryProblem,
): { spot: Partial<Spot>; name: string | undefined } {
  const scene = story.scenes.findIndex(({ id }) => id === at)
  if (scene >= 0) {
    return {
      spot: { tab: 'scenes', scene: at, line: 0 },
      name: story.scenes[scene]?.name || String(scene + 1),
    }
  }
  const ending = story.endings.find(({ id }) => id === at)
  if (ending) return { spot: { tab: 'endings', ending: at }, name: ending.title }
  const member = story.cast.find(({ id }) => id === at)
  if (member) return { spot: { tab: 'cast', cast: at }, name: member.name }
  const item = story.items?.find(({ id }) => id === at)
  if (item) return { spot: { tab: 'items', item: at }, name: item.name }
  const home = story.scenes.find(({ things }) => things?.some(({ id }) => id === at))
  if (home) {
    const name = home.things?.find(({ id }) => id === at)?.name
    return { spot: { tab: 'scenes', scene: home.id, line: 0, thing: at }, name }
  }
  const meter = story.meters.find(({ id }) => id === at)
  if (meter) return { spot: { tab: 'meters' }, name: meter.label }
  return { spot: { tab: code === 'needs-words' ? 'rules' : 'cover' }, name: undefined }
}

function ProblemList({ problems, onGo }: { problems: readonly StoryProblem[]; onGo: () => void }) {
  const { story, goTo } = useStudioContext()
  const { t } = useTranslation('studio')
  return (
    <ul className="flex max-h-60 w-full flex-col gap-1 overflow-y-auto">
      {problems.map((problem) => {
        const { code, at } = problem
        const { spot, name } = locate(story, problem)
        return (
          <li key={`${code}-${at}`}>
            <button
              type="button"
              onClick={() => {
                goTo(spot)
                onGo()
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md bg-ink px-3 py-2 text-left text-small hover:bg-ink/60 focus-visible:outline-3 focus-visible:outline-cream"
            >
              <strong className="shrink-0 font-display text-marquee">
                {t(`tab.${spot.tab ?? 'rules'}`)}
                {name && ` · ${name}`}
              </strong>
              <span>{t(`problem.${code}`)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Not a mistake, but a creator wants to know when nobody can ever see an ending. */
function LostEndings({ onGo }: { onGo: () => void }) {
  const { story, goTo } = useStudioContext()
  const { t } = useTranslation('studio')
  const lost = useMemo(() => unreachedEndings(story) ?? [], [story])
  if (lost.length === 0) return null
  return (
    <section className="flex flex-col gap-2 rounded-md border-2 border-marquee p-3">
      <h3 className="font-display text-label font-bold text-marquee">{t('publish.lostEndings')}</h3>
      {story.endings
        .filter(({ id }) => lost.includes(id))
        .map(({ id, title }) => (
          <Button
            key={id}
            size="sm"
            variant="secondary"
            onClick={() => {
              goTo({ tab: 'endings', ending: id })
              onGo()
            }}
          >
            {t('publish.fixEnding', { title })}
          </Button>
        ))}
    </section>
  )
}
