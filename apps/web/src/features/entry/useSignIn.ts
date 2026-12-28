import { SIGN_UP_PROBLEMS, type SignUpProblem } from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { z } from 'zod'
import { authClient } from '../../lib/auth-client.ts'
import { loginPath } from './returnPath.ts'

const REQUEST_TIMEOUT_MS = 8000
const AuthConfig = z.object({
  auth: z.object({ google: z.boolean(), mail: z.boolean().default(false) }),
})
export type SignInWays = z.infer<typeof AuthConfig>['auth']
const EMAIL_ONLY: SignInWays = { google: false, mail: false }

export interface Account {
  email: string
  password: string
}
export type SignInRequest =
  | { method: 'google' }
  | ({ method: 'email' } & Account)
  | ({ method: 'register'; name: string } & Account)
export type SignInFailure =
  | 'credentials'
  | 'emailTaken'
  | 'register'
  | 'google'
  | 'network'
  | 'tooMany'
  | 'unreachable'
  | 'throwaway'
  | 'short'
  | 'personal'
  | 'leaked'
export type SignInState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'failed'; reason: SignInFailure }
  /** The account is there, and its address has to be confirmed first. */
  | { status: 'mailed'; account: Account }

const REJECTED = {
  google: 'google',
  email: 'credentials',
  register: 'register',
} as const satisfies Record<SignInRequest['method'], SignInFailure>

const PROBLEMS: Record<SignUpProblem, SignInFailure> = {
  EMAIL_UNREACHABLE: 'unreachable',
  EMAIL_THROWAWAY: 'throwaway',
  EMAIL_TAKEN: 'emailTaken',
  PASSWORD_TOO_SHORT: 'short',
  PASSWORD_PERSONAL: 'personal',
  PASSWORD_COMPROMISED: 'leaked',
}

/** What this server is set up for, next to email and password. */
export function useSignInWays(): SignInWays {
  const [ways, setWays] = useState(EMAIL_ONLY)

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    void fetch('/api/config', { signal })
      .then(async (response) => (response.ok ? AuthConfig.safeParse(await response.json()) : null))
      .then((parsed) => {
        if (!signal.aborted && parsed?.success) setWays(parsed.data.auth)
      })
      .catch(() => {
        if (!controller.signal.aborted) setWays(EMAIL_ONLY)
      })
    return () => controller.abort()
  }, [])

  return ways
}

function send(request: SignInRequest, returnTo: string | null, signal: AbortSignal) {
  if (request.method === 'google') {
    return authClient.signIn.social(
      {
        provider: 'google',
        callbackURL: returnTo ?? undefined,
        errorCallbackURL: loginPath(returnTo ?? undefined),
      },
      { signal },
    )
  }
  const { email, password } = request
  const account = { email, password }
  return request.method === 'email'
    ? authClient.signIn.email(account, { signal })
    : authClient.signUp.email({ name: request.name, ...account }, { signal })
}

function explain(
  method: SignInRequest['method'],
  error: { status: number; code?: string } | null,
): SignInFailure {
  if (error?.code?.startsWith('USER_ALREADY_EXISTS')) return 'emailTaken'
  const problem = SIGN_UP_PROBLEMS.find((code) => code === error?.code)
  if (problem) return PROBLEMS[problem]
  if (error?.status === 429) return 'tooMany'
  if (error && (error.status === 0 || error.status >= 500)) return 'network'
  return REJECTED[method]
}

/** Without `returnTo`, the answer to signing in says where to go. */
export function useSignIn(returnTo: string | null, googleRejected: boolean) {
  const [, navigate] = useLocation()
  const [state, setState] = useState<SignInState>(
    googleRejected ? { status: 'failed', reason: 'google' } : { status: 'idle' },
  )
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function signIn(request: SignInRequest) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setState({ status: 'submitting' })
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    try {
      const { data, error } = await send(request, returnTo, signal)
      if (controller.signal.aborted) return
      const isUnconfirmed =
        error?.code === 'EMAIL_NOT_VERIFIED' ||
        (request.method === 'register' && data && 'token' in data && data.token === null)
      if (isUnconfirmed && request.method !== 'google') {
        const { email, password } = request
        setState({ status: 'mailed', account: { email, password } })
        return
      }
      if (error || !data) {
        setState({ status: 'failed', reason: explain(request.method, error) })
        return
      }
      setState({ status: 'idle' })
      if (request.method !== 'google' && returnTo) navigate(returnTo, { replace: true })
    } catch {
      if (!controller.signal.aborted) setState({ status: 'failed', reason: 'network' })
    } finally {
      pending.current = null
    }
  }

  return { state, signIn, clearFailure: () => setState({ status: 'idle' }) }
}
