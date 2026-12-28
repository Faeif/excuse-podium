import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { Connections, PlanView } from '@ep/contracts'
import { loadPlans } from '@ep/scenarios'
import { getMigrations } from 'better-auth/db/migration'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { withUserScope } from '../../src/adapters/postgres.ts'
import { PostgresWalletStore } from '../../src/adapters/wallet.ts'
import { createApp } from '../../src/app.ts'
import { runMigrations } from '../../src/db/migrate.ts'
import { createAuth } from '../../src/lib/auth.ts'
import { parseApiEnv } from '../../src/lib/env.ts'

const url = process.env.TEST_DATABASE_URL
const isLocal = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)
if (!isLocal && process.env.REQUIRE_POSTGRES === '1') throw new Error('Postgres is required')

const SITE = 'http://localhost:5173'
const CALLBACK = 'https://ai.example/callback'
const quiet = { info() {}, warn() {}, error() {} }

// Every test signs people up and connects them, which takes seconds on a busy machine.
describe.skipIf(!isLocal)('an AI app somebody connects', { timeout: 20_000 }, () => {
  const pool = new Pool({ connectionString: url, max: 5 })
  const env = parseApiEnv({
    DATABASE_URL: url ?? 'postgres://unused',
    REDIS_URL: 'redis://unused',
    BETTER_AUTH_SECRET: 'a'.repeat(40),
    ROOM_TOKEN_SECRET: 'b'.repeat(40),
    CREATE_MODE: 'on',
  })
  const auth = createAuth(pool, env, {
    lookups: { takesMail: async () => true, isLeaked: async () => false },
  })
  const app = createApp({
    env,
    logger: quiet as never,
    pool,
    checkPostgres: async () => ({ ok: true, rttMs: 0 }),
    checkRedis: async () => ({ ok: true, rttMs: 0 }),
    authHandler: (request) => auth.handler(request),
    connector: { auth },
    billing: {
      walletStore: new PostgresWalletStore(pool),
      getAuthUserId: async ({ headers }) =>
        (await auth.api.getSession({ headers }))?.user.id ?? null,
    },
  })

  const call = (path: string, init: RequestInit = {}) =>
    app.request(new URL(path, SITE), { redirect: 'manual', ...init })
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    call(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: SITE, ...headers },
      body: JSON.stringify(body),
    })

  /** Signs up, agrees to an app the way the browser does, and hands back what each side holds. */
  async function connect(scope = 'stories:read stories:write offline_access') {
    const signUp = await post('/api/auth/sign-up/email', {
      name: 'Tester',
      email: `${randomUUID()}@example.com`,
      password: randomUUID(),
    })
    const cookie = signUp.headers
      .getSetCookie()
      .map((it) => it.split(';')[0])
      .join('; ')
    const registered = await post('/api/auth/oauth2/register', {
      client_name: 'Helper',
      redirect_uris: [CALLBACK],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
    })
    const { client_id } = (await registered.json()) as { client_id: string }
    const verifier = randomBytes(32).toString('base64url')
    const query = new URLSearchParams({
      client_id,
      scope,
      response_type: 'code',
      redirect_uri: CALLBACK,
      state: 'state',
      resource: `${SITE}/api/mcp`,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    })
    const asked = await call(`/api/auth/oauth2/authorize?${query}`, { headers: { cookie } })
    const consentPage = new URL(asked.headers.get('location') ?? '', SITE)
    expect(consentPage.pathname).toBe('/connect')
    const agreed = await post(
      '/api/auth/oauth2/consent',
      { accept: true, oauth_query: consentPage.search.slice(1) },
      { cookie, 'sec-fetch-site': 'same-origin' },
    )
    const { url: back } = (await agreed.json()) as { url: string }
    const form = (fields: Record<string, string>) =>
      call('/api/auth/oauth2/token', {
        method: 'POST',
        body: new URLSearchParams({ client_id, resource: `${SITE}/api/mcp`, ...fields }),
      })
    const tokens = (await (
      await form({
        grant_type: 'authorization_code',
        code: new URL(back).searchParams.get('code') ?? '',
        redirect_uri: CALLBACK,
        code_verifier: verifier,
      })
    ).json()) as { access_token: string; refresh_token: string }
    const refresh = () => form({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token })
    return { cookie, token: tokens.access_token, refresh }
  }

  const ask = (token: string, method: string, params: object = {}) =>
    call('/api/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-11-25',
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
  async function result(response: Response) {
    const body = await response.text()
    const json = body.startsWith('{') ? body : (/^data: (.+)$/m.exec(body)?.[1] ?? '')
    return JSON.parse(json).result
  }
  async function use(token: string, name: string, input: object = {}) {
    const { content, isError } = await result(
      await ask(token, 'tools/call', { name, arguments: input }),
    )
    return { text: content[0].text as string, isError: isError === true }
  }
  const connections = async (cookie: string) =>
    Connections.parse(await (await call('/api/connections', { headers: { cookie } })).json())

  beforeAll(async () => {
    const { runMigrations: createLoginTables } = await getMigrations(auth.options)
    await createLoginTables()
    await runMigrations(pool)
  })
  afterAll(() => pool.end())

  test('is told where to sign in before it may do anything', async () => {
    const refused = await ask('', 'tools/list')
    expect(refused.status).toBe(401)
    const place = /resource_metadata="([^"]+)"/.exec(refused.headers.get('www-authenticate') ?? '')
    const about = await (await call(new URL(place?.[1] ?? '').pathname)).json()
    expect(about).toMatchObject({ resource: `${SITE}/api/mcp` })
    const issuer = new URL(
      (about as { authorization_servers: string[] }).authorization_servers[0] ?? '',
    )
    const login = await call(`/.well-known/oauth-authorization-server${issuer.pathname}`)
    expect(await login.json()).toMatchObject({
      authorization_endpoint: `${SITE}/api/auth/oauth2/authorize`,
      registration_endpoint: `${SITE}/api/auth/oauth2/register`,
    })
  })

  test('writes a story that its person finds in the studio', async () => {
    const { token, cookie } = await connect()
    const made = JSON.parse((await use(token, 'new_story', { locale: 'en', title: 'Cake' })).text)
    const changed = await use(token, 'set_story', {
      story_id: made.story_id,
      tagline: 'Who ate it',
    })
    expect(changed.isError).toBe(false)

    const saved = await call(`/api/my-stories/${made.story_id}`, { headers: { cookie } })
    expect(await saved.json()).toMatchObject({ draft: { title: 'Cake', tagline: 'Who ate it' } })
    expect(await connections(cookie)).toMatchObject({
      url: `${SITE}/api/mcp`,
      apps: [{ name: 'Helper', site: 'ai.example', canEdit: true }],
      edits: { used: 2 },
    })
  })

  test('makes many changes in one go, and hears which of them could not be done', async () => {
    const { token, cookie } = await connect()
    const { story_id } = JSON.parse(
      (await use(token, 'new_story', { locale: 'en', title: 'x' })).text,
    )
    const steps = [
      { tool: 'set_story', input: { title: 'Cake' } },
      { tool: 'remove_ending', input: { id: 'nowhere' } },
      { tool: 'publish', input: {} },
      { tool: 'set_story', input: { tagline: 'Who ate it' } },
    ]
    const { text, isError } = await use(token, 'change_many', { story_id, steps })
    expect(isError).toBe(false)
    expect(JSON.parse(text).refused.at(-1)).toMatchObject({ step: 2, tool: 'publish' })
    const saved = await call(`/api/my-stories/${story_id}`, { headers: { cookie } })
    expect(await saved.json()).toMatchObject({ draft: { title: 'Cake', tagline: 'Who ate it' } })
    expect((await connections(cookie)).edits.used).toBe(2)
  })

  test('starts the next part of a story, and writes how it opens', async () => {
    const { token } = await connect()
    const made = await use(token, 'new_story', { locale: 'en', title: 'Cake' })
    const first = JSON.parse(made.text).story_id
    const next = JSON.parse(
      (await use(token, 'next_part', { story_id: first, title: 'Crumbs' })).text,
    )
    expect(next.story).toMatchObject({ title: 'Crumbs', follows: { title: 'Cake', part: 2 } })
    const openings = [{ lines: [{ say: 'The next morning.' }] }]
    const written = await use(token, 'set_openings', { story_id: next.story_id, openings })
    expect(written.isError).toBe(false)
    expect((await use(token, 'set_openings', { story_id: first, openings })).isError).toBe(true)
    const strange = await use(token, 'next_part', { story_id: randomUUID(), title: 'x' })
    expect(strange.isError).toBe(true)
  })

  test('hears why a change was refused, and that does not count', async () => {
    const { token, cookie } = await connect()
    const { story_id } = JSON.parse(
      (await use(token, 'new_story', { locale: 'th', title: 'x' })).text,
    )
    const refused = await use(token, 'put_character', {
      story_id,
      id: 'mom',
      name: 'Mom',
      portrait: 'cast.nobody.neutral',
      about: '',
    })
    expect(refused).toMatchObject({ isError: true, text: expect.stringContaining('no picture') })
    expect((await connections(cookie)).edits.used).toBe(1)
  })

  test('its person sees what it did last, and to which story', async () => {
    const { token, cookie } = await connect()
    const last = async () => (await connections(cookie)).apps[0]?.last
    await ask(token, 'tools/list')
    expect(await last()).toBeNull()
    const { story_id } = JSON.parse(
      (await use(token, 'new_story', { locale: 'en', title: 'Cake' })).text,
    )
    expect(await last()).toMatchObject({ did: 'starting', isAtWork: true, story: null })
    await use(token, 'set_story', { story_id, tagline: 'Who ate it' })
    const story = { id: story_id, title: 'Cake' }
    expect(await last()).toMatchObject({ did: 'writing', isAtWork: true, story })
    await use(token, 'open_story', { story_id })
    expect(await last()).toMatchObject({ did: 'reading', story })
  })

  test('its person says what apps may spend, and nobody says it for them', async () => {
    const { cookie } = await connect()
    const choose = (perDay: number, headers: Record<string, string>) =>
      call('/api/connections/coins', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', origin: SITE, ...headers },
        body: JSON.stringify({ perDay }),
      })
    const coins = async () =>
      Connections.parse(await (await call('/api/connections', { headers: { cookie } })).json())
        .coins
    expect(await coins()).toEqual({ perDay: 0, used: 0 })
    expect((await choose(150, { cookie })).status).toBe(204)
    expect(await coins()).toEqual({ perDay: 150, used: 0 })
    expect((await choose(9999, { cookie })).status).toBe(400)
    expect((await choose(500, {})).status).toBe(401)
    expect(await coins()).toEqual({ perDay: 150, used: 0 })
  })

  test("another person's story is never named, whatever an app asks for", async () => {
    const [mine, theirs] = [await connect(), await connect()]
    const { story_id } = JSON.parse(
      (await use(theirs.token, 'new_story', { locale: 'th', title: 'secret' })).text,
    )
    await use(mine.token, 'open_story', { story_id })
    expect((await connections(mine.cookie)).apps[0]?.last).toMatchObject({ story: null })
  })

  test("cannot reach anybody else's stories", async () => {
    const [mine, theirs] = [await connect(), await connect()]
    const { story_id } = JSON.parse(
      (await use(theirs.token, 'new_story', { locale: 'th', title: 'secret' })).text,
    )
    expect((await use(mine.token, 'list_stories')).text).toBe('[]')
    expect((await use(mine.token, 'open_story', { story_id })).isError).toBe(true)
    expect((await use(mine.token, 'set_story', { story_id, title: 'mine now' })).isError).toBe(true)
  })

  test('only reads when that is all it was allowed', async () => {
    const { token } = await connect('stories:read')
    const { tools } = await result(await ask(token, 'tools/list'))
    const names = tools.map(({ name }: { name: string }) => name)
    expect(names).toContain('open_story')
    expect(names).not.toContain('new_story')
  })

  test('is out the moment it is disconnected, for good', async () => {
    const { token, cookie, refresh } = await connect()
    const [connected] = (await connections(cookie)).apps
    const path = `/api/connections/${connected?.id}`
    const stranger = await connect()
    const from = (who: string) => ({
      method: 'DELETE',
      headers: { cookie: who, origin: SITE },
    })
    expect((await call(path, from(stranger.cookie))).status).toBe(404)
    expect((await call(path, from(cookie))).status).toBe(204)
    expect((await ask(token, 'tools/list')).status).toBe(401)
    expect((await refresh()).ok).toBe(false)
    expect((await connections(cookie)).apps).toEqual([])
  })

  test('stops changing things when the month is used up, and can still read', async () => {
    const { token, cookie } = await connect()
    const { story_id } = JSON.parse(
      (await use(token, 'new_story', { locale: 'th', title: 'before' })).text,
    )
    const { rows } = await pool.query(`SELECT "userId" FROM "oauthConsent" WHERE id=$1`, [
      (await connections(cookie)).apps[0]?.id,
    ])
    await withUserScope(pool, rows[0].userId, (db) =>
      db.query('UPDATE connector_usage SET edits=$1', [loadPlans().free.connectorEdits]),
    )
    const refused = await use(token, 'set_story', { story_id, title: 'after' })
    expect(refused).toMatchObject({ isError: true, text: expect.stringContaining('used up') })
    expect((await use(token, 'open_story', { story_id })).text).toContain('"title":"before"')
  })

  test('the monthly card makes room for more stories, buying coins does not', async () => {
    const { token, cookie } = await connect()
    const plan = async () =>
      PlanView.parse(await (await call('/api/plan', { headers: { cookie } })).json())
    const start = () => use(token, 'new_story', { locale: 'th', title: 'one more' })
    const { free, member } = loadPlans()
    for (let i = 0; i < (free.stories ?? 0); i++) expect((await start()).isError).toBeFalsy()
    expect(await start()).toMatchObject({ isError: true, text: expect.stringContaining('keeps') })
    expect(await plan()).toMatchObject({
      plan: 'free',
      stories: { used: free.stories, limit: free.stories },
      edits: { used: free.stories, limit: free.connectorEdits },
    })

    const { rows } = await pool.query(`SELECT "userId" FROM "oauthConsent" WHERE id=$1`, [
      (await connections(cookie)).apps[0]?.id,
    ])
    const userId = rows[0].userId
    const wallets = new PostgresWalletStore(pool)
    const bought = { userId, paidDelta: 950, vipPointsDelta: 149 }
    await wallets.creditCoins({
      ...bought,
      reason: 'stripe:legend_149',
      idempotencyKey: randomUUID(),
    })
    expect((await plan()).plan).toBe('free')
    await wallets.creditCoins({
      ...bought,
      reason: 'stripe:pass_99',
      idempotencyKey: randomUUID(),
      extendPassDays: 31,
    })
    expect((await start()).isError).toBeFalsy()
    const now = await plan()
    expect(now).toMatchObject({ plan: 'member', stories: { limit: member.stories } })

    await wallets.creditCoins({
      userId,
      reason: 'stripe:creator_299',
      idempotencyKey: randomUUID(),
      extendCreatorDays: 31,
    })
    await withUserScope(pool, userId, (db) =>
      db.query('UPDATE connector_usage SET edits=$1', [member.connectorEdits]),
    )
    expect((await start()).isError).toBeFalsy()
    expect(await plan()).toMatchObject({ plan: 'creator', edits: { limit: null } })
    expect(now.history.map(({ kind }) => kind)).toEqual(
      expect.arrayContaining(['topup', 'membership', 'gift']),
    )
  })
})
