import { type AssetId, assetUrl } from '@ep/assets'
import type { resources } from '@ep/i18n'
import { motion } from 'motion/react'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearch } from 'wouter'
import { useSession } from '../../lib/auth-client.ts'
import { BrandLogo } from '../../ui/BrandLogo.tsx'
import { Button } from '../../ui/Button.tsx'
import { LanguageSwitcher } from '../../ui/LanguageSwitcher.tsx'
import { StageFrame } from '../../ui/StageFrame.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { safeReturnPath } from './returnPath.ts'
import {
  type SignInRequest,
  type SignInState,
  useGoogleSignInAvailable,
  useSignIn,
} from './useSignIn.ts'

type LoginCopy = typeof resources.th.entry.login
type AccountMode = 'email' | 'register'
type Mood = 'neutral' | 'roast-laugh' | 'facepalm-done'

const MIN_PASSWORD_LENGTH = 8
const ENTRANCE = { type: 'spring', stiffness: 200, damping: 20 } as const
const CROWD = [
  { who: 'fantasy-throne.king', className: 'max-md:hidden' },
  { who: 'dorm-night.ton', className: 'max-md:hidden' },
  { who: 'rooftop-mookata.palm', className: 'max-md:-mr-8 md:hidden' },
  { who: 'classroom-r301.captain-joke', className: 'md:hidden' },
  { who: 'office-meeting.hr-head', className: 'max-md:-ml-8 md:order-last' },
  { who: 'office-meeting.vip-client', className: 'max-md:hidden md:ml-auto!' },
] as const

export function LoginPage() {
  const { t } = useTranslation('entry')
  const copy = t('login', { returnObjects: true })
  const params = new URLSearchParams(useSearch())
  const returnTo = safeReturnPath(params.get('next'), window.location.origin)
  // An AI app sent them here. Signing in leads on to its question by itself.
  const isForApp = params.has('client_id') && params.has('sig')
  const [, navigate] = useLocation()
  const { data: session } = useSession()
  const googleAvailable = useGoogleSignInAvailable()
  const { state, signIn, clearFailure } = useSignIn(isForApp ? null : returnTo, params.has('error'))
  const [mode, setMode] = useState<AccountMode>('email')
  const signedIn = Boolean(session?.user)

  useEffect(() => {
    if (signedIn && !isForApp) navigate(returnTo, { replace: true })
  }, [signedIn, isForApp, navigate, returnTo])

  const mood: Mood =
    state.status === 'failed' ? 'facepalm-done' : mode === 'register' ? 'roast-laugh' : 'neutral'

  return (
    <StageFrame hideNav fullBleed>
      <div className="relative isolate flex flex-1 flex-col overflow-hidden">
        <img
          src={assetUrl('backdrop.game-show-stage', 1536)}
          alt=""
          className="absolute inset-0 -z-20 h-full w-full object-cover object-top"
        />
        <div className="absolute inset-0 -z-20 bg-gradient-to-b from-ink/70 via-ink/40 to-ink" />
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-4 sm:px-6 lg:pt-6">
          <Link href="/" className="rounded-sm focus-visible:outline-3 focus-visible:outline-cream">
            <BrandLogo className="whitespace-nowrap max-sm:[&>span]:text-lead" />
          </Link>
          <LanguageSwitcher />
        </header>
        <Crowd mood={mood} />
        <div className="flex flex-1 items-start justify-center px-4 pb-8 md:items-center md:py-8">
          <motion.section
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={ENTRANCE}
            className="w-full max-w-md rounded-lg border-3 border-ink bg-cream p-5 text-ink shadow-offset-marquee sm:p-7"
          >
            <p className="font-display text-label font-bold text-muted-on-cream">{copy.eyebrow}</p>
            <h1 className="font-display text-display font-black italic">
              {mode === 'register' ? copy.registerHeading : copy.heading}
            </h1>
            <Perks copy={copy} />
            {googleAvailable && (
              <GoogleButton
                label={copy.google}
                disabled={state.status === 'submitting'}
                onClick={() => void signIn({ method: 'google' })}
              />
            )}
            {googleAvailable && <Divider label={copy.or} />}
            <AccountForm
              copy={copy}
              mode={mode}
              state={state}
              onSubmit={(request) => void signIn(request)}
              onSwitch={() => {
                clearFailure()
                setMode(mode === 'email' ? 'register' : 'email')
              }}
            />
            <p className="mt-4 border-t-2 border-ink/10 pt-4 text-label">
              {copy.playerHint}{' '}
              <Link href="/" className="inline-block py-2 font-bold underline">
                {copy.playerLink}
              </Link>
            </p>
            <p className="text-caption text-muted-on-cream">
              {copy.privacyHint}{' '}
              <Link href="/privacy" className="inline-block py-2 underline">
                {copy.privacyLink}
              </Link>
            </p>
          </motion.section>
        </div>
      </div>
    </StageFrame>
  )
}

function Crowd({ mood }: { mood: Mood }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none -z-10 -mb-4 flex items-end justify-center pt-2 md:absolute md:inset-x-0 md:bottom-0 md:mb-0 md:justify-start"
    >
      {CROWD.map(({ who, className }, index) => (
        <motion.img
          key={who}
          data-mood={mood}
          src={assetUrl(`cast.${who}.${mood}` satisfies AssetId, 512)}
          alt=""
          width={512}
          height={512}
          initial={{ y: '50%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ ...ENTRANCE, delay: index * 0.06 }}
          className={`h-auto w-[36%] max-w-40 shrink-0 md:w-[22%] md:max-w-sm md:not-first:-ml-20 ${className}`}
        />
      ))}
    </div>
  )
}

function Perks({ copy }: { copy: LoginCopy }) {
  return (
    <ul className="my-4 grid grid-cols-3 gap-2 text-center font-display text-caption font-bold">
      {(
        [
          ['sticker.megaphone', copy.perkRoom],
          ['sticker.pencil', copy.perkEpisodes],
          ['coin.mic-39', copy.perkCoins],
        ] as const
      ).map(([sticker, label]) => (
        <li key={label} className="flex flex-col items-center gap-1 rounded-md bg-ink/5 px-1 py-2">
          <Sticker id={sticker} size="sm" />
          {label}
        </li>
      ))}
    </ul>
  )
}

function GoogleButton({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-3 rounded-pill border-3 border-ink bg-ink px-5 font-display text-lead font-extrabold text-cream transition-transform hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ink active:translate-y-press disabled:opacity-50 motion-reduce:transition-none"
    >
      <span className="flex size-8 items-center justify-center rounded-pill bg-paper">
        <img src="/files/brand/google-g.svg" alt="" width={18} height={18} />
      </span>
      {label}
    </button>
  )
}

function Divider({ label }: { label: string }) {
  return (
    <div className="my-4 flex items-center gap-3 text-caption text-muted-on-cream before:h-0.5 before:flex-1 before:bg-ink/10 after:h-0.5 after:flex-1 after:bg-ink/10">
      {label}
    </div>
  )
}

interface AccountFormProps {
  copy: LoginCopy
  mode: AccountMode
  state: SignInState
  onSubmit: (request: SignInRequest) => void
  onSwitch: () => void
}

function AccountForm({ copy, mode, state, onSubmit, onSwitch }: AccountFormProps) {
  const registering = mode === 'register'
  const pending = state.status === 'submitting'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const read = (name: string) => String(values.get(name) ?? '')
    const account = { email: read('email').trim(), password: read('password') }
    onSubmit(
      registering
        ? { method: 'register', name: read('name').trim(), ...account }
        : { method: 'email', ...account },
    )
  }

  return (
    <form className="flex flex-col gap-3" aria-busy={pending} onSubmit={submit}>
      {state.status === 'failed' && (
        <p role="alert" className="rounded-md bg-ink px-3 py-2 text-label text-cream">
          {copy.failed[state.reason]}
        </p>
      )}
      {registering && (
        <PaperField
          label={copy.name}
          name="name"
          autoComplete="nickname"
          maxLength={40}
          pattern=".*\S.*"
        />
      )}
      <PaperField label={copy.email} name="email" type="email" autoComplete="email" />
      <PaperField
        label={registering ? copy.newPassword : copy.password}
        name="password"
        type="password"
        autoComplete={registering ? 'new-password' : 'current-password'}
        minLength={registering ? MIN_PASSWORD_LENGTH : undefined}
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? copy.pending : registering ? copy.registerCta : copy.signInCta}
      </Button>
      <button
        type="button"
        disabled={pending}
        onClick={onSwitch}
        className="min-h-11 cursor-pointer font-display text-label font-bold underline focus-visible:outline-3 focus-visible:outline-ink"
      >
        {registering ? copy.haveAccount : copy.needAccount}
      </button>
    </form>
  )
}

function PaperField({ label, ...input }: { label: string } & React.ComponentProps<'input'>) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-display text-label font-bold">{label}</span>
      <input
        required
        className="min-h-12 w-full rounded-md border-2 border-ink bg-paper px-3 text-body text-ink focus-visible:outline-3 focus-visible:outline-marquee"
        {...input}
      />
    </label>
  )
}
