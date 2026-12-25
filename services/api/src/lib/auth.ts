import { cimd } from '@better-auth/cimd'
import { fetchClientMetadataResource } from '@better-auth/cimd/node'
import { mcp } from '@better-auth/mcp'
import { CONNECTOR_SCOPES } from '@ep/contracts'
import { betterAuth } from 'better-auth'
import { jwt } from 'better-auth/plugins'
import type { Pool } from 'pg'
import type { ApiEnv } from './env.ts'

/** The address people give to their AI app. */
export const connectorUrl = (env: Pick<ApiEnv, 'BETTER_AUTH_URL'>) =>
  `${env.BETTER_AUTH_URL}/api/mcp`

/** Lets AI apps sign in as somebody who agreed to it. */
const connectorLogin = (env: ApiEnv) => [
  jwt({ disableSettingJwtHeader: true }),
  mcp({
    loginPage: '/login',
    consentPage: '/connect',
    resource: connectorUrl(env),
    scopes: [...CONNECTOR_SCOPES, 'offline_access'],
    // Apps that cannot introduce themselves with a web address of their own register here.
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    clientRegistrationDefaultApplicationType: 'infer',
    // Everybody who uses the same AI app comes from the same few addresses.
    rateLimit: { token: { window: 60, max: 300 }, register: { window: 60, max: 60 } },
  }),
  cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
]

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
    // The connector's own tokens come from /oauth2/token. This one would hand out a login as a token.
    disabledPaths: ['/token'],
    plugins: connectorLogin(env),
  })
}

export type AuthInstance = ReturnType<typeof createAuth>
