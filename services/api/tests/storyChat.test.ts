import { StoryChatEvent } from '@ep/contracts'
import { blankStory } from '@ep/contracts/story-edit'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import type { ChatPurse } from '../src/adapters/chatPurse.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerStoryChatRoutes } from '../src/routes/storyChat.ts'

const MODEL = 'anthropic/claude-haiku-5.5'
const story = blankStory('th', { scene: 'ครัว', lead: 'แม่', meter: 'ความเชื่อ' })
const titled = { ...story, title: 'เค้กหาย', tagline: 'ใครกิน' }

type Call = { name: string; input: unknown }
interface Reply {
  text?: string
  calls?: Call[]
  cost?: number
}

/** Writes a reply the way the provider streams it, each tool input in two pieces. */
function streamed({ text = '', calls = [], cost = 0.001 }: Reply): Response {
  const delta = (delta: object) => ({ choices: [{ delta }] })
  const chunks = [
    delta({ content: text }),
    ...calls.flatMap(({ name, input }, index) => {
      const json = JSON.stringify(input)
      const part = (more: object) => delta({ tool_calls: [{ index, ...more }] })
      return [
        part({ id: `c${index}`, function: { name, arguments: json.slice(0, 9) } }),
        part({ function: { arguments: json.slice(9) } }),
      ]
    }),
    { choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, cost } },
  ]
  const lines = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('')
  return new Response(`: PROCESSING\n\n${lines}data: [DONE]\n\n`)
}

const LISTED = {
  data: [
    { id: MODEL, name: 'Haiku', price: 0.0000001, tools: ['tools'] },
    { id: 'big/writer', name: 'Writer', price: 0.001, tools: ['tools'] },
    { id: 'no/tools', name: 'No tools', price: 0.0000001, tools: [] },
    { id: 'some/free', name: 'Free', price: 0, tools: ['tools'] },
  ].map(({ price, tools, ...model }) => ({
    ...model,
    context_length: 200_000,
    pricing: { prompt: String(price), completion: String(price) },
    supported_parameters: tools,
  })),
}

function setUp(replies: Reply[], { user = 'user-1' as string | null, hasMoney = true } = {}) {
  const asked: { messages: { role: string; content: unknown }[] }[] = []
  const settled: number[][] = []
  const purse: ChatPurse = {
    hold: async () => hasMoney,
    settle: async (...amounts) => void settled.push(amounts),
  }
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((error, c) =>
    error instanceof AppError ? c.json({ error: error.code }, error.status) : c.text('broken', 500),
  )
  registerStoryChatRoutes(app, {
    env: parseApiEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
      REDIS_URL: 'redis://127.0.0.1:6379',
      BETTER_AUTH_SECRET: 'test-only-auth-secret-placeholder-value',
      ROOM_TOKEN_SECRET: 'test-only-room-secret-placeholder-value',
      CREATE_MODE: 'on',
      LLM_MODE: 'openrouter',
      OPENROUTER_API_KEY: 'test-key',
    }),
    purse,
    getAuthUserId: async () => user,
    fetchFn: async (url, init) => {
      if (String(url).endsWith('/models')) return Response.json(LISTED)
      asked.push(JSON.parse(String(init?.body)))
      const reply = replies[asked.length - 1]
      return reply ? streamed(reply) : new Response('', { status: 500 })
    },
  })
  const say = async (body: object = {}) => {
    const response = await app.request('/api/create/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ story: titled, text: 'ขอฮากว่านี้', model: MODEL, ...body }),
    })
    if (!response.ok) return { status: response.status, events: [] }
    const lines = (await response.text()).split('\n').filter(Boolean)
    return {
      status: response.status,
      events: lines.map((line) => StoryChatEvent.parse(JSON.parse(line))),
    }
  }
  return { app, asked, settled, say }
}

describe('the story chat', () => {
  test('sends each change on, tells the AI what was refused, and charges what it cost', async () => {
    const { say, asked, settled } = setUp([
      {
        calls: [
          { name: 'set_story', input: { title: 'เค้กที่หายไป' } },
          {
            name: 'put_character',
            input: { id: 'cat', name: 'แมว', portrait: 'cast.no.one', about: 'เห็นหมด' },
          },
        ],
        cost: 0.003,
      },
      { text: 'เปลี่ยนชื่อเรื่องแล้ว', cost: 0.002 },
    ])
    const { events } = await say()
    expect(events).toEqual([
      { kind: 'tool', name: 'set_story', input: { title: 'เค้กที่หายไป' } },
      { kind: 'text', text: 'เปลี่ยนชื่อเรื่องแล้ว' },
      { kind: 'end', why: 'done', coins: 3, model: 'Haiku' },
    ])
    expect(JSON.stringify(asked[1]?.messages.at(-1))).toContain('no picture called cast.no.one')
    expect(settled[0]?.[1]).toBeCloseTo(0.005)
  })

  test('a new story is not finished while it cannot be played', async () => {
    const { say, asked } = setUp([
      { calls: [{ name: 'set_story', input: { title: 'เค้ก', tagline: 'หาย' } }] },
      { text: 'เสร็จแล้ว' },
      { text: 'เสร็จจริง' },
    ])
    await say({ story, recipe: 'caught' })
    expect(asked.length).toBeGreaterThan(2)
    expect(JSON.stringify(asked[2]?.messages.at(-1))).toContain('scene-1: empty-text')
    expect(JSON.stringify(asked[0]?.messages[0])).toContain('red-handed')
  })

  test('nothing but the chosen item can change', async () => {
    const { say } = setUp([
      { calls: [{ name: 'set_story', input: { title: 'ยึดเรื่อง' } }] },
      { text: 'แก้ไม่ได้' },
    ])
    const { events } = await say({ only: { part: 'scene', id: 'scene-1' } })
    expect(events.filter(({ kind }) => kind === 'tool')).toEqual([])
  })

  test('stops before a message could cost more than its budget, and when the day is full', async () => {
    const poor = setUp([{ text: 'x' }])
    const { events } = await poor.say({ model: 'big/writer', budget: 5 })
    expect(events.at(-1)).toMatchObject({ kind: 'end', why: 'budget', coins: 0 })
    expect(poor.asked).toEqual([])
    const full = setUp([{ text: 'x' }], { hasMoney: false })
    expect((await full.say()).events).toMatchObject([{ kind: 'end', why: 'day-full' }])
    expect(full.asked).toEqual([])
  })

  test('says so when the AI breaks, and lets the creator try again', async () => {
    const { say } = setUp([])
    expect((await say()).events.at(-1)).toMatchObject({ kind: 'end', why: 'failed' })
    expect((await say()).status).toBe(200)
  })

  test('needs an account and a model that can use tools', async () => {
    expect((await setUp([], { user: null }).say()).status).toBe(401)
    expect((await setUp([]).say({ model: 'no/tools' })).status).toBe(400)
    const { app } = setUp([])
    const { models } = await (await app.request('/api/create/chat/models')).json()
    expect(models.map(({ id }: { id: string }) => id)).toEqual([MODEL, 'big/writer'])
    expect(models[0]).toMatchObject({ isRecommended: true, editCoins: 1, storyCoins: 8 })
  })
})
