import { type AssetId, assetUrl } from '@ep/assets'
import type { CatalogListResponse, CatalogSummaryItem } from '@ep/contracts'
import type { resources } from '@ep/i18n'
import { motion } from 'motion/react'
import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { useSession } from '../../lib/auth-client.ts'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { LanguageSwitcher } from '../../ui/LanguageSwitcher.tsx'
import { StageFrame } from '../../ui/StageFrame.tsx'
import { ACCENT_TAG } from '../catalog/catalogApi.ts'
import { PosterCard } from '../catalog/PosterCard.tsx'
import {
  nextSessionSeed,
  readSessionSeen,
  recordSessionSeen,
  stockShelf,
} from '../catalog/recommend.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { usePlayModes } from '../room-setup/usePlayModes.ts'
import { readSoloSave } from '../solo/soloSave.ts'
import { resolveJoinRoomPath } from './joinRoom.ts'
import { loginPath } from './returnPath.ts'

type HomeCopy = typeof resources.th.entry.home

const EPISODES_PATH = '/episodes'
const SHELF_SIZE = 12
const HERO_CAST = [
  { id: 'cast.classroom-r301.captain-joke.roast-laugh', className: 'w-2/5' },
  {
    id: 'cast.classroom-r301.ajarn-pae.shocked-rage',
    className: 'z-10 -mx-12 w-[56%] lg:-mx-24 lg:w-[70%]',
  },
  { id: 'cast.classroom-r301.gossip-queen.shocked-rage', className: 'w-2/5' },
] as const satisfies readonly { id: AssetId; className: string }[]

const ENTRANCE = { type: 'spring', stiffness: 200, damping: 20 } as const

export function HomePage() {
  const { t } = useTranslation(['entry', 'common', 'lobby'])
  const { modes } = usePlayModes()
  const copy = t('home', { returnObjects: true })
  const { catalog } = useCatalog()
  const [seed, setSeed] = useState(nextSessionSeed)
  const [seenIds] = useState<ReadonlySet<string>>(readSessionSeen)
  const { unfinished, fresh } = useMemo(
    () => stockShelf(catalog?.items ?? [], readSoloSave, seed, seenIds),
    [catalog, seed, seenIds],
  )
  useEffect(() => {
    const shown = [...unfinished, ...fresh].slice(0, 6).map(({ id }) => id)
    recordSessionSeen(shown)
  }, [unfinished, fresh])

  return (
    <StageFrame hideNav fullBleed>
      <div className="relative isolate flex flex-1 flex-col overflow-hidden">
        <img
          src={assetUrl('backdrop.game-show-stage', 1536)}
          alt=""
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 -z-10 h-[60dvh] w-full object-cover object-top lg:h-full"
        />
        <div className="absolute inset-0 -z-10 h-[60dvh] bg-gradient-to-b from-ink/60 via-ink/50 to-ink lg:h-full lg:bg-gradient-to-r lg:from-ink/70 lg:via-ink/40 lg:to-ink/90" />

        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-4 sm:px-6 lg:pt-6">
          <OnAirPill label={copy.onAir} />
          <LanguageSwitcher />
        </header>

        <div className="mx-auto grid w-full max-w-6xl flex-1 px-4 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
          <section className="flex flex-col pt-6 lg:pt-12">
            <Wordmark />
            <h1 className="mt-4 font-display text-title font-bold text-balance text-cream lg:mt-6 lg:text-display">
              {copy.heading}
            </h1>
            <p className="mt-1 max-w-md text-body text-balance text-cream lg:text-lead">
              {copy.pitch}
            </p>
            <HeroCast />
          </section>

          <div className="relative z-10 -mt-3 flex flex-col gap-5 pb-8 lg:mt-0 lg:justify-center lg:py-10">
            <motion.section
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ ...ENTRANCE, delay: 0.15 }}
              className="flex flex-col gap-3 rounded-lg border-3 border-ink bg-marquee p-4 text-ink shadow-offset-onair sm:p-5"
            >
              <PlayNow
                copy={copy}
                story={unfinished[0] ?? fresh[0]}
                resumes={unfinished.length > 0}
              />
              <hr className="border-t-2 border-ink/20" />
              <h2 className="font-display text-label font-bold">{copy.joinHeading}</h2>
              <JoinRoomForm copy={copy} />
              {modes.includes('online') && (
                <Link
                  href="/rooms"
                  className="inline-flex min-h-11 items-center self-start font-display text-label font-bold underline"
                >
                  {t('open.home', { ns: 'lobby' })}
                </Link>
              )}
            </motion.section>
            <motion.section
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ ...ENTRANCE, delay: 0.25 }}
              className="rounded-lg border-2 border-cream/20 bg-ink-soft p-4 shadow-float sm:p-5"
            >
              <h2 className="font-display text-lead font-bold">{copy.hostHeading}</h2>
              <p className="mb-3 text-body text-cream-dim">{copy.hostHint}</p>
              <HostEntry copy={copy} />
            </motion.section>
          </div>
        </div>
        {catalog && (
          <StoryShelf
            copy={copy}
            seasons={catalog.seasons}
            items={[...unfinished, ...fresh].slice(0, SHELF_SIZE)}
            onShuffle={() => setSeed((value) => value + 1)}
          />
        )}
        <Link href={EPISODES_PATH} className={`${buttonClass('ghost')} mb-8 self-center`}>
          {copy.browseEpisodes}
        </Link>
      </div>
    </StageFrame>
  )
}

function Wordmark() {
  const { t } = useTranslation()
  const [first, ...rest] = t('app.name').split(' ')
  return (
    <motion.p
      initial={{ scale: 1.25, rotate: -8, opacity: 0 }}
      animate={{ scale: 1, rotate: -4, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 16 }}
      className="origin-left font-display max-lg:[@media(max-height:700px)]:text-display text-hero leading-none font-black text-marquee uppercase italic drop-shadow-lg lg:text-[length:calc(var(--text-mega)*1.3)]"
    >
      <span className="block max-lg:[@media(max-height:700px)]:inline">{first}</span>{' '}
      <span className="block pl-3 text-cream max-lg:[@media(max-height:700px)]:inline max-lg:[@media(max-height:700px)]:pl-0">
        {rest.join(' ')}
      </span>
    </motion.p>
  )
}

function OnAirPill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 self-start rounded-pill border-2 border-onair bg-ink px-4 py-1.5 font-display text-label font-bold text-cream">
      <span
        aria-hidden="true"
        className="size-2.5 animate-pulse rounded-pill bg-onair motion-reduce:animate-none"
      />
      {label}
    </span>
  )
}

function HeroCast() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none mx-auto mt-4 flex w-full max-w-[min(20rem,24dvh)] items-end justify-center lg:mt-auto lg:max-w-none lg:pt-6"
    >
      {HERO_CAST.map(({ id, className }, index) => (
        <motion.img
          key={id}
          src={assetUrl(id, 512)}
          alt=""
          width={512}
          height={512}
          fetchPriority="high"
          decoding="async"
          initial={{ y: '40%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...ENTRANCE, delay: index * 0.08 }}
          className={`h-auto shrink-0 ${className}`}
        />
      ))}
    </div>
  )
}

interface PlayNowProps {
  copy: HomeCopy
  story: CatalogSummaryItem | undefined
  resumes: boolean
}

/** One tap from the first link to the first scene, without an account. */
function PlayNow({ copy, story, resumes }: PlayNowProps) {
  const { i18n } = useTranslation()
  return (
    <div>
      <h2 className="font-display text-title font-bold">{copy.playHeading}</h2>
      <p className="mb-3 line-clamp-2 text-body">
        {story
          ? keepThaiWords(pickLocale(i18n.language, story.titleTh, story.titleEn))
          : copy.playHint}
      </p>
      <Link
        href={story ? `/stories/${story.id}/play` : EPISODES_PATH}
        className={`${buttonClass('danger', 'lg')} w-full text-title!`}
      >
        {resumes ? copy.resumeCta : copy.playCta}
      </Link>
    </div>
  )
}

interface StoryShelfProps {
  copy: HomeCopy
  seasons: CatalogListResponse['seasons']
  items: readonly CatalogSummaryItem[]
  onShuffle: () => void
}

function StoryShelf({ copy, seasons, items, onShuffle }: StoryShelfProps) {
  const { i18n } = useTranslation()
  return (
    <section
      aria-labelledby="home-shelf"
      className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pb-4 sm:px-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-shelf" className="font-display text-title font-bold">
          {copy.shelfHeading}
        </h2>
        <Button variant="secondary" size="sm" onClick={onShuffle}>
          {copy.shuffle}
        </Button>
      </div>
      <ul className="-mx-4 grid snap-x auto-cols-[30%] grid-flow-col gap-3 overflow-x-auto scroll-px-4 px-4 py-2 sm:auto-cols-[10rem]">
        {items.map((item) => {
          const season = seasons.find(({ id }) => id === item.seasonId)
          return (
            <li key={item.id} className="snap-start">
              <PosterCard
                item={item}
                seasonLabel={
                  season ? pickLocale(i18n.language, season.titleTh, season.titleEn) : ''
                }
                accent={ACCENT_TAG[season?.accentTone ?? 'marquee']}
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function JoinRoomForm({ copy }: { copy: HomeCopy }) {
  const [, navigate] = useLocation()
  const [invalidCode, setInvalidCode] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const path = resolveJoinRoomPath(String(values.get('code') ?? ''))
    if (path) navigate(path)
    else setInvalidCode(true)
  }

  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <div className="flex gap-2">
        <input
          name="code"
          aria-label={copy.code}
          placeholder={copy.codePlaceholder}
          className="min-h-14 w-full min-w-0 rounded-md border-3 border-ink bg-cream px-3 text-center font-display text-heading font-bold tracking-wider text-ink uppercase placeholder:text-ink/20 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ink"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalidCode}
          aria-describedby={invalidCode ? 'entry-room-code-error' : undefined}
          onChange={() => setInvalidCode(false)}
        />
        <Button type="submit" size="lg" variant="secondary" className="shrink-0">
          {copy.join}
        </Button>
      </div>
      {invalidCode && (
        <p
          id="entry-room-code-error"
          role="alert"
          className="rounded-md bg-ink px-3 py-2 text-label text-cream"
        >
          {copy.invalidCode}
        </p>
      )}
      <p className="text-small">{copy.joinHint}</p>
    </form>
  )
}

function HostEntry({ copy }: { copy: HomeCopy }) {
  const { data: session } = useSession()
  return (
    <Link
      href={session?.user ? EPISODES_PATH : loginPath(EPISODES_PATH)}
      className={`${buttonClass('primary', 'lg')} w-full`}
    >
      {copy.hostCta}
    </Link>
  )
}
