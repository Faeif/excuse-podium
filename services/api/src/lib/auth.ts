import { betterAuth } from 'better-auth'
import type { Pool } from 'pg'
import type { ApiEnv } from './env.ts'

export function createAuth(pool: Pool, env: ApiEnv) {
  const isProd = env.NODE_ENV === 'production'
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
    advanced: {
      useSecureCookies: isProd,
      trustedProxyHeaders: isProd,
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for'],
        ...(isProd
          ? {
              // Official GCP HTTP(S) Load Balancer & internal proxy CIDRs
              trustedProxies: ['130.211.0.0/22', '35.191.0.0/16', '10.0.0.0/8', '127.0.0.1/32'],
            }
          : {}),
      },
    },
    ...(socialProviders ? { socialProviders } : {}),
  })
}

export type AuthInstance = ReturnType<typeof createAuth>
