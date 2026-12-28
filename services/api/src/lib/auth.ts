import { cimd } from '@better-auth/cimd'
import { fetchClientMetadataResource } from '@better-auth/cimd/node'
import { mcp } from '@better-auth/mcp'
import { CONNECTOR_SCOPES, EMAIL_CODE_LENGTH, MIN_PASSWORD_LENGTH } from '@ep/contracts'
import { betterAuth } from 'better-auth'
import { emailOTP, jwt } from 'better-auth/plugins'
import type { Pool } from 'pg'
import type { AuthSecondaryStorage } from '../adapters/authStorage.ts'
import type { RateLimitStorage } from '../adapters/rateLimits.ts'
import { type SignUpLookups, signUpLookups } from '../domain/signUpRules.ts'
import { checkBefore, tellAfter } from './authChecks.ts'
import type { ApiEnv } from './env.ts'
import { accountMailer, EMAIL_CODE_MINUTES, type Mailer } from './mail.ts'
import { hashPassword, isPassword } from './passwordHash.ts'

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

/** Wrong guesses before a number stops working. */
const CODE_TRIES = 5
/** What the plugin can also do and nobody here uses. */
const UNUSED = [
  '/sign-in/email-otp',
  '/email-otp/check-verification-otp',
  '/forget-password/email-otp',
  '/email-otp/request-email-change',
  '/email-otp/change-email',
]

/** Proves an address with a mailed number, for a new account or a forgotten password. */
const codeByMail = (mailer: Mailer) =>
  emailOTP({
    otpLength: EMAIL_CODE_LENGTH,
    expiresIn: EMAIL_CODE_MINUTES * 60,
    allowedAttempts: CODE_TRIES,
    storeOTP: 'hashed',
    disableSignUp: true,
    overrideDefaultEmailVerification: true,
    // One address may stand for a whole classroom. A single code is guarded by its tries.
    rateLimit: { window: 60, max: 60 },
    sendVerificationOTP: ({ email, otp, type }) =>
      mailer.code(email, type === 'forget-password' ? 'reset' : 'confirm', otp),
  })

/** A room full of people shares one address, so these only stop machines. */
const LIMITS = {
  '/sign-up/email': { window: 3600, max: 40 },
  '/sign-in/email': { window: 60, max: 30 },
}

export interface AuthParts {
  lookups?: SignUpLookups
  /** Counts requests for all servers together. Without it each server counts its own. */
  limits?: RateLimitStorage
  /** Redis session cache so authenticated requests skip Postgres session lookups. */
  secondaryStorage?: AuthSecondaryStorage
}

export function createAuth(
  pool: Pool,
  env: ApiEnv,
  { lookups = signUpLookups, limits, secondaryStorage }: AuthParts = {},
) {
  const isProd = env.NODE_ENV === 'production'
  // Off until a sender has been set up.
  const mailer = accountMailer(env)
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
    ...(secondaryStorage && { secondaryStorage }),
    ...(secondaryStorage && { session: { storeSessionInDatabase: true } }),
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [...new Set([env.APP_ORIGIN, env.BETTER_AUTH_URL])],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      requireEmailVerification: Boolean(mailer),
      revokeSessionsOnPasswordReset: true,
      password: { hash: hashPassword, verify: isPassword },
    },
    account: { encryptOAuthTokens: true },
    ...(mailer && { emailVerification: { sendOnSignIn: true } }),
    rateLimit: { customRules: LIMITS, ...(limits && { customStorage: limits }) },
    hooks: { before: checkBefore(pool, lookups), after: tellAfter(mailer) },
    advanced: {
      useSecureCookies: isProd,
      trustedProxyHeaders: isProd,
      ipAddress: {
        // Prefer x-ep-client-ip (stripped & stamped by app.ts from verified extractClientIp).
        ipAddressHeaders: ['x-ep-client-ip', 'x-forwarded-for'],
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
    disabledPaths: ['/token', ...UNUSED],
    plugins: [...connectorLogin(env), ...(mailer ? [codeByMail(mailer)] : [])],
  })
}

export type AuthInstance = ReturnType<typeof createAuth>
