import { type AssetId, assetUrl } from '@ep/assets'
import type { resources } from '@ep/i18n'
import { motion } from 'motion/react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { z } from 'zod'
import { authClient, useSession } from '../../lib/auth-client.ts'
import { BrandLogo } from '../../ui/BrandLogo.tsx'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { LanguageSwitcher } from '../../ui/LanguageSwitcher.tsx'
import { StageFrame } from '../../ui/StageFrame.tsx'
import { resolveJoinRoomPath } from './joinRoom.ts'

type HomeCopy = typeof resources.th.entry.home
type SignInRequest = { method: 'email'; email: string; password: string } | { method: 'google' }
type SignInState = 'idle' | 'submitting' | 'failed'

const EPISODES_PATH = '/episodes'
const REQUEST_TIMEOUT_MS = 8000
const AuthConfig = z.object({ auth: z.object({ google: z.boolean() }) })
const INPUT_CLASS =
  'min-h-12 w-full rounded-md border-2 border-cream/25 bg-ink px-4 py-2 text-lead text-cream transition-colors hover:border-cream/50 focus-visible:border-marquee focus-visible:outline-3 focus-visible:outline-marquee'

const HERO_CAST = [
  { id: 'cast.classroom-r301.captain-joke.roast-laugh', className: 'w-2/5' },
  {
    id: 'cast.classroom-r301.ajarn-pae.shocked-rage',
    className: 'z-10 -mx-12 w-[56%] lg:-mx-20 lg:w-[62%]',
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
          <BrandLogo size="lg" className="max-sm:[&>span]:text-lead max-sm:[&>img]:size-11" />
          <LanguageSwitcher />
        </header>

        <div className="mx-auto grid w-full max-w-6xl flex-1 px-4 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
          <section className="flex flex-col pt-6 lg:pt-12">
            <OnAirPill label={copy.onAir} />
            <h1 className="mt-4 font-display text-hero font-bold text-balance text-cream lg:text-[length:calc(var(--text-mega)*1.5)] lg:mt-6 lg:leading-none">
              {copy.heading}
            </h1>
            <p className="mt-2 max-w-md text-lead text-balance text-cream">{copy.pitch}</p>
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
              <HostSignIn copy={copy} />
            </motion.section>
          </div>
        </div>
      </div>
    </StageFrame>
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
      className="pointer-events-none mx-auto mt-4 flex w-full max-w-sm items-end justify-center lg:mt-auto lg:max-w-none lg:pt-6"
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
      <label className="flex flex-col gap-1">
        <span className="font-display text-label font-bold">{copy.code}</span>
        <input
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

function useGoogleSignInAvailable() {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    void fetch('/api/config', { signal })
      .then(async (response) => (response.ok ? AuthConfig.safeParse(await response.json()) : null))
      .then((parsed) => {
        if (!signal.aborted && parsed?.success) setAvailable(parsed.data.auth.google)
      })
      .catch(() => {
        if (!controller.signal.aborted) setAvailable(false)
      })
    return () => controller.abort()
  }, [])

  return available
}

function useHomeSignIn() {
  const [, navigate] = useLocation()
  const [state, setState] = useState<SignInState>('idle')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function signIn(credentials: SignInRequest) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setState('submitting')
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    try {
      const result =
        credentials.method === 'google'
          ? await authClient.signIn.social(
              { provider: 'google', callbackURL: EPISODES_PATH },
              { signal },
            )
          : await authClient.signIn.email(
              { email: credentials.email, password: credentials.password },
              { signal },
            )
      if (controller.signal.aborted) return
      if (result.error || !result.data) {
        setState('failed')
        return
      }
      setState('idle')
      if (credentials.method === 'email') navigate(EPISODES_PATH)
    } catch {
      if (!controller.signal.aborted) setState('failed')
    } finally {
      request.current = null
    }
  }

  return { state, signIn }
}

function HostSignIn({ copy }: { copy: HomeCopy }) {
  const { data: session } = useSession()
  const googleAvailable = useGoogleSignInAvailable()
  const { state, signIn } = useHomeSignIn()
  const [emailChoice, setEmailChoice] = useState<boolean | null>(null)
  const emailOpen = emailChoice ?? !googleAvailable
  const pending = state === 'submitting'

  if (session?.user) {
    return (
      <Link href={EPISODES_PATH} className={`${buttonClass('primary', 'lg')} w-full`}>
        {copy.browseEpisodes}
      </Link>
    )
  }

  return (
    <div className="flex flex-col gap-3" aria-busy={pending}>
      {googleAvailable && (
        <>
          <Button size="lg" disabled={pending} onClick={() => void signIn({ method: 'google' })}>
            {copy.google}
          </Button>
          <Button
            variant="ghost"
            aria-expanded={emailOpen}
            aria-controls="entry-email-form"
            onClick={() => setEmailChoice(!emailOpen)}
          >
            {copy.useEmail}
            <span
              aria-hidden="true"
              className={`transition-transform motion-reduce:transition-none ${emailOpen ? 'rotate-180' : ''}`}
            >
              ▾
            </span>
          </Button>
        </>
      )}
      {state === 'failed' && (
        <p
          role="alert"
          className="rounded-md border-2 border-onair px-3 py-2 text-label text-cream"
        >
          {copy.signInError}
        </p>
      )}
      <EmailSignInForm
        copy={copy}
        hidden={!emailOpen}
        pending={pending}
        primary={!googleAvailable}
        // Keeps the form open if Google sign-in turns out to be available while someone is typing.
        onFocus={() => setEmailChoice(true)}
        onSubmit={(email, password) => void signIn({ method: 'email', email, password })}
      />
    </div>
  )
}

interface EmailSignInFormProps {
  copy: HomeCopy
  hidden: boolean
  pending: boolean
  primary: boolean
  onFocus: () => void
  onSubmit: (email: string, password: string) => void
}

function EmailSignInForm({
  copy,
  hidden,
  pending,
  primary,
  onFocus,
  onSubmit,
}: EmailSignInFormProps) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    onSubmit(String(values.get('email') ?? '').trim(), String(values.get('password') ?? ''))
  }

  return (
    <form
      id="entry-email-form"
      className={hidden ? 'hidden' : 'flex flex-col gap-3'}
      onFocus={onFocus}
      onSubmit={submit}
    >
      <label className="flex flex-col gap-1">
        <span className="text-label">{copy.email}</span>
        <input name="email" type="email" className={INPUT_CLASS} autoComplete="email" required />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-label">{copy.password}</span>
        <input
          name="password"
          type="password"
          className={INPUT_CLASS}
          autoComplete="current-password"
          required
        />
      </label>
      <Button
        type="submit"
        size="lg"
        variant={primary ? 'primary' : 'secondary'}
        disabled={pending}
      >
        {pending ? copy.signingIn : copy.signIn}
      </Button>
    </form>
  )
}
