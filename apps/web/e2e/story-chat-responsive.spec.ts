import { type ChatModels, CreatedStory, type StoryChatEvent, StoryChatRequest } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { copyWrittenStory } from '../../../packages/scenarios/src/storyCopy.ts'

const ID = '55555555-5555-4555-8555-555555555555'
const SLUG = '66666666-6666-4666-8666-666666666666'
const MODELS: ChatModels = {
  defaultModel: 'a/quick',
  budget: { min: 5, default: 60, max: 500 },
  models: [
    {
      id: 'a/quick',
      name: 'Quick',
      isRecommended: true,
      canThink: true,
      editCoins: 2,
      storyCoins: 3,
    },
    {
      id: 'b/deep',
      name: 'Deep',
      isRecommended: false,
      canThink: true,
      editCoins: 30,
      storyCoins: 90,
    },
  ],
}
const WALLET = {
  paidBalance: 120,
  promoBalance: 100,
  totalBalance: 220,
  aiTrialBalance: 20,
  liveMinutesRemaining: 22,
  promoExpiresAt: null,
  canClaimDaily: false,
  checkinStreak: 1,
  firstTopupAvailable: true,
  passActiveUntil: null,
}
const scene = (id: string, name: string, next: string) => ({
  scene: {
    id,
    name,
    backdrop: 'backdrop.dorm-kitchen',
    lines: [{ who: 'cast-1', say: 'ใครกินเค้ก', pose: 'shocked-rage' }],
    after: {
      kind: 'ask',
      prompt: 'ตอบว่าอะไร',
      options: [
        { id: `${id}-a`, label: 'แมวกิน', change: { 'meter-1': 3 }, next },
        { id: `${id}-b`, label: 'ขอโทษ', change: { 'meter-1': -1 }, next },
      ],
    },
  },
})
const WRITES: StoryChatEvent[] = [
  { kind: 'tool', name: 'set_story', input: { title: 'เค้กที่หายไป', tagline: 'แมวเห็นหมด' } },
  {
    kind: 'tool',
    name: 'put_character',
    input: { id: 'cast-1', name: 'แม่', portrait: 'cast.dorm-night.jay.neutral', about: 'ดุ' },
  },
  { kind: 'tool', name: 'put_scene', input: scene('scene-1', 'ครัวตอนตีสอง', 'scene-2') },
  { kind: 'tool', name: 'put_scene', input: scene('scene-2', 'โต๊ะกินข้าว', 'finish') },
  ...['ending-1', 'ending-2'].map((id, i) => ({
    kind: 'tool' as const,
    name: 'put_ending',
    input: {
      id,
      title: `จบแบบ ${i + 1}`,
      text: 'แม่ยิ้ม',
      tone: 'funny',
      ...(i === 0 && { when: { meters: [{ id: 'meter-1', min: 1 }] } }),
    },
  })),
  { kind: 'text', text: 'เขียนเสร็จแล้ว ลองเล่นได้เลย' },
  { kind: 'end', why: 'done', coins: 3, model: 'Quick' },
]

/** An account whose stories are kept, and an AI that answers with the given events in turn. */
async function studio(page: Page, answers: StoryChatEvent[][], { signedIn = true } = {}) {
  const sent: Record<string, unknown>[] = []
  let draft: unknown
  const saved = () => ({ id: ID, slug: SLUG, draft, finished: false, version: null })
  const user = { id: 'u1', name: 'Mint', email: 'mint@example.com' }
  const session = signedIn ? { user, session: { id: 's', userId: 'u1' } } : null
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: session }))
  await page.route('**/api/billing/wallet', (route) =>
    route.fulfill({ json: { wallet: WALLET, costs: { voiceNote: 2 } } }),
  )
  await page.route('**/api/create/chat/models', (route) => route.fulfill({ json: MODELS }))
  await page.route('**/api/create/chat', (route) => {
    // Read as strictly as the server does, so nothing extra slips through.
    sent.push(StoryChatRequest.parse(route.request().postDataJSON()))
    const events = answers[sent.length - 1]
    if (!events) return route.fulfill({ status: 429, json: {} })
    return route.fulfill({ body: events.map((event) => `${JSON.stringify(event)}\n`).join('') })
  })
  await page.route(/\/api\/my-stories(\/[^/]+)?$/, (route) => {
    const method = route.request().method()
    if (method === 'GET' && route.request().url().endsWith('my-stories'))
      return route.fulfill({ json: [] })
    if (method !== 'GET') draft = CreatedStory.parse(route.request().postDataJSON())
    return route.fulfill({ status: method === 'POST' ? 201 : 200, json: saved() })
  })
  return { sent, stored: () => draft as CreatedStory | undefined }
}
const chatBox = (page: Page) => page.getByRole('textbox', { name: 'สั่ง AI' })
const isFlat = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test('one line becomes a whole story that is saved and ready to play', async ({ page }) => {
  const { sent, stored } = await studio(page, [WRITES])
  await page.goto('/create')
  await page.getByRole('button', { name: 'โดนจับได้' }).click()
  await expect(page.getByLabel('อยากเล่นเรื่องอะไร')).toHaveValue(/เค้กวันเกิดแม่/)
  expect(await isFlat(page)).toBe(true)
  await page.getByRole('button', { name: 'สร้างเลย' }).click()

  await expect(page.getByText('เขียนเสร็จแล้ว ลองเล่นได้เลย')).toBeVisible()
  await page.getByRole('button', { name: /1 ตัวละคร · 2 ฉาก · 2 ฉากจบ/ }).click()
  await expect(page.getByRole('button', { name: /เพิ่มฉาก.*โต๊ะกินข้าว/ })).toBeVisible()
  await expect(page.getByText('Quick · 3 เหรียญ')).toBeVisible()
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ recipe: 'caught' })
  await expect(page).toHaveURL(new RegExp(`/create/${ID}$`))
  await expect.poll(() => stored()?.title).toBe('เค้กที่หายไป')
  expect(await isFlat(page)).toBe(true)
  await page.getByRole('log').getByRole('button', { name: 'ลองเล่น' }).click()
  await expect(page).toHaveURL(new RegExp(`/create/${ID}/play$`))
})

test('one answer is taken back in one go, and only the open scene can be asked for', async ({
  page,
}) => {
  const { sent } = await studio(page, [WRITES, [{ kind: 'text', text: 'ขำขึ้นแล้ว' }]])
  await page.goto('/create')
  await page.getByLabel('อยากเล่นเรื่องอะไร').fill('เค้กแม่')
  await page.getByRole('button', { name: 'สร้างเลย' }).click()
  await expect(page.getByRole('heading', { name: 'เค้กที่หายไป' })).toBeVisible()
  await page.getByRole('button', { name: 'ย้อนทั้งหมด' }).click()
  await expect(page.getByRole('heading', { name: 'เค้กที่หายไป' })).toHaveCount(0)

  await page.getByRole('button', { name: 'เพิ่มในข้อความ' }).click()
  await page.getByRole('button', { name: /^เฉพาะ/ }).click()
  await page.getByRole('button', { name: 'เสร็จ', exact: true }).click()
  await chatBox(page).fill('ตลกกว่านี้')
  await chatBox(page).press('Enter')
  await expect(page.getByText('ขำขึ้นแล้ว')).toBeVisible()
  expect(sent[1]).toMatchObject({ text: 'ตลกกว่านี้', only: { part: 'scene', id: 'scene-1' } })
  // The answer broke off before it said it was done.
  await expect(page.getByRole('alert').filter({ hasText: 'AI ตอบไม่สำเร็จ' })).toBeVisible()
})

test('the chosen model and budget go along, and being refused is explained', async ({ page }) => {
  const { sent } = await studio(page, [[{ kind: 'end', why: 'budget', coins: 5, model: 'Deep' }]])
  await page.route('**/api/solo/*/copy*', (route) =>
    route.fulfill({ json: copyWrittenStory('classroom-r301', 'th') }),
  )
  await page.goto('/create/new?from=classroom-r301')
  await page.getByRole('button', { name: 'สั่ง AI', exact: true }).click()
  await page.getByRole('button', { name: /^Quick/ }).click()
  await page.getByRole('navigation').getByRole('button', { name: /^Deep/ }).click()
  await page.getByRole('list', { name: 'เลือกรุ่น AI' }).getByRole('button').click()
  await page.getByRole('button', { name: 'คิดลึก', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'ปิด', exact: true }).last().click()
  await page.getByRole('button', { name: 'เพิ่มจุดหักมุม' }).click()
  await expect(page.getByText('ถึงงบที่ตั้งไว้แล้ว')).toBeVisible()
  expect(sent[0]).toMatchObject({
    model: 'b/deep',
    effort: 'high',
    text: 'เพิ่มจุดหักมุม',
  })
  await page.getByRole('button', { name: 'ตลกกว่านี้' }).click()
  await expect(page.getByText('สั่งถี่เกินไป')).toBeVisible()
  expect(await isFlat(page)).toBe(true)
})

test('plan first: the AI asks, lays out a plan, and starts when told to', async ({ page }) => {
  const plan = (state: 'todo' | 'done') => ({
    kind: 'plan' as const,
    plan: {
      summary: 'แม่รู้แต่แรก แค่รอดูว่าจะกล้ายอมรับไหม',
      steps: [
        { title: 'ครัวตอนตีสอง', detail: 'แม่ถามเรื่องเค้ก เลือกโทษแมวหรือยอมรับ', state },
        { title: 'ฉากจบ 2 แบบ', state },
      ],
    },
  })
  const done = { kind: 'end' as const, why: 'done' as const, coins: 1, model: 'Quick' }
  const { sent } = await studio(page, [
    [
      { kind: 'skill', skill: 'comedy' },
      {
        kind: 'ask',
        questions: [
          {
            question: 'ใครเป็นพยาน',
            several: false,
            options: [
              { label: 'แมว', detail: 'พูดไม่ได้ แต่ชี้ได้' },
              { label: 'ครัว', picture: 'backdrop.dorm-kitchen' },
            ],
          },
        ],
      },
      done,
    ],
    [plan('todo'), done],
    [
      plan('todo'),
      ...WRITES.slice(0, -2),
      plan('done'),
      {
        kind: 'played',
        played: {
          runs: 400,
          lines: 2,
          choices: 2,
          endings: [
            { id: 'ending-1', title: 'จบแบบ 1', share: 75 },
            { id: 'ending-2', title: 'จบแบบ 2', share: 25 },
          ],
        },
      },
      { kind: 'next', ideas: ['ให้แมวโป๊ะแตกตอนท้าย'] },
      done,
    ],
    [done],
  ])
  const shot = async (name: string) => {
    expect(await isFlat(page)).toBe(true)
    const dir = process.env.SHOT_DIR
    if (dir) await page.screenshot({ path: `${dir}/${name}-${page.viewportSize()?.width}.png` })
  }
  await page.goto('/create')
  await page.getByLabel('อยากเล่นเรื่องอะไร').fill('เค้กแม่')
  await page.getByRole('button', { name: 'โหมด: ลงมือเลย' }).click()
  await shot('modes')
  await page.getByRole('button', { name: /^วางแผนก่อน/ }).click()
  await page.getByRole('button', { name: 'สร้างเลย' }).click()
  await expect(page.getByText('ใช้สกิล มุกตลก')).toBeVisible()
  expect(sent[0]).toMatchObject({ mode: 'plan' })
  await shot('ask')
  await page.getByRole('button', { name: /^แมว/ }).click()

  const card = page.getByRole('region', { name: 'แผน' })
  await expect(card.getByText('ครัวตอนตีสอง')).toBeVisible()
  expect(sent[1]).toMatchObject({ mode: 'plan', text: 'ใครเป็นพยาน → แมว' })
  await shot('plan')
  await card.getByRole('button', { name: 'ลงมือตามแผนนี้' }).click()

  await expect(page.getByRole('heading', { name: 'เค้กที่หายไป' })).toBeVisible()
  expect(sent[2]).toMatchObject({ mode: 'auto' })
  expect(JSON.stringify(sent[2]?.earlier)).toContain('แม่รู้แต่แรก')
  await expect(page.getByRole('button', { name: 'โหมด: ลงมือเลย' })).toBeVisible()
  await expect(page.getByText('เสร็จแล้ว')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'ไปข้อความล่าสุด' })).toHaveCount(0)
  await page.getByRole('button', { name: /ลองเล่น 400 รอบ/ }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'จบแบบ 1' })).toContainText('75%')
  await shot('done')

  await chatBox(page).fill('/')
  await page.getByRole('button', { name: /^ผี/ }).click()
  await shot('skills')
  await page.getByRole('button', { name: 'เสร็จ', exact: true }).click()
  await page.getByRole('button', { name: 'ให้แมวโป๊ะแตกตอนท้าย' }).click()
  await expect.poll(() => sent.length).toBe(4)
  expect(sent[3]).toMatchObject({ skills: ['spooky'], text: 'ให้แมวโป๊ะแตกตอนท้าย' })
})

test('what is left for the AI is shown, and running out leads to the coin shop', async ({
  page,
}) => {
  await studio(page, [
    [...WRITES.slice(0, 3), { kind: 'end', why: 'no-coins', coins: 20, model: 'Quick' }],
  ])
  await page.goto('/create')
  await page.getByLabel('อยากเล่นเรื่องอะไร').fill('เค้กแม่')
  await page.getByRole('button', { name: 'สร้างเลย' }).click()
  await expect(page.getByText('เหรียญ AI คงเหลือ 140 (เหรียญทอง + ลอง AI)')).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'เหรียญสำหรับ AI หมดแล้ว' })).toBeVisible()
  expect(await isFlat(page)).toBe(true)
  await page.getByRole('log').getByRole('button', { name: 'เติมเหรียญทอง' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('an idea waits while its writer signs in', async ({ page }) => {
  await studio(page, [], { signedIn: false })
  await page.goto('/create')
  await page.getByLabel('อยากเล่นเรื่องอะไร').fill('ผีหอพัก')
  await page.getByRole('button', { name: 'สร้างเลย' }).click()
  await expect(page).toHaveURL(/\/login\?next=%2Fcreate%2Fnew%3Fidea%3D1/)
  await expect(page.getByRole('heading', { name: 'เปิดโชว์คืนนี้' })).toBeVisible()
  await studio(page, [WRITES])
  await page.goto('/create/new?idea=1')
  await expect(page.getByText('ผีหอพัก')).toBeVisible()
  await expect(page.getByText('เขียนเสร็จแล้ว ลองเล่นได้เลย')).toBeVisible()
})

test('without the AI the studio and the start page still work', async ({ page }) => {
  await page.goto('/create')
  await expect(page.getByRole('heading', { name: 'สร้างเรื่องของคุณ' })).toBeVisible()
  await page.goto('/create/new')
  await expect(page.getByRole('button', { name: 'ฉาก', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'สั่ง AI', exact: true })).toHaveCount(0)
})

test('a story that was cut short goes on with one tap', async ({ page }) => {
  const cut = [
    ...WRITES.slice(0, 3),
    { kind: 'end', why: 'too-long', coins: 2, model: 'Lab: Quick' },
  ]
  const { sent } = await studio(page, [cut as StoryChatEvent[], WRITES])
  await page.goto('/create')
  await page.getByLabel('อยากเล่นเรื่องอะไร').fill('เค้กแม่')
  await page.getByRole('button', { name: 'สร้างเลย' }).click()
  await page.getByRole('button', { name: 'ทำต่อ', exact: true }).click()
  await expect(page.getByText('เขียนเสร็จแล้ว ลองเล่นได้เลย')).toBeVisible()
  expect(sent[1]).toMatchObject({ story: { title: 'เค้กที่หายไป' } })
  await expect(page.getByRole('button', { name: 'ทำต่อ', exact: true })).toHaveCount(0)
})

test('the creator sees what the AI thinks, says and does while it is at it', async ({ page }) => {
  await studio(page, [])
  await page.addInitScript(() => {
    const real = window.fetch
    window.fetch = (input, init) => {
      if (!String(input).endsWith('/api/create/chat')) return real(input, init)
      const body = new ReadableStream({
        start(pipe) {
          const words = new TextEncoder()
          Object.assign(window, {
            answer: (event: object | null) =>
              event ? pipe.enqueue(words.encode(`${JSON.stringify(event)}\n`)) : pipe.close(),
          })
        },
      })
      return Promise.resolve(new Response(body))
    }
  })
  const answer = (event: StoryChatEvent) =>
    page.evaluate(
      (sent) => (window as unknown as { answer: (e: object) => void }).answer(sent),
      event,
    )
  await page.goto('/create')
  await page.getByLabel('อยากเล่นเรื่องอะไร').fill('เค้กแม่')
  await page.getByRole('button', { name: 'สร้างเลย' }).click()
  const status = page.getByRole('log').getByRole('status')
  await expect(status).toHaveText('กำลังคิด')

  await answer({ kind: 'thought', text: 'แม่ควรรู้อยู่แล้ว ' })
  await answer({ kind: 'thought', text: 'แต่แกล้งถาม' })
  await expect(page.getByText('แม่ควรรู้อยู่แล้ว แต่แกล้งถาม')).toBeVisible()
  await answer({ kind: 'text', text: 'ขอเล่นมุก **แม่รู้แต่แรก** ' })
  await answer({ kind: 'text', text: 'นะ\n- แม่แกล้งถาม\n- แมวหลุดปาก' })
  await expect(page.getByText('ขอเล่นมุก แม่รู้แต่แรก นะ')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'แมวหลุดปาก' })).toBeVisible()
  await expect(page.getByText('แม่ควรรู้อยู่แล้ว')).toHaveCount(0)
  for (const event of WRITES.slice(0, 3)) await answer(event)
  await answer({ kind: 'doing', tool: 'put_scene' })
  await expect(status).toHaveText('กำลังเขียนฉาก')
  await expect(page.getByRole('button', { name: /แก้ฉาก.*ครัวตอนตีสอง/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'หยุด' })).toBeVisible()
  expect(await isFlat(page)).toBe(true)
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/chat-${page.viewportSize()?.width}.png`,
    })

  await answer({ kind: 'doing', tool: 'draw_picture' })
  await expect(status).toHaveText('กำลังวาดภาพ ราวครึ่งนาที')
  const asset = `own.${'7'.repeat(32)}.neutral`
  await answer({ kind: 'picture', picture: { asset, name: 'ลุงยาม', pose: 'neutral' } })
  await expect(page.getByRole('img', { name: 'ลุงยาม' })).toHaveAttribute(
    'src',
    new RegExp(`${'7'.repeat(32)}/neutral-512`),
  )
  await expect(page.getByText('วาดใหม่ อยู่ในคลังของคุณแล้ว')).toBeVisible()
  await answer({ kind: 'end', why: 'done', coins: 3, model: 'Quick' })
  await expect(status).toHaveCount(0)
  await page.getByRole('button', { name: /^คิด \d+ วินาที/ }).click()
  await expect(page.getByText('แม่ควรรู้อยู่แล้ว แต่แกล้งถาม')).toBeVisible()
  await expect(page.getByRole('button', { name: 'ลองใหม่' })).toBeVisible()
})

test('models are found by who makes them, by price and by name', async ({ page }, { project }) => {
  await studio(page, [])
  const make = (id: string, name: string, editCoins: number, isRecommended = false) => ({
    id,
    name,
    isRecommended,
    canThink: true,
    editCoins,
    storyCoins: editCoins * 7,
  })
  const models = [
    make('anthropic/claude-sonnet-5.6', 'Anthropic: Claude Sonnet 5.6', 25, true),
    make('anthropic/claude-opus-5.6', 'Anthropic: Claude Opus 5.6', 50),
    make('openai/gpt-6-luna', 'OpenAI: GPT-6 Luna', 2, true),
    make('google/gemini-3.8-flash', 'Google: Gemini 3.8 Flash', 11),
    make('deepseek/deepseek-v5', 'DeepSeek: DeepSeek V5', 1),
    make('tbc/mischief-1', 'TBC: Mischief 1', 4),
  ]
  await page.route('**/api/create/chat/models', (route) =>
    route.fulfill({ json: { ...MODELS, defaultModel: models[2]?.id, models } }),
  )
  await page.route('**/api/solo/*/copy*', (route) =>
    route.fulfill({ json: copyWrittenStory('classroom-r301', 'th') }),
  )
  await page.goto('/create/new?from=classroom-r301')
  await page.getByRole('button', { name: 'สั่ง AI', exact: true }).click()
  await page.getByRole('button', { name: /GPT-6 Luna/ }).click()
  const dialog = page.getByRole('dialog', { name: 'เลือกรุ่น AI' })
  const rows = dialog.getByRole('list', { name: 'เลือกรุ่น AI' }).getByRole('button')
  await expect(rows).toHaveText([/GPT-6 Luna/, /Claude Sonnet 5.6/])
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/models-${project.name}.png` })
  await dialog.getByRole('button', { name: 'ประหยัดสุด' }).click()
  await expect(rows.first()).toHaveText(/DeepSeek V5/)
  await dialog
    .getByRole('button', { name: /^Claude/ })
    .first()
    .click()
  await expect(rows).toHaveText([/Claude Sonnet 5.6/, /Claude Opus 5.6/])
  await dialog.getByRole('searchbox').fill('mischief')
  await rows.click()
  await dialog.getByRole('button', { name: 'ปิด' }).last().click()
  await page.getByRole('button', { name: /Mischief 1/ }).click()
  await expect(rows).toHaveText([/Mischief 1/])
  await expect(rows).toHaveAttribute('aria-pressed', 'true')
  expect(await isFlat(page)).toBe(true)
})

test('a long talk scrolls while the place to type stays where it is', async ({ page }) => {
  const steps = ['ครัว', 'โต๊ะกินข้าว', 'ฉากจบ'].map((title) => ({ title, state: 'done' as const }))
  const long: StoryChatEvent[] = [
    { kind: 'text', text: 'แม่เดินเข้ามาในครัว\n\n'.repeat(60) },
    { kind: 'plan', plan: { summary: 'จบแล้ว', steps } },
    { kind: 'end', why: 'done', coins: 3, model: 'Quick' },
  ]
  await studio(page, [long])
  await page.goto('/create/new?lang=th')
  await page.getByRole('button', { name: 'สั่ง AI' }).click()
  await chatBox(page).fill('เล่ายาวๆ')
  await chatBox(page).press('Enter')
  await expect(page.getByText('จบแล้ว')).toBeVisible()
  const typing = chatBox(page)
  const before = await typing.boundingBox()
  await page.getByRole('log').evaluate((log) => {
    const panel = log.closest('section')
    if (panel) panel.scrollTop = 9999
    log.scrollTop = 0
  })
  expect(await typing.boundingBox()).toEqual(before)
  await expect(page.getByRole('button', { name: 'ไปข้อความล่าสุด' })).toBeVisible()
})

test('a new story does not begin with the talk about the last one', async ({ page }) => {
  await studio(page, [WRITES])
  await page.goto('/create/new?lang=th')
  await page.getByRole('button', { name: 'สั่ง AI' }).click()
  await chatBox(page).fill('แต่งให้หน่อย')
  await chatBox(page).press('Enter')
  await expect(page).toHaveURL(new RegExp(`/create/${ID}$`))
  await expect(page.getByRole('log').getByText('เขียนเสร็จแล้ว')).toBeVisible()
  await page.goto('/create/new?lang=th')
  await page.getByRole('button', { name: 'สั่ง AI' }).click()
  await expect(page.getByRole('log').getByRole('heading')).toBeVisible()
  await expect(page.getByRole('log').getByText('แต่งให้หน่อย')).toHaveCount(0)
})
