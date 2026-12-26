import { MIN_PASSWORD_LENGTH, type NewAccount } from '@ep/contracts'
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from 'better-auth/api'
import type { Pool } from 'pg'
import { z } from 'zod'
import { hasAccount, mayMail, wasJustMailed } from '../adapters/accounts.ts'
import { passwordProblem, type SignUpLookups, signUpProblem } from '../domain/signUpRules.ts'
import type { Mailer } from './mail.ts'

const SIGN_UP = '/sign-up/email'
const RESEND = '/email-otp/send-verification-otp'
const FORGOT = '/email-otp/request-password-reset'
const RESET = '/email-otp/reset-password'
const CHANGE = '/change-password'

const NewAccountBody = z.object({ name: z.string(), email: z.email(), password: z.string() })
const ResendBody = z.object({ email: z.email(), type: z.literal('email-verification') })
const ForgotBody = z.object({ email: z.email() })
const ResetBody = z.object({ email: z.email(), password: z.string() })
const ChangeBody = z.object({ newPassword: z.string() })

const refuse = (code: string) => new APIError('BAD_REQUEST', { code, message: code })
const tooSoon = () => new APIError('TOO_MANY_REQUESTS', { code: 'EMAIL_JUST_SENT' })

/**
 * What the library does not look at itself: who may sign up, how good a password is, and how much
 * mail one address gets. A request that makes no sense at all is left for the library to refuse.
 */
export const checkBefore = (pool: Pool, lookups: SignUpLookups) => {
  async function checkPassword(owner: NewAccount) {
    if (owner.password.length < MIN_PASSWORD_LENGTH) return
    const code = await passwordProblem(owner, lookups)
    if (code) throw refuse(code)
  }
  async function checkNewAccount(body: unknown) {
    const { data: account } = NewAccountBody.safeParse(body)
    if (!account || account.password.length < MIN_PASSWORD_LENGTH) return
    const code = await signUpProblem(account, lookups, (email) => hasAccount(pool, email))
    if (code) throw refuse(code)
  }
  return createAuthMiddleware(async (ctx) => {
    if (ctx.path === SIGN_UP) return checkNewAccount(ctx.body)
    if (ctx.path === RESEND) {
      // The same address can send numbers for other uses, which have pages of their own or none.
      const { data } = ResendBody.safeParse(ctx.body)
      if (!data) throw refuse('INVALID_EMAIL')
      if ((await wasJustMailed(pool, data.email)) || !(await mayMail(pool, data.email)))
        throw tooSoon()
    }
    if (ctx.path === FORGOT) {
      // Counted for every address alike, so that the answer says nothing about who has an account.
      const { data } = ForgotBody.safeParse(ctx.body)
      if (data && !(await mayMail(pool, data.email))) throw tooSoon()
    }
    if (ctx.path === RESET) {
      const { data } = ResetBody.safeParse(ctx.body)
      if (data) await checkPassword({ ...data, name: '' })
    }
    if (ctx.path === CHANGE) {
      const { data } = ChangeBody.safeParse(ctx.body)
      const user = (await getSessionFromCtx(ctx))?.user
      if (data && user) await checkPassword({ ...user, password: data.newPassword })
    }
  })
}

/** Tells the owner that a password was changed, in case it was somebody else. */
export const tellAfter = (mailer: Mailer | undefined) =>
  createAuthMiddleware(async (ctx) => {
    if (!mailer || (ctx.path !== RESET && ctx.path !== CHANGE)) return
    if (isAPIError(ctx.context.returned)) return
    const { data } = ForgotBody.safeParse(
      ctx.path === RESET ? ctx.body : (await getSessionFromCtx(ctx))?.user,
    )
    if (!data) return
    // The password is changed by now. That must not look as if it had failed.
    await mailer
      .passwordChanged(data.email)
      .catch((error: unknown) => ctx.context.logger.error('password_change_not_told', error))
  })
