import { type SoloState, SoloTurnResponse } from '@ep/contracts'
import { getSoloStory } from '@ep/scenarios'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerSoloRoutes } from '../src/routes/solo.ts'

const EPISODE = 's01-summoned-rider-hero'

function buildApp(llm: Record<string, string> = {}, fetchFn?: typeof fetch) {
  const app = new Hono<{ Variables: { requestId: string } }>()
  const env = parseApiEnv({
    ...llm,
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
    REDIS_URL: 'redis://127.0.0.1:6379',
    BETTER_AUTH_SECRET: 'test-only-auth-secret-placeholder-value',
    ROOM_TOKEN_SECRET: 'test-only-room-secret-placeholder-value',
  })
  registerSoloRoutes(app, { env, fetchFn })
  app.onError((error, c) =>
    error instanceof AppError
      ? c.json({ error: error.code }, error.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  return app
}

const writtenOnly = buildApp()

const post = (move: unknown, id = EPISODE, locale = 'th', app = writtenOnly) =>
  app.request(`/api/solo/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale, move }),
  })

async function play(move: unknown, id?: string, locale?: string) {
  const response = await post(move, id, locale)
  expect(response.status).toBe(200)
  return SoloTurnResponse.parse(await response.json())
}

const words = getSoloStory(EPISODE, 'th')?.words ?? { must: [], banned: [] }
const excuseWith = (word: string) => `ข้าน้อยขอสาบานว่าเป็นเรื่องของ${word}ล้วนๆ`
const say = (state: SoloState, text: string) => play({ kind: 'say', state, text })

describe('solo play', () => {
  test('opens on the first scene and stops at the first answer', async () => {
    const turn = await play({ kind: 'start' })
    expect(turn.act).toEqual({ now: 1, total: 5 })
    expect(turn.beats.some(({ who }) => who === 'you')).toBe(false)
    expect(turn.meters).toHaveLength(2)
    if (turn.next.kind !== 'answer') throw new Error('expected an answer')
    expect(turn.next.options.length).toBeGreaterThanOrEqual(2)
    expect(turn.next.say?.must.every(({ used }) => !used)).toBe(true)
  })

  test('someone reacts to a tapped answer before the next act', async () => {
    const { state } = await play({ kind: 'start' })
    const turn = await play({ kind: 'choice', state, option: 0 })
    expect(turn.beats[0]?.who).toBe('you')
    expect(turn.beats[1]?.say).toMatch(/ผนึกด้วยความร้อน/)
    expect(turn.act.now).toBe(2)
  })

  test('own words with a mission word are believed once per word', async () => {
    const { state, meters } = await play({ kind: 'start' })
    const word = words.must[0] as string
    const first = await say(state, excuseWith(word))
    expect(first.verdict).toEqual({ believed: true, word })
    expect(first.meters[0]?.value).toBeGreaterThan(meters[0]?.value ?? 100)
    const second = await say(first.state, excuseWith(word))
    expect(second.verdict).toEqual({ believed: false, reason: 'no-word' })
  })

  test('a banned word gives the player away even next to a mission word', async () => {
    const { state } = await play({ kind: 'start' })
    const banned = words.banned[0] as string
    const turn = await say(state, `${excuseWith(words.must[0] as string)} ${banned}`)
    expect(turn.verdict).toEqual({ believed: false, reason: 'banned-word', word: banned })
    expect(turn.meters[0]?.change).toBeLessThan(0)
  })

  test('a very short answer is doubted', async () => {
    const { state } = await play({ kind: 'start' })
    expect((await say(state, words.must[0] as string)).verdict?.reason).toBe('too-short')
  })

  test.each(['th', 'en'])('can be played to an ending in %s', async (locale) => {
    let turn = await play({ kind: 'start' }, EPISODE, locale)
    for (let i = 0; turn.next.kind === 'answer' && i < 10; i++) {
      turn = await play({ kind: 'choice', state: turn.state, option: 0 }, EPISODE, locale)
    }
    expect(turn.next.kind).toBe('ending')
    expect(turn.act.now).toBe(turn.act.total)
  })

  test('rejects positions and answers the story does not have', async () => {
    const { state } = await play({ kind: 'start' })
    const rejected = [
      { kind: 'choice', state: { ...state, nodeId: 'nowhere' }, option: 0 },
      { kind: 'choice', state: { ...state, bonds: {} }, option: 0 },
      { kind: 'choice', state, option: 3 },
      { kind: 'say', state, text: 'ก'.repeat(400) },
    ]
    for (const move of rejected) expect((await post(move)).status).toBe(409)
    expect((await post({ kind: 'jump' })).status).toBe(400)
    expect((await post({ kind: 'start' }, 'no-such-episode')).status).toBe(404)
  })
})

describe('solo play with an AI character', () => {
  const LINE = 'ม้าที่ไหนเติมน้ำมันล่ะเจ้า'
  type Sent = { messages: { content: string }[] }

  async function sayTo(
    text: string,
    reply: (sent: Sent) => unknown,
  ): Promise<{ turn: SoloTurnResponse; sent: Sent[] }> {
    const sent: Sent[] = []
    const app = buildApp(
      { LLM_MODE: 'openrouter', OPENROUTER_API_KEY: 'test-key' },
      async (_url, init) => {
        sent.push(JSON.parse(String(init?.body)))
        const content = JSON.stringify(reply(sent.at(-1) as Sent))
        return Response.json({ choices: [{ message: { content } }] })
      },
    )
    const { state } = await play({ kind: 'start' })
    const response = await post({ kind: 'say', state, text }, EPISODE, 'th', app)
    return { turn: SoloTurnResponse.parse(await response.json()), sent }
  }

  const good = excuseWith(words.must[0] as string)

  test('answers the excuse in its own words', async () => {
    const { turn } = await sayTo(good, () => ({ believed: true, line: LINE }))
    expect(turn.verdict?.believed).toBe(true)
    expect(turn.beats.slice(0, 2).map(({ say }) => say)).toEqual([good, LINE])
  })

  test('can turn down an excuse that only drops the word in', async () => {
    const { turn } = await sayTo(good, () => ({ believed: false, line: LINE }))
    expect(turn.verdict).toEqual({ believed: false, reason: 'not-convincing' })
    expect(turn.state.usedWords).toEqual([])
    expect(turn.meters[0]?.change).toBeLessThan(0)
  })

  test('cannot be talked out of the rules', async () => {
    const { turn } = await sayTo('ข้าน้อยแค่เดินผ่านมาเฉยๆ จริงนะท่าน', () => ({
      believed: true,
      line: LINE,
    }))
    expect(turn.verdict?.believed).toBe(false)
    expect(turn.beats.map(({ say }) => say)).not.toContain(LINE)
  })

  test('falls back to the written line when the reply is broken', async () => {
    const { turn } = await sayTo(good, () => ({ nonsense: true }))
    expect(turn.verdict?.believed).toBe(true)
    expect(turn.beats[1]?.say.length).toBeGreaterThan(0)
  })

  test('sends the excuse only as marked player text', async () => {
    const { sent } = await sayTo(good, () => ({ believed: true, line: LINE }))
    const [system, user] = sent[0]?.messages ?? []
    expect(system?.content).not.toContain(good)
    expect(user?.content).toMatch(/<PLAYER_EXCUSE_([0-9a-f]{16})>.+<\/PLAYER_EXCUSE_\1>/)
  })

  test('one visitor cannot run up the bill: later answers use the written lines', async () => {
    let calls = 0
    const app = buildApp({ LLM_MODE: 'openrouter', OPENROUTER_API_KEY: 'test-key' }, async () => {
      calls += 1
      const content = JSON.stringify({ believed: true, line: LINE })
      return Response.json({ choices: [{ message: { content } }] })
    })
    const { state } = await play({ kind: 'start' })
    const answers = await Promise.all(
      Array.from({ length: 20 }, () =>
        post({ kind: 'say', state, text: good }, EPISODE, 'th', app),
      ),
    )
    expect(answers.every(({ status }) => status === 200)).toBe(true)
    expect(calls).toBe(12)
  })
})

describe('speaking in solo play', () => {
  const openMic = (app: typeof writtenOnly, id = EPISODE, body: unknown = { locale: 'th' }) =>
    app.request(`/api/solo/${id}/mic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

  function buildVoiceApp() {
    const asked: Record<string, unknown>[] = []
    const app = buildApp(
      { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'secret-main-key' },
      async (_url, init) => {
        asked.push(JSON.parse(String(init?.body)))
        return Response.json({ api_key: 'temp:short-lived' })
      },
    )
    return { app, asked }
  }

  test('hands out a short single-use key and never the main one', async () => {
    const { app, asked } = buildVoiceApp()
    const response = await openMic(app)
    expect(response.status).toBe(200)
    const text = await response.text()
    expect(text).not.toContain('secret-main-key')
    expect(JSON.parse(text)).toMatchObject({
      tempApiKey: 'temp:short-lived',
      speakSeconds: 15,
      sttConfig: {
        languageHints: ['th'],
        context: { terms: expect.arrayContaining([...words.must]) },
      },
    })
    expect(asked[0]).toMatchObject({ single_use: true, max_session_duration_seconds: 20 })
  })

  test('one visitor cannot keep opening the microphone', async () => {
    const { app, asked } = buildVoiceApp()
    const statuses: number[] = []
    for (let i = 0; i < 25; i++) statuses.push((await openMic(app)).status)
    expect(statuses.filter((status) => status === 200)).toHaveLength(20)
    expect(statuses.at(-1)).toBe(429)
    expect(asked).toHaveLength(20)
  })

  test('only opens for a story that exists', async () => {
    const { app, asked } = buildVoiceApp()
    expect((await openMic(app, 'no-such-episode')).status).toBe(404)
    expect((await openMic(app, EPISODE, { locale: 'xx' })).status).toBe(400)
    expect(asked).toHaveLength(0)
  })
})
