import { betterAuth } from 'better-auth'
import type { Pool } from 'pg'
import { createPgPool } from '../adapters/postgres.ts'
import { type ApiEnv, parseApiEnv } from './env.ts'

export function createAuth(pool: Pool, env: ApiEnv) {
  const socialProviders =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : undefined

  return betterAuth({
    database: pool,
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [...new Set([env.APP_ORIGIN, env.BETTER_AUTH_URL])],
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    ...(socialProviders ? { socialProviders } : {}),
  })
}

export type AuthInstance = ReturnType<typeof createAuth>

// Default CLI export for `pnpm --filter @ep/api auth:migrate` (only instantiated when CLI loads this file directly).
let cliAuth: AuthInstance | undefined
export function getCliAuth(): AuthInstance {
  if (!cliAuth) {
    const env = parseApiEnv(process.env)
    cliAuth = createAuth(createPgPool(env.DATABASE_URL), env)
  }
  return cliAuth
}
