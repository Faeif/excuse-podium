import { expect, type Page, test } from '@playwright/test'
import { items, serveCatalog } from './catalog-fixture.ts'

if (process.env.PLAYWRIGHT_CHANNEL) {
  test.use({ channel: process.env.PLAYWRIGHT_CHANNEL })
}

const SHOT_DIR = 'test-results/v7-shots'

async function serveStudioEnvironment(page: Page) {
  await serveCatalog(page)
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: {
        auth: { emailPassword: true, google: false },
        flags: { playModes: ['party', 'solo'], liveMode: 'off', createMode: 'on' },
      },
    }),
  )
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({
      json: {
        session: { id: 'sess-e2e', userId: 'user-e2e' },
        user: { id: 'user-e2e', name: 'E2E Creator', email: 'e2e@excusepodium.test' },
      },
    }),
  )
  await page.route('**/api/souls**', (route) => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/inbox**', (route) => route.fulfill({ json: { threads: [] } }))
  await page.route('**/api/my-stories/build-jobs**', (route) =>
    route.fulfill({ json: { jobs: [] } }),
  )
  await page.route('**/api/my-stories**', (route) =>
    route.fulfill({
      json: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          slug: '0ac6341f-b071-470b-9fde-cee9bbeb9fb9',
          finished: true,
          version: 1,
          title: 'เงาแห่งรักใต้แสงนีออน',
          backdrop: items[0]?.primaryBackdropId ?? 'backdrop.classroom-r301',
          updatedAt: '2027-01-02T00:00:00Z',
          plays: 12,
          hearts: 3,
          listing: 'link',
        },
      ],
    }),
  )
  await page.route('**/api/events', (route) =>
    route.fulfill({
      json: {
        events: [
          {
            id: 'ev-1',
            slug: 'creator-debut-quest',
            i18n: {
              th: {
                title: 'ภารกิจนักสร้างรุ่นบุกเบิก',
                subtitle: 'สร้างเรื่องยาวคุณภาพติดแท็ก Only on EP',
              },
            },
            bannerUrl: null,
            startsAt: '2026-01-01T00:00:00Z',
            endsAt: '2027-12-31T23:59:59Z',
            rules: { minNodes: 8, minCast: 2, minEndings: 3, requiredTag: 'Only on EP' },
            maxStoriesPerUser: 3,
            rewardCoins: 100,
            continuityMultiplier: 2,
          },
        ],
      },
    }),
  )
  await page.route('**/api/events/*', (route) =>
    route.fulfill({ json: { myEntries: [], myBadges: [] } }),
  )
  await page.route('**/api/library/draw/models', (route) =>
    route.fulfill({
      json: {
        models: [
          {
            id: 'google/gemini-2.5-flash-image',
            name: 'Nano Fast Draft',
            characterCoins: 10,
            placeCoins: 10,
            refCoins: 5,
          },
        ],
      },
    }),
  )
  await page.route('**/api/library**', (route) =>
    route.fulfill({ json: { pictures: [], clips: [] } }),
  )
  await page.route('**/api/connections**', (route) => route.fulfill({ json: { apps: [] } }))
  await page.route('**/api/create/chat/models', (route) =>
    route.fulfill({
      json: {
        defaultModel: 'google/gemini-2.5-flash',
        budget: { min: 5, default: 300, max: 1500 },
        models: [
          {
            id: 'google/gemini-2.5-flash',
            name: 'Gemini 2.5 Flash',
            canThink: true,
            isRecommended: true,
            editCoins: 10,
            storyCoins: 40,
          },
        ],
      },
    }),
  )
  await page.route('**/api/create/assets/catalog**', (route) =>
    route.fulfill({
      json: {
        items: items.slice(0, 10).map((ep) => ({
          id: ep.primaryBackdropId,
          bucket: 'backdrop',
          labelTh: ep.titleTh,
          labelEn: ep.titleEn,
          style: 'manhwa',
        })),
      },
    }),
  )
  await page.route('**/api/healthz', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/notifications**', (route) => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/onboarding/state', (route) => route.fulfill({ json: { done: true } }))
  await page.route('**/api/billing/wallet', (route) =>
    route.fulfill({ json: { balance: 200, freeBalance: 100, paidBalance: 100 } }),
  )
  await page.route('**/api/billing/catalog**', (route) => route.fulfill({ json: { packs: [] } }))
  await page.route('**/api/solo-progress**', (route) => route.fulfill({ json: { items: [] } }))
}

test.describe('v7 Create, Souls & Events Visual + Overlap Gate', () => {
  test('/souls renders Khui-AI shelves, localized names (never th/en), deduped portraits, and Profile Modal', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await serveStudioEnvironment(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'th'))
    await page.goto('/souls', { waitUntil: 'networkidle' })

    const cards = page.locator('[data-soul-card]')
    await expect(cards.first()).toBeVisible()
    const texts = await page.locator('main h3').allInnerTexts()
    expect(texts.length).toBeGreaterThan(3)
    for (const txt of texts) {
      const clean = txt.trim().toLowerCase()
      expect(clean, `Raw locale leaked on /souls card: "${txt}"`).not.toBe('th')
      expect(clean, `Raw locale leaked on /souls card: "${txt}"`).not.toBe('en')
      expect(clean.length).toBeGreaterThan(1)
    }

    const srcs = await page
      .locator('main section')
      .last()
      .locator('img:not([aria-hidden="true"])')
      .evaluateAll((imgs) =>
        imgs.slice(0, 12).map((img) => ({
          src: (img as HTMLImageElement).getAttribute('src') ?? '',
          ok: (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
        })),
      )
    expect(srcs.length).toBeGreaterThan(3)
    expect(srcs.every((s) => s.ok)).toBe(true)
    const uniqueSrcs = new Set(srcs.map((s) => s.src))
    expect(uniqueSrcs.size).toBe(srcs.length)

    await page.screenshot({ path: `${SHOT_DIR}/01-souls-hub.png` })

    // Open Character Profile Modal
    await cards.first().click()
    await expect(page.locator('[role="dialog"]')).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/02-souls-modal.png` })

    // Verify TikTok Vertical Feed (/swipe) renders cleanly with right action rail
    await page.goto('/swipe', { waitUntil: 'networkidle' })
    await expect(page.locator('article').first()).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/02b-swipe-tiktok.png` })
    expect(errors).toEqual([])
  })

  test('/create?kind=soul is clean and + Blank popover offers direct Episode & Soul Studio entry', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await serveStudioEnvironment(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'th'))
    await page.goto('/create?kind=soul', { waitUntil: 'networkidle' })

    // Open + Blank Studio chooser popover and verify both direct Episode & Soul Studio routes
    await page.locator('button[aria-haspopup="menu"]', { hasText: /สร้างเปล่า|Blank/ }).click()
    await expect(page.locator('[role="menu"] a[href="/create/new"]')).toBeVisible()
    await expect(page.locator('[role="menu"] a[href="/create/new?kind=soul"]')).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/03-create-soul-clean.png` })

    // Click Soul Studio directly from popover
    await page.locator('[role="menu"] a[href="/create/new?kind=soul"]').click()
    await expect(page.locator('button', { hasText: /โหมดทั่วไป|Simple Mode/ })).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/04-soul-studio.png` })
    expect(errors).toEqual([])
  })

  test('/create/new has clean starter preview (no dummy arrow), no publish score number, and 3-way cast + 8-emotion batch', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await serveStudioEnvironment(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'th'))
    await page.goto('/create/new', { waitUntil: 'networkidle' })

    // Verify Publish button has no misleading numeric score badge
    const pubBtn = page.locator('header button', { hasText: /เผยแพร่|Publish/ }).first()
    await expect(pubBtn).toBeVisible()
    const pubText = (await pubBtn.innerText()).trim()
    expect(pubText).not.toMatch(/\d+/)

    // Verify blank iframe preview does NOT render dummy "→" choice card
    const previewFrame = page.frameLocator('iframe[src*="/studio-preview"]')
    await expect(previewFrame.locator('body')).toBeVisible()
    await expect(previewFrame.locator('[data-options] button', { hasText: '→' })).toHaveCount(0)
    await page.screenshot({ path: `${SHOT_DIR}/05-episode-studio-new.png` })

    // Open Cast tab -> test 3-way Add Character Modal + Batch 8-Emotion Modal
    await page
      .locator('aside button', { hasText: /ตัวละคร|Characters|Cast/i })
      .first()
      .click()
    await page
      .locator('button', { hasText: /เพิ่ม|Add/i })
      .first()
      .click()
    await expect(page.locator('[role="dialog"]')).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/06-add-cast-3way.png` })
    await page
      .locator('[role="dialog"] button', { hasText: /ปิด|Close/i })
      .first()
      .click()

    await page
      .locator('button', { hasText: /เจนชุดสีหน้า|Batch Expressions/i })
      .first()
      .click()
    await expect(page.locator('[role="dialog"]')).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/07-batch-8-emotions.png` })
    await page
      .locator('[role="dialog"] button', { hasText: /ปิด|Close/ })
      .first()
      .click()

    // Check Free Media catalog compact height
    await page
      .locator('aside button', { hasText: /มีเดีย|Media/i })
      .first()
      .click()
    const freeBtn = page.locator('button', { hasText: /คลังสื่อฟรี|Free/i }).first()
    if (await freeBtn.isVisible()) {
      await freeBtn.click()
      const cardBox = await page
        .locator('[role="dialog"] button')
        .filter({ has: page.locator('img') })
        .first()
        .boundingBox()
      expect(cardBox).not.toBeNull()
      expect(cardBox?.height ?? 999).toBeLessThan(260)
    }
    expect(errors).toEqual([])
  })

  test('/events shows 1-click published story picker and MeterGoals never overlaps SoloHud on 390x844 mobile', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await serveStudioEnvironment(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'th'))
    await page.goto('/events', { waitUntil: 'networkidle' })
    await expect(page.getByText('เงาแห่งรักใต้แสงนีออน')).toBeVisible()
    await page.screenshot({ path: `${SHOT_DIR}/08-events-story-picker.png` })

    // Mobile 390x844 MeterGoals vs SoloHud overlap check
    await page.setViewportSize({ width: 390, height: 844 })
    const sampleTurn = {
      title: 'พลังมิตรภาพบนดาดฟ้าหมูกระทะ',
      state: { nodeId: 's1', bonds: { story: 0, honest: 0 }, clues: [], flags: [], usedWords: [] },
      act: { now: 1, total: 5 },
      cast: [{ id: 'guy', name: 'กาย', portrait: 'cast.astra.selena.neutral' }],
      meters: [
        { label: 'เรื่องเล่ายังแน่น', value: 50, goal: 80, change: 0, about: 'ขึ้นเมื่อคำโกหกเนียน' },
        { label: 'กล้าบอกกัน', value: 30, goal: 70, change: 0, about: 'ขึ้นเมื่อยอมบอกตรงๆ' },
      ],
      beats: [
        {
          who: 'guy',
          say: 'ได้ยินเสียงตูมข้างนอกไหม',
          place: { name: 'ดาดฟ้า', backdrop: 'backdrop.classroom-r301' },
        },
        {
          who: 'guy',
          say: 'เดี๋ยวเรารีบไปดูกันเถอะ',
          place: { name: 'ดาดฟ้า', backdrop: 'backdrop.classroom-r301' },
        },
      ],
      next: { kind: 'answer', prompt: 'ตอบยังไงดี', options: [{ index: 0, label: 'เนียนต่อไป' }] },
    }
    await page.route('**/api/solo/*', (route) => route.fulfill({ json: sampleTurn }))
    await page.goto('/stories/s01-e01-late-for-roll-call/play', { waitUntil: 'networkidle' })

    const goals = page.locator('[data-meter-goals]')
    await expect(goals).toBeVisible()
    const goalsBox = await goals.boundingBox()
    const metersBox = await page.locator('header ul').first().boundingBox()
    expect(goalsBox).not.toBeNull()
    expect(metersBox).not.toBeNull()
    if (goalsBox && metersBox) {
      expect(goalsBox.y).toBeGreaterThanOrEqual(metersBox.y + metersBox.height - 2)
    }
    await page.screenshot({ path: `${SHOT_DIR}/09-mobile-meters-no-overlap.png` })
    expect(errors).toEqual([])
  })
})
