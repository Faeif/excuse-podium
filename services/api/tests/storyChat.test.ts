import {
  type DrawOrder,
  type OwnPicture,
  ownAsset,
  StoryChatEvent,
  StoryChatRequest,
} from '@ep/contracts'
import { blankStory } from '@ep/contracts/story-edit'
import {
  loadClipRules,
  loadDrawRules,
  loadSkills,
  loadStoryChatPrompt,
  loadStoryChatRules,
} from '@ep/scenarios'
import { Hono } from 'hono'
import { describe, expect, test, vi } from 'vitest'
import type { ChatPurse } from '../src/adapters/chatPurse.ts'
import { SILENCE_MS } from '../src/adapters/openRouterChat.ts'
import { AI_TRIAL_COINS, InMemoryWalletStore } from '../src/domain/billing.ts'
import type { Drawer } from '../src/domain/drawer.ts'
import { GAME_SHELF } from '../src/domain/pictureLibrary.ts'
import { chatAboutStory } from '../src/domain/storyChat.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerStoryChatRoutes } from '../src/routes/storyChat.ts'

const MODEL = 'anthropic/claude-haiku-5.5'
const story = blankStory('th', { scene: 'ครัว', lead: 'แม่', meter: 'ความเชื่อ' })
const titled = { ...story, title: 'เค้กหาย', tagline: 'ใครกิน' }

type Call = { name: string; input: unknown }

const workshopWith = (drawer: Drawer) => ({
  drawer,
  drawRules: loadDrawRules(),
  filmer: {
    prepare: async () => ({}) as never,
    film: async () => ({ usd: 0.05, result: { id: CLIP } }),
  },
  clipRules: loadClipRules(),
})
const CLIP = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
interface Reply {
  text?: string
  thought?: string[]
  calls?: Call[]
  cost?: number
  /** Takes the request and is never heard of again. */
  isSilent?: boolean
}

/** Writes a reply the way the provider streams it, each tool input in two pieces. */
function streamed({ text = '', thought = [], calls = [], cost = 0.001 }: Reply): Response {
  const delta = (delta: object) => ({ choices: [{ delta }] })
  const chunks = [
    ...thought.map((piece) =>
      delta({
        reasoning: piece,
        reasoning_details: [{ type: 'reasoning.text', index: 0, text: piece }],
      }),
    ),
    ...(thought.length > 0
      ? [delta({ reasoning_details: [{ type: 'reasoning.text', index: 0, signature: 'sig' }] })]
      : []),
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
    { id: MODEL, name: 'Haiku', price: 0.0000001, tools: ['tools', 'reasoning'] },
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

function setUp(
  replies: Reply[],
  {
    user = 'user-1' as string | null,
    hasMoney = true,
    bought = 1000,
    drawer = null as Drawer | null,
  } = {},
) {
  const asked: {
    messages: { role: string; content: unknown }[]
    tools: { function: { name: string } }[]
  }[] = []
  const settled: number[][] = []
  const walletStore = new InMemoryWalletStore()
  const isPaid = walletStore.creditCoins({
    userId: 'user-1',
    paidDelta: bought,
    reason: 'test',
    idempotencyKey: 'bought',
  })
  const coins = async () => {
    const wallet = await walletStore.getOrInitWallet('user-1')
    return { trial: wallet.aiTrialBalance, paid: wallet.paidBalance, given: wallet.promoBalance }
  }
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
    walletStore,
    getAuthUserId: async () => user,
    workshop: drawer ? workshopWith(drawer) : undefined,
    fetchFn: async (url, init) => {
      if (String(url).endsWith('/models')) return Response.json(LISTED)
      asked.push(JSON.parse(String(init?.body)))
      const reply = replies[asked.length - 1]
      if (reply?.isSilent)
        return new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        })
      return reply ? streamed(reply) : new Response('', { status: 500 })
    },
  })
  const say = async (body: object = {}) => {
    await isPaid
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
  return { app, asked, settled, say, coins }
}

/** Says what it was asked to draw, and what each picture cost us. */
function drawerStub(usd = 0.036) {
  const orders: DrawOrder[] = []
  const drawer: Drawer = {
    prepare: async (user, key, order) => {
      orders.push(order)
      return { user, key, order } as never
    },
    // Takes a while, so that several are under way at once.
    draw: async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
      return { usd, result: { error: 'CONTENT_REFUSED' } }
    },
  }
  return { orders, drawer }
}
const drawing = (wish: string): Call => ({
  name: 'draw_picture',
  input: { kind: 'character', name: 'ลุงยาม', wish },
})

describe('the story chat', () => {
  test('pictures are paid from what the message may cost, and never more than that', async () => {
    const { orders, drawer } = drawerStub()
    const calls = [drawing('old guard'), drawing('young guard'), drawing('third guard')]
    const { say, asked, settled } = setUp([{ calls }, { text: 'วาดไม่ได้เลย' }], { drawer })
    const { events } = await say({ budget: 40 })
    expect(orders.map((order) => 'wish' in order && order.wish)).toEqual([
      'old guard',
      'young guard',
    ])
    const told = JSON.stringify(asked[1]?.messages)
    expect(told).toContain('CONTENT_REFUSED')
    expect(told).toMatch(/costs 17 coins and only \d are left/)
    // Neither turned out, so only the two replies are paid, while we count what it cost us.
    expect(events.at(-1)).toMatchObject({ kind: 'end', why: 'done', coins: 1 })
    expect(settled[0]?.[1]).toBeCloseTo(0.074)
  })

  test('a picture that turned out is shown, usable at once, and costs its listed price', async () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e'
    const asset = ownAsset(id, 'character')
    const own = { id, kind: 'character', name: 'ลุงยาม', poses: ['neutral'], isDrawn: true }
    const drawer: Drawer = {
      prepare: async (user, key, order) => ({ user, key, order }) as never,
      draw: async () => ({ usd: 0.036, result: { id } }),
    }
    const replies = [
      { calls: [drawing('old guard')] },
      {
        calls: [
          {
            name: 'put_character',
            input: { id: 'guard', name: 'ลุงยาม', portrait: asset, about: 'เฝ้าตึก' },
          },
        ],
      },
      { text: 'ได้ลุงยามแล้ว' },
    ]
    const events: StoryChatEvent[] = []
    let round = 0
    const rules = loadStoryChatRules()
    const result = await chatAboutStory(
      StoryChatRequest.parse({ story: titled, text: 'อยากได้ลุงยาม' }),
      {
        apiKey: 'test-key',
        model: { id: MODEL, name: 'Haiku', input: 1e-7, output: 1e-7, canThink: false },
        prompt: loadStoryChatPrompt(),
        rules,
        skills: loadSkills(),
        shelf: GAME_SHELF,
        making: {
          ...workshopWith(drawer),
          usdPerCoin: rules.usdPerCoin,
          user: 'user-1',
          listOwn: async () => ({ pictures: [own as OwnPicture], clips: [] }),
        },
        budgetUsd: 60 * rules.usdPerCoin,
        signal: AbortSignal.timeout(5000),
        fetchFn: async () => streamed(replies[round++] ?? {}),
        send: (event) => void events.push(event),
        onFailure: () => {},
      },
    )
    expect(events).toContainEqual({
      kind: 'picture',
      picture: { asset, name: 'ลุงยาม', pose: 'neutral' },
    })
    expect(events.some((event) => event.kind === 'tool' && event.name === 'put_character')).toBe(
      true,
    )
    expect(result.pictures.costUsd).toBeCloseTo(0.036)
    expect(result.pictures.priceUsd).toBeCloseTo(17 * rules.usdPerCoin)
  })

  test('a new story is left as it is when only a character was asked for', async () => {
    const character = { id: 'guard', name: 'ลุงยาม', portrait: story.cast[0]?.portrait, about: 'ดุ' }
    const { say, asked } = setUp([
      { calls: [{ name: 'put_character', input: character }] },
      { text: 'ได้ลุงยามแล้ว' },
      { text: 'ไม่ควรถูกถามอีก' },
    ])
    const { events } = await say({ story, text: 'เพิ่มลุงยาม ยังไม่ต้องแต่งเรื่อง' })
    expect(events.at(-1)).toMatchObject({ kind: 'end', why: 'done' })
    expect(asked).toHaveLength(2)
    expect(JSON.stringify(asked[1]?.messages)).not.toContain('keeps the story from being played')
  })

  test('only what this message broke has to be put right, not what was wrong before', async () => {
    const written = {
      ...titled,
      scenes: titled.scenes.map((scene) => ({ ...scene, lines: [{ say: 'เค้กหายไปแล้ว' }] })),
    }
    const { say, asked } = setUp([
      { calls: [{ name: 'put_meter', input: { id: 'trust', label: '', start: 1, goal: 9 } }] },
      { text: 'เสร็จแล้ว' },
      { text: 'เสร็จแล้ว' },
    ])
    await say({ story: written, text: 'เพิ่มหลอดความไว้ใจ' })
    const heard = JSON.stringify(asked.at(-1)?.messages)
    expect(heard).toContain('played: trust: empty-text')
    expect(heard).not.toContain('ending-1: empty-text')
  })

  test('a next part that is being written has to be finished', async () => {
    const [scene] = titled.scenes
    const { say, asked } = setUp([
      {
        calls: [
          { name: 'put_scene', input: { scene: { ...scene, lines: [{ say: 'เช้าวันต่อมา' }] } } },
        ],
      },
      { text: 'เสร็จแล้ว' },
      { text: 'เสร็จจริง' },
    ])
    const follows = { story: 'part-one', title: 'ตอนแรก', part: 2, openings: [{ lines: [] }] }
    await say({ story: { ...titled, follows }, text: 'เขียนตอนสองให้จบ' })
    expect(JSON.stringify(asked[2]?.messages.at(-1))).toContain('ending-1: empty-text')
  })

  test('a next part of which only the openings are written is left like that', async () => {
    const openings = [{ lines: [{ say: 'เช้าวันต่อมา' }] }]
    const { say, asked } = setUp([
      { calls: [{ name: 'set_openings', input: { openings } }] },
      { text: 'เปิดเรื่องแล้ว' },
      { text: 'ไม่ควรถูกถามอีก' },
    ])
    const follows = { story: 'part-one', title: 'ตอนแรก', part: 2, openings: [{ lines: [] }] }
    const { events } = await say({ story: { ...titled, follows }, text: 'เขียนบทเปิด' })
    expect(events.at(-1)).toMatchObject({ kind: 'end', why: 'done' })
    expect(asked).toHaveLength(2)
  })

  test('nothing can be drawn while planning, or where no drawing is set up', async () => {
    const { orders, drawer } = drawerStub()
    const names = async (more: { drawer: Drawer | null }, body: object) => {
      const { say, asked } = setUp([{ text: 'ได้' }], more)
      await say(body)
      return asked[0]?.tools.map((tool) => tool.function.name)
    }
    expect(await names({ drawer }, { mode: 'plan' })).not.toContain('draw_picture')
    expect(await names({ drawer: null }, {})).not.toContain('draw_picture')
    expect(await names({ drawer }, {})).toEqual(
      expect.arrayContaining(['draw_picture', 'draw_face', 'film_clip']),
    )
    expect(orders).toEqual([])
  })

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
      { kind: 'doing', tool: 'set_story' },
      { kind: 'tool', name: 'set_story', input: { title: 'เค้กที่หายไป' } },
      { kind: 'doing', tool: 'put_character' },
      { kind: 'text', text: 'เปลี่ยนชื่อเรื่องแล้ว' },
      { kind: 'end', why: 'done', coins: 3, model: 'Haiku' },
    ])
    expect(JSON.stringify(asked[1]?.messages.at(-1))).toContain('no picture called cast.no.one')
    expect(settled[0]?.[1]).toBeCloseTo(0.005)
  })

  test('shows what it thinks and says as it comes, and gets its own thoughts back', async () => {
    const { say, asked } = setUp([
      {
        thought: ['แม่', 'ต้องดุ'],
        text: 'ขอเปลี่ยนชื่อก่อนนะ',
        calls: [{ name: 'set_story', input: { title: 'แม่มาแล้ว' } }],
      },
      { text: 'เรียบร้อย' },
    ])
    const { events } = await say({ effort: 'high' })
    expect(events.map((event) => ('text' in event ? event.text : event.kind))).toEqual([
      'แม่',
      'ต้องดุ',
      'ขอเปลี่ยนชื่อก่อนนะ',
      'doing',
      'tool',
      'เรียบร้อย',
      'end',
    ])
    expect(asked[0]).toMatchObject({ reasoning: { effort: 'high' } })
    expect(asked[1]?.messages.at(-2)).toMatchObject({
      reasoning_details: [{ type: 'reasoning.text', index: 0, text: 'แม่ต้องดุ', signature: 'sig' }],
    })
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

  test('the coins to try with go first, then bought ones, and never the given ones', async () => {
    // 0.0556 dollars are 25.02 coins, which is one more than 25.
    const { say, coins } = setUp([
      { text: 'ยาวมาก', cost: 0.0556 },
      { text: 'สั้น', cost: 0.003 },
    ])
    const { events } = await say()
    expect(events.at(-1)).toMatchObject({ why: 'done', coins: 26 })
    expect(await coins()).toEqual({ trial: 0, paid: 1000 - (26 - AI_TRIAL_COINS), given: 100 })
    await say()
    expect(await coins()).toMatchObject({ trial: 0, paid: 1000 - 6 - 2 })
  })

  test('without coins nothing is asked, and running out on the way is said', async () => {
    const broke = setUp([{ text: 'หมดตัว', cost: 0.0445 }, { text: 'ไม่ควรถึง' }], { bought: 0 })
    expect((await broke.say()).events.at(-1)).toMatchObject({ why: 'done', coins: 20 })
    const { events } = await broke.say()
    expect(events).toEqual([{ kind: 'end', why: 'no-coins', coins: 0, model: 'Haiku' }])
    expect(broke.asked).toHaveLength(1)

    const dear = setUp([], { bought: 0 })
    expect((await dear.say({ model: 'big/writer' })).events.at(-1)).toMatchObject({
      why: 'no-coins',
    })
    expect(await dear.coins()).toMatchObject({ trial: AI_TRIAL_COINS })
  })

  test('an answer that breaks costs nothing', async () => {
    const { say, coins } = setUp([])
    expect((await say()).events.at(-1)).toMatchObject({ why: 'failed', coins: 0 })
    expect(await coins()).toMatchObject({ trial: AI_TRIAL_COINS, paid: 1000 })
  })

  test('while planning, the story cannot change, and a plan ends the turn', async () => {
    const plan = { summary: 'แม่รู้แต่แรก', steps: [{ title: 'ครัวตอนตีสอง' }] }
    const { say, asked } = setUp([
      {
        text: 'ลองดูแผนนี้',
        calls: [
          { name: 'set_story', input: { title: 'แอบแก้' } },
          { name: 'plan_work', input: plan },
        ],
      },
    ])
    const { events } = await say({ mode: 'plan' })
    expect(asked[0]?.tools.map((tool) => tool.function.name)).not.toContain('put_scene')
    expect(events.some(({ kind }) => kind === 'tool')).toBe(false)
    expect(events.slice(-2)).toMatchObject([
      { kind: 'plan', plan: { steps: [{ title: 'ครัวตอนตีสอง', state: 'todo' }] } },
      { kind: 'end', why: 'done' },
    ])
    expect(asked).toHaveLength(1)
  })

  test('a thinking partner asks and pushes back, and cannot touch the story either', async () => {
    const ask = {
      questions: [{ question: 'ใครอยากให้ความลับแตก', options: [{ label: 'แม่' }, { label: 'แมว' }] }],
    }
    const { say, asked } = setUp([
      {
        text: 'ตรงนี้ยังอ่อน',
        calls: [
          { name: 'put_scene', input: {} },
          { name: 'ask_creator', input: ask },
        ],
      },
    ])
    const { events } = await say({ mode: 'think' })
    expect(JSON.stringify(asked[0]?.messages[0])).toContain('thinking partner')
    expect(asked[0]?.tools.map((tool) => tool.function.name)).not.toContain('put_scene')
    expect(events.some(({ kind }) => kind === 'tool')).toBe(false)
    expect(events.at(-2)).toMatchObject({ kind: 'ask' })
  })

  test('what was already said is marked, so it is not paid for in full again', async () => {
    const { say, asked } = setUp([{ text: 'ได้เลย' }])
    await say({
      earlier: [
        { from: 'creator', text: 'สวัสดี' },
        { from: 'ai', text: 'ว่าไง' },
      ],
    })
    expect(asked[0]).toMatchObject({ cache_control: { type: 'ephemeral' } })
    expect(asked[0]?.messages[2]).toEqual({
      role: 'assistant',
      content: [{ type: 'text', text: 'ว่าไง', cache_control: { type: 'ephemeral' } }],
    })
  })

  test('a question waits for the creator, and only shows pictures that exist', async () => {
    const { say, asked } = setUp([
      {
        calls: [
          {
            name: 'ask_creator',
            input: {
              questions: [
                {
                  question: 'ใครจับได้',
                  options: [
                    { label: 'แม่', picture: 'cast.no.one' },
                    { label: 'แมว', picture: 'backdrop.dorm-kitchen' },
                  ],
                },
              ],
            },
          },
        ],
      },
    ])
    const { events } = await say()
    expect(events.find(({ kind }) => kind === 'ask')).toEqual({
      kind: 'ask',
      questions: [
        {
          question: 'ใครจับได้',
          several: false,
          options: [{ label: 'แม่' }, { label: 'แมว', picture: 'backdrop.dorm-kitchen' }],
        },
      ],
    })
    expect(asked).toHaveLength(1)
  })

  test('it reads a skill when it needs one, and gets those the creator picked', async () => {
    const { say, asked } = setUp([
      { calls: [{ name: 'read_skill', input: { skill: 'spooky' } }] },
      { text: 'ได้เลย' },
    ])
    const { events } = await say({ skills: ['comedy'] })
    expect(events).toContainEqual({ kind: 'skill', skill: 'spooky' })
    expect(JSON.stringify(asked[0]?.messages[0])).toContain('Set up, repeat, break')
    expect(JSON.stringify(asked[1]?.messages.at(-1))).toContain('Rule of the ghost')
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

  test('#5 paying users use the paid safety purse and are never blocked when free-tier daily cap is full', async () => {
    const tierCalls: string[] = []
    const freePurse: ChatPurse = {
      hold: async () => {
        tierCalls.push('free')
        return false
      },
      settle: async () => {},
    }
    const paidPurse: ChatPurse = {
      hold: async () => {
        tierCalls.push('paid')
        return true
      },
      settle: async () => {},
    }
    const splitPurse: ChatPurse = {
      ...freePurse,
      forTier: (tier) => (tier === 'paid' ? paidPurse : freePurse),
    }

    const walletStore = new InMemoryWalletStore()
    await walletStore.creditCoins({
      userId: 'paying-user',
      paidDelta: 300,
      reason: 'test',
      idempotencyKey: 'pay_tier_1',
    })
    let activeUser = 'free-user'
    const app = new Hono<{ Variables: { requestId: string } }>()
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
      purse: splitPurse,
      walletStore,
      getAuthUserId: async () => activeUser,
      fetchFn: async (url) => {
        if (String(url).endsWith('/models')) return Response.json(LISTED)
        return streamed({ text: 'พร้อมเขียนแล้ว!' })
      },
    })

    const sendChat = async () => {
      const res = await app.request('/api/create/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story: titled, text: 'ขอฮากว่านี้', model: MODEL }),
      })
      return (await res.text())
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => StoryChatEvent.parse(JSON.parse(line)))
    }

    // Free trial user hits exhausted free purse -> day-full
    activeUser = 'free-user'
    expect((await sendChat()).at(-1)).toMatchObject({ kind: 'end', why: 'day-full' })
    expect(tierCalls).toEqual(['free'])

    // Paying user with paidBalance bypasses free purse -> succeeds via paid safety purse!
    activeUser = 'paying-user'
    expect((await sendChat()).at(-1)).toMatchObject({ kind: 'end', why: 'done' })
    expect(tierCalls).toEqual(['free', 'paid'])
  })

  test('says so when the AI breaks, and lets the creator try again', async () => {
    const { say } = setUp([])
    expect((await say()).events.at(-1)).toMatchObject({ kind: 'end', why: 'failed' })
    expect((await say()).status).toBe(200)
  })

  test('asks again when the provider goes silent, from the story as far as it got', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const { say, asked } = setUp([
        { calls: [{ name: 'set_story', input: { title: 'แม่มาแล้ว' } }] },
        { isSilent: true },
        { text: 'เสร็จแล้ว' },
      ])
      const answer = say()
      await vi.waitFor(() => expect(asked).toHaveLength(2))
      await vi.advanceTimersByTimeAsync(SILENCE_MS)
      const { events } = await answer
      expect(events.at(-1)).toMatchObject({ kind: 'end', why: 'done' })
      expect(JSON.stringify(asked[2]?.messages.at(-1))).toContain('แม่มาแล้ว')
    } finally {
      vi.useRealTimers()
    }
  })

  test('needs an account and a model that can use tools', async () => {
    expect((await setUp([], { user: null }).say()).status).toBe(401)
    expect((await setUp([]).say({ model: 'no/tools' })).status).toBe(400)
    const { app } = setUp([])
    const { models } = await (await app.request('/api/create/chat/models')).json()
    expect(models.map(({ id }: { id: string }) => id)).toEqual([MODEL, 'big/writer'])
    expect(models[0]).toMatchObject({
      isRecommended: true,
      canThink: true,
      editCoins: 1,
      storyCoins: 3,
    })
  })
})
