import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { z } from 'zod'
import { authClient } from '../../lib/auth-client.ts'
import { loginPath } from './returnPath.ts'

const REQUEST_TIMEOUT_MS = 8000
const AuthConfig = z.object({ auth: z.object({ google: z.boolean() }) })

export type SignInRequest =
  | { method: 'google' }
  | { method: 'email'; email: string; password: string }
  | { method: 'register'; name: string; email: string; password: string }
export type SignInFailure = 'credentials' | 'emailTaken' | 'register' | 'google' | 'network'
export type SignInState =
  { status: 'idle' } | { status: 'submitting' } | { status: 'failed'; reason: SignInFailure }

const REJECTED = {
  google: 'google',
  email: 'credentials',
  register: 'register',
} as const satisfies Record<SignInRequest['method'], SignInFailure>

export function useGoogleSignInAvailable() {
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
  return request.method === 'email'
    ? authClient.signIn.email({ email, password }, { signal })
    : authClient.signUp.email({ name: request.name, email, password }, { signal })
}

function explain(
  method: SignInRequest['method'],
  error: { status: number; code?: string } | null,
): SignInFailure {
  if (error?.code?.startsWith('USER_ALREADY_EXISTS')) return 'emailTaken'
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
