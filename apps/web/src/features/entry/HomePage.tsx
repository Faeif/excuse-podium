import { type AssetId, assetUrl } from '@ep/assets'
import type { resources } from '@ep/i18n'
import { motion } from 'motion/react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { useSession } from '../../lib/auth-client.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { LanguageSwitcher } from '../../ui/LanguageSwitcher.tsx'
import { StageFrame } from '../../ui/StageFrame.tsx'
import { resolveJoinRoomPath } from './joinRoom.ts'
import { loginPath } from './returnPath.ts'

type HomeCopy = typeof resources.th.entry.home

const EPISODES_PATH = '/episodes'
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
  const { t } = useTranslation(['entry', 'common'])
  const copy = t('home', { returnObjects: true })

  return (
    <StageFrame hideNav fullBleed>
      <div className="relative isolate flex flex-1 flex-col overflow-hidden">
        <img
          src={assetUrl('backdrop.game-show-stage', 1536)}
          alt=""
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
              className="rounded-lg border-3 border-ink bg-marquee p-5 text-ink shadow-offset-onair sm:p-6"
            >
              <h2 className="font-display text-title font-bold">{copy.joinHeading}</h2>
              <p className="mb-4 text-body">{copy.joinHint}</p>
              <JoinRoomForm copy={copy} />
            </motion.section>
            <motion.section
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ ...ENTRANCE, delay: 0.25 }}
              className="rounded-lg border-2 border-cream/20 bg-ink-soft p-5 shadow-float sm:p-6"
            >
              <h2 className="font-display text-title font-bold">{copy.hostHeading}</h2>
              <p className="mb-4 text-body text-cream-dim">{copy.hostHint}</p>
              <HostEntry copy={copy} />
            </motion.section>
          </div>
        </div>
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
      className="pointer-events-none mx-auto mt-4 flex w-full max-w-[min(24rem,36dvh)] items-end justify-center lg:mt-auto lg:max-w-none lg:pt-6"
    >
      {HERO_CAST.map(({ id, className }, index) => (
        <motion.img
          key={id}
          src={assetUrl(id, 512)}
          alt=""
          width={512}
          height={512}
          initial={{ y: '40%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...ENTRANCE, delay: index * 0.08 }}
          className={`h-auto shrink-0 ${className}`}
        />
      ))}
    </div>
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
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <label htmlFor="join-code" className="flex flex-col gap-1">
        <span className="font-display text-label font-bold">{copy.code}</span>
        <input
          id="join-code"
          name="code"
          placeholder={copy.codePlaceholder}
          className="min-h-20 w-full rounded-md border-3 border-ink bg-cream px-3 text-center font-display text-hero font-bold tracking-wider text-ink uppercase placeholder:text-ink/20 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-ink"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalidCode}
          aria-describedby={invalidCode ? 'entry-room-code-error' : undefined}
          onChange={() => setInvalidCode(false)}
        />
      </label>
      {invalidCode && (
        <p
          id="entry-room-code-error"
          role="alert"
          className="rounded-md bg-ink px-3 py-2 text-label text-cream"
        >
          {copy.invalidCode}
        </p>
      )}
      <Button type="submit" size="lg" variant="danger" className="text-title!">
        {copy.join}
      </Button>
    </form>
  )
}

function HostEntry({ copy }: { copy: HomeCopy }) {
  const { data: session } = useSession()
  return (
    <div className="flex flex-col gap-2">
      <Link
        href={session?.user ? EPISODES_PATH : loginPath(EPISODES_PATH)}
        className={`${buttonClass('primary', 'lg')} w-full`}
      >
        {copy.hostCta}
      </Link>
      <Link href={EPISODES_PATH} className={`${buttonClass('ghost')} w-full`}>
        {copy.browseEpisodes}
      </Link>
    </div>
  )
}
