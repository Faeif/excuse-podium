import { randomUUID } from 'node:crypto'
import { getMigrations } from 'better-auth/db/migration'
import { Pool } from 'pg'
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { createAuth } from '../../src/lib/auth.ts'
import { parseApiEnv } from '../../src/lib/env.ts'

const DATABASE_URL = process.env.TEST_DATABASE_URL
const isLocal = DATABASE_URL && ['localhost', '127.0.0.1'].includes(new URL(DATABASE_URL).hostname)
const SITE = 'http://localhost:5173'
const PASSWORD = 'four horses drink tea'

describe.skipIf(!isLocal)('signing up with an email', { timeout: 20_000 }, () => {
  const pool = new Pool({ connectionString: DATABASE_URL, max: 3 })
  const mine: string[] = []
  const environment = (more = {}) =>
    parseApiEnv({
      DATABASE_URL,
      REDIS_URL: 'redis://127.0.0.1:6379/1',
      BETTER_AUTH_SECRET: 's'.repeat(32),
      ROOM_TOKEN_SECRET: 'r'.repeat(32),
      ...more,
    })
  const lookupsThat = (isLeaked: boolean) => ({
    takesMail: async (host: string) => host !== 'nowhere.test',
    isLeaked: async () => isLeaked,
  })
  const signUp = (more: object, env = environment(), isLeaked = false) => {
    const email = `${randomUUID()}@kmutt.ac.th`
    mine.push(email)
    const auth = createAuth(pool, env, { lookups: lookupsThat(isLeaked) })
    return auth.handler(
      new Request(`${SITE}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: SITE },
        body: JSON.stringify({ name: 'Tester', email, password: PASSWORD, ...more }),
      }),
    )
  }
  beforeAll(async () => {
    await (await getMigrations(createAuth(pool, environment()).options)).runMigrations()
  })
  afterEach(() => vi.unstubAllGlobals())
  afterAll(async () => {
    await pool.query('DELETE FROM "user" WHERE email = ANY($1)', [mine])
    await pool.end()
  })

  test('a good account is let in at once', async () => {
    const answer = await signUp({})
    expect(answer.status).toBe(200)
    expect((await answer.json()).token).toEqual(expect.any(String))
  })

  test.each([
    ['EMAIL_UNREACHABLE', { email: 'mint@nowhere.test' }, false],
    ['EMAIL_THROWAWAY', { email: 'mint@mailinator.com' }, false],
    ['PASSWORD_PERSONAL', { password: 'tester1234' }, false],
    ['PASSWORD_TOO_SHORT', { password: 'tea4horse' }, false],
    ['PASSWORD_COMPROMISED', {}, true],
  ])('%s is said by name, so that it can be put right', async (code, wrong, isLeaked) => {
    const answer = await signUp(wrong, environment(), isLeaked)
    expect(answer.status).toBe(400)
    expect((await answer.json()).code).toBe(code)
  })

  test('the same mailbox under another spelling is one account', async () => {
    const user = `plain${randomUUID().replaceAll('-', '')}`
    mine.push(`${user}@gmail.com`)
    expect((await signUp({ email: `${user}@gmail.com` })).status).toBe(200)
    const again = await signUp({ email: `p.${user.slice(1)}+2@gmail.com` })
    expect(again.status).toBe(400)
    expect((await again.json()).code).toBe('EMAIL_TAKEN')
  })

  test('with a sender set up, a mailed number lets people in, and only the right one', async () => {
    const send = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}'))
    vi.stubGlobal('fetch', send)
    const env = environment({ EMAIL_FROM: 'Podium <hi@podium.test>', RESEND_API_KEY: 'key' })
    expect((await (await signUp({}, env)).json()).token).toBeNull()
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce())
    const mail = JSON.parse(String(send.mock.calls[0]?.[1].body))
    const email = mine.at(-1)
    expect(mail.to).toEqual([email])
    const code = /\d{6}/.exec(mail.subject)?.[0]

    const auth = createAuth(pool, env)
    const post = (path: string, body: object) =>
      auth.handler(
        new Request(`${SITE}/api/auth${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: SITE },
          body: JSON.stringify(body),
        }),
      )
    const signIn = () => post('/sign-in/email', { email, password: PASSWORD })
    const wrong = await post('/email-otp/verify-email', {
      email,
      otp: code === '111111' ? '2' : '111111',
    })
    expect((await wrong.json()).code).toBe('INVALID_OTP')

    const again = await post('/email-otp/send-verification-otp', {
      email,
      type: 'email-verification',
    })
    expect(again.status).toBe(429)
    expect(send).toHaveBeenCalledOnce()

    expect((await post('/email-otp/verify-email', { email, otp: code })).status).toBe(200)
    expect((await (await signIn()).json()).token).toEqual(expect.any(String))
    expect((await post('/sign-in/email-otp', { email, otp: code })).status).toBe(404)
  })

  /** A browser that keeps its cookie, on a site that can send mail. */
  function visitor(isLeaked = false) {
    const send = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}'))
    vi.stubGlobal('fetch', send)
    const env = environment({ EMAIL_FROM: 'Podium <hi@podium.test>', RESEND_API_KEY: 'key' })
    const auth = createAuth(pool, env, { lookups: lookupsThat(isLeaked) })
    let cookie = ''
    const post = async (path: string, body: object) => {
      const answer = await auth.handler(
        new Request(`${SITE}/api/auth${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: SITE, cookie },
          body: JSON.stringify(body),
        }),
      )
      const given = answer.headers.getSetCookie().map((line) => line.split(';')[0])
      if (given.length > 0) cookie = given.join('; ')
      return answer
    }
    const letters = () => send.mock.calls.map(([, init]) => JSON.parse(String(init.body)))
    const codeIn = (letter: { subject: string }) => /\d{6}/.exec(letter.subject)?.[0]
    return { post, letters, codeIn }
  }
  async function member() {
    await signUp({})
    const email = String(mine.at(-1))
    await pool.query('UPDATE "user" SET "emailVerified" = true WHERE email = $1', [email])
    return email
  }
  const NEW = 'seven boats sail home'

  test('a forgotten password is replaced with a mailed number, and other devices are out', async () => {
    const email = await member()
    const { post, letters, codeIn } = visitor()
    expect((await post('/sign-in/email', { email, password: PASSWORD })).status).toBe(200)
    expect((await post('/email-otp/request-password-reset', { email })).status).toBe(200)
    await vi.waitFor(() => expect(letters()).toHaveLength(1))
    const otp = codeIn(letters()[0])
    const reset = (password: string) => post('/email-otp/reset-password', { email, otp, password })

    expect((await (await reset('kmutt12345')).json()).code).toBe('PASSWORD_PERSONAL')
    expect((await reset(NEW)).status).toBe(200)
    const { rows } = await pool.query(
      'SELECT 1 FROM session s JOIN "user" u ON u.id = s."userId" WHERE u.email = $1',
      [email],
    )
    expect(rows).toHaveLength(0)
    await vi.waitFor(() => expect(letters()).toHaveLength(2))
    expect(letters()[1].text).not.toContain(NEW)

    expect((await reset(NEW)).status).toBe(400)
    expect((await post('/sign-in/email', { email, password: PASSWORD })).status).toBe(401)
    expect((await post('/sign-in/email', { email, password: NEW })).status).toBe(200)
  })

  test('asking about an address nobody has looks the same, and no letter goes out', async () => {
    const { post, letters } = visitor()
    const email = `${randomUUID()}@kmutt.ac.th`
    const known = await member()
    const ask = (to: string) => post('/email-otp/request-password-reset', { email: to })
    const [stranger, owner] = [await ask(email), await ask(known)]
    expect([stranger.status, await stranger.text()]).toEqual([owner.status, await owner.text()])
    expect([(await ask(email)).status, (await ask(known)).status]).toEqual([429, 429])
    expect(letters().map(({ to }) => to[0])).toEqual([known])
  })

  test('one address gets ten letters a day at most', async () => {
    const { post } = visitor()
    const email = `${randomUUID()}@kmutt.ac.th`
    const ask = async () => {
      const { status } = await post('/email-otp/request-password-reset', { email })
      await pool.query(
        `UPDATE verification SET "createdAt" = "createdAt" - interval '2 minutes' WHERE identifier = $1`,
        [`letter-${email}`],
      )
      return status
    }
    const answers = []
    for (let i = 0; i < 11; i++) answers.push(await ask())
    expect(answers).toEqual([...Array(10).fill(200), 429])
  })

  test('a password is changed with the old one, and held to the same rules', async () => {
    const email = await member()
    const { post, letters } = visitor()
    await post('/sign-in/email', { email, password: PASSWORD })
    const change = (currentPassword: string, newPassword: string) =>
      post('/change-password', { currentPassword, newPassword, revokeOtherSessions: true })
    expect((await (await change('not my password', NEW)).json()).code).toBe('INVALID_PASSWORD')
    expect((await (await change(PASSWORD, 'tester1234')).json()).code).toBe('PASSWORD_PERSONAL')
    expect(letters()).toHaveLength(0)
    expect((await change(PASSWORD, NEW)).status).toBe(200)
    await vi.waitFor(() => expect(letters()[0]?.to).toEqual([email]))
    expect((await post('/sign-in/email', { email, password: NEW })).status).toBe(200)
  })

  test('a stolen database gives away no password and no number', async () => {
    const email = await member()
    const { post, letters, codeIn } = visitor()
    await post('/email-otp/request-password-reset', { email })
    await vi.waitFor(() => expect(letters()).toHaveLength(1))
    const { rows } = await pool.query(
      `SELECT a.password AS kept FROM account a JOIN "user" u ON u.id = a."userId" WHERE u.email = $1
       UNION ALL SELECT value FROM verification WHERE identifier LIKE '%' || $1`,
      [email],
    )
    const kept = JSON.stringify(rows)
    expect(kept).toContain('scrypt-15-8-3$')
    expect(kept).not.toContain(PASSWORD)
    expect(kept).not.toContain(codeIn(letters()[0]))
  })
})
