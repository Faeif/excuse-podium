import type { resources } from '@ep/i18n'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { z } from 'zod'
import { authClient, useSession } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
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
  'min-h-11 w-full rounded-md border-2 border-ink bg-ink px-3 py-2 text-body text-cream focus-visible:outline-3 focus-visible:outline-marquee'

export function HomePage() {
  const { t } = useTranslation(['entry', 'common'])
  const copy = t('home', { returnObjects: true })

  return (
    <StageFrame hideNav>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="font-display text-title font-black italic text-marquee">
          {t('app.wordmark', { ns: 'common' })}
        </p>
        <LanguageSwitcher />
      </header>
      <h1 className="mb-6 font-display text-display font-black text-cream">{copy.heading}</h1>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card variant="stage">
          <h2 className="mb-4 font-display text-title font-extrabold">{copy.hostHeading}</h2>
          <HostSignInForm copy={copy} />
        </Card>
        <Card variant="stage">
          <h2 className="mb-4 font-display text-title font-extrabold">{copy.joinHeading}</h2>
          <JoinRoomForm copy={copy} />
        </Card>
      </div>
    </StageFrame>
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
        <span>{copy.code}</span>
        <input
          name="code"
          className={INPUT_CLASS}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalidCode}
          aria-describedby={invalidCode ? 'entry-room-code-error' : undefined}
          onChange={() => setInvalidCode(false)}
        />
      </label>
      {invalidCode && (
        <p id="entry-room-code-error" role="alert" className="text-label text-onair">
          {copy.invalidCode}
        </p>
      )}
      <Button type="submit" size="lg">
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

function HostSignInForm({ copy }: { copy: HomeCopy }) {
  const { data: session } = useSession()
  const googleAvailable = useGoogleSignInAvailable()
  const { state, signIn } = useHomeSignIn()
  const pending = state === 'submitting'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    void signIn({
      method: 'email',
      email: String(values.get('email') ?? '').trim(),
      password: String(values.get('password') ?? ''),
    })
  }

  if (session?.user) {
    return (
      <Link
        href={EPISODES_PATH}
        className="inline-flex min-h-11 items-center rounded-pill px-3 font-bold text-marquee underline"
      >
        {copy.browseEpisodes}
      </Link>
    )
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} aria-busy={pending}>
      <label className="flex flex-col gap-1">
        <span>{copy.email}</span>
        <input name="email" type="email" className={INPUT_CLASS} autoComplete="email" required />
      </label>
      <label className="flex flex-col gap-1">
        <span>{copy.password}</span>
        <input
          name="password"
          type="password"
          className={INPUT_CLASS}
          autoComplete="current-password"
          required
        />
      </label>
      {state === 'failed' && (
        <p role="alert" className="text-label text-onair">
          {copy.signInError}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? copy.signingIn : copy.signIn}
      </Button>
      {googleAvailable && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => void signIn({ method: 'google' })}
        >
          {copy.google}
        </Button>
      )}
    </form>
  )
}
