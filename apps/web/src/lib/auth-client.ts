import { oauthProviderClient } from '@better-auth/oauth-provider/client'
import { emailOTPClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

/**
 * Host authentication client (Email/Password + Google OAuth).
 * Uses same-origin `/api/auth` (proxied to `services/api` by Vite in dev, same-origin on Cloud Run in prod).
 */
export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173',
  // Carries an AI app's request along while somebody signs in and answers it.
  plugins: [oauthProviderClient(), emailOTPClient()],
})

export const { signIn, signUp, signOut, useSession } = authClient
