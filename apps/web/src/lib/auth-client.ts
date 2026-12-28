import { oauthProviderClient } from '@better-auth/oauth-provider/client'
import { emailOTPClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import { unsubscribeDevicePush } from './pwa.ts'

/**
 * Host authentication client (Email/Password + Google OAuth).
 * Uses same-origin `/api/auth` (proxied to `services/api` by Vite in dev, same-origin on Cloud Run in prod).
 */
export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173',
  // Carries an AI app's request along while somebody signs in and answers it.
  plugins: [oauthProviderClient(), emailOTPClient()],
})

export const { signIn, signUp, useSession } = authClient

/** Detaches this browser's Web Push subscription before ending the session so shared devices never leak alerts. */
export async function signOut(...args: Parameters<typeof authClient.signOut>) {
  await unsubscribeDevicePush().catch(() => {})
  return authClient.signOut(...args)
}
