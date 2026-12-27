import { SoloTurnRequest } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { loadSoloRules } from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'
import { answers, next, readUntilAnswer, SOLO_STORY, serveSolo } from './solo-fixture.ts'

async function assertNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
}

test('trophy shelf shows earned keepsakes with real prop art and zero overflow', async ({
  page,
}) => {
  await page.route('**/api/trophies*', (route) =>
    route.fulfill({
      json: {
        total: 1,
        trophies: [
          {
            story: 'classroom-r301',
            storyTitle: 'ห้องเรียน R301',
            endingId: 'e-saved',
            endingTitle: 'รอดหวุดหวิดกลางคาบ',
            tone: 'good',
            asset: 'prop.gold-star-mug',
            name: 'แก้วกาแฟดาวทอง',
            unlockedAt: '2026-12-27T00:00:00.000Z',
          },
        ],
      },
    }),
  )
  await page.goto('/trophies?lang=th')
  await expect(page.getByRole('heading', { name: 'ชั้นของที่ระลึก' })).toBeVisible()
  await expect(page.getByText('แก้วกาแฟดาวทอง')).toBeVisible()
  await expect(page.getByText('เก็บได้แล้ว 1 ชิ้น')).toBeVisible()
  await assertNoOverflow(page)
})

test('friend challenge page displays prompt, accepts a friend excuse, and shows verdict', async ({
  page,
}) => {
  const challengeId = '11111111-1111-4111-8111-111111111111'
  const baseChallenge = {
    id: challengeId,
    storyId: 'classroom-r301',
    version: null,
    locale: 'th',
    storyTitle: 'ห้องเรียน R301',
    prompt: 'ทำไมเพิ่งมาส่งงานเอาป่านนี้?',
    listenerName: 'อาจารย์เป๊ะ',
    listenerPortrait: 'cast.classroom-r301.ajarn-pae.neutral',
    backdrop: 'backdrop.classroom-r301',
    challengerName: 'เจมส์',
    challengerAnswer: 'แมวคาบแฟลชไดรฟ์ขึ้นหลังคาครับ',
    challengerReply: 'ฟังขึ้นอยู่ แต่รอบหน้าอย่าให้แมวถือโค้ดอีกนะ',
    challengerBelieved: true,
    createdAt: '2026-12-27T00:00:00.000Z',
    replies: [],
  }
  await page.route(`**/api/challenges/${challengeId}`, (route) =>
    route.fulfill({ json: baseChallenge }),
  )
  await page.route(`**/api/challenges/${challengeId}/answer`, (route) =>
    route.fulfill({
      status: 201,
      json: {
        reply: {
          id: '22222222-2222-4222-8222-222222222222',
          responderName: 'พลอย',
          answer: 'คอมรีสตาร์ตอัปเดตหน้าห้องเลยค่ะอาจารย์!',
          reply: 'โอเค ยอมเชื่อรอบนี้ก็ได้',
          believed: true,
          createdAt: '2026-12-27T00:01:00.000Z',
        },
        challenge: {
          ...baseChallenge,
          replies: [
            {
              id: '22222222-2222-4222-8222-222222222222',
              responderName: 'พลอย',
              answer: 'คอมรีสตาร์ตอัปเดตหน้าห้องเลยค่ะอาจารย์!',
              reply: 'โอเค ยอมเชื่อรอบนี้ก็ได้',
              believed: true,
              createdAt: '2026-12-27T00:01:00.000Z',
            },
          ],
        },
      },
    }),
  )
  await page.goto(`/challenge/${challengeId}?lang=th`)
  await expect(page.getByText('คำท้าจาก เจมส์')).toBeVisible()
  await page.getByLabel('ชื่อของคุณ').fill('พลอย')
  await page.getByLabel('คำแถของคุณ').fill('คอมรีสตาร์ตอัปเดตหน้าห้องเลยค่ะอาจารย์!')
  await page.getByRole('button', { name: 'ส่งคำแถท้าชน' }).click()
  await expect(page.getByText('โอเค ยอมเชื่อรอบนี้ก็ได้')).toBeVisible()
  await assertNoOverflow(page)
})

test('character inbox shows follow-up thread and lets player reply', async ({ page }) => {
  const thread = {
    story: 'classroom-r301',
    storyTitle: 'ห้องเรียน R301',
    endingId: 'e-saved',
    endingTitle: 'รอดหวุดหวิดกลางคาบ',
    characterId: 'ajarn-pae',
    characterName: 'อาจารย์เป๊ะ',
    portrait: 'cast.classroom-r301.ajarn-pae.neutral',
    backdrop: 'backdrop.classroom-r301',
    updatedAt: '2026-12-27T00:00:00.000Z',
    messages: [
      {
        id: 'opener-classroom-r301',
        sender: 'character',
        body: 'นี่ อาจารย์เป๊ะ นะ ตกลงเมื่อกี้พูดจริงหรือแถ?',
        createdAt: '2026-12-27T00:00:00.000Z',
      },
    ],
  }
  await page.route('**/api/inbox*', (route) => route.fulfill({ json: { threads: [thread] } }))
  await page.route('**/api/inbox/classroom-r301/reply', (route) =>
    route.fulfill({
      json: {
        thread: {
          ...thread,
          messages: [
            ...thread.messages,
            {
              id: 'm-player',
              sender: 'player',
              body: 'จริงแท้แน่นอนครับอาจารย์!',
              createdAt: '2026-12-27T00:01:00.000Z',
            },
            {
              id: 'm-char',
              sender: 'character',
              body: 'เอาไว้คราวหน้าครูจะตรวจให้ละเอียดกว่านี้',
              createdAt: '2026-12-27T00:01:01.000Z',
            },
          ],
        },
      },
    }),
  )
  await page.goto('/inbox?lang=th')
  await expect(page.getByRole('heading', { name: 'แชตจากตัวละคร' })).toBeVisible()
  await expect(
    page.locator('section').getByText('นี่ อาจารย์เป๊ะ นะ ตกลงเมื่อกี้พูดจริงหรือแถ?'),
  ).toBeVisible()
  await page.getByPlaceholder('พิมพ์ตอบกลับอาจารย์เป๊ะ…').fill('จริงแท้แน่นอนครับอาจารย์!')
  await page.getByRole('button', { name: 'ส่ง', exact: true }).click()
  await expect(page.locator('section').getByText('เอาไว้คราวหน้าครูจะตรวจให้ละเอียดกว่านี้')).toBeVisible()
  await assertNoOverflow(page)
})

test('guest 1st-scene preview shows sign-in gate after 1 move', async ({ page }) => {
  await serveSolo(page, 's01-summoned-rider-hero')
  await page.route('**/api/solo/*', async (route) => {
    const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
    const played = await playSoloTurn(SOLO_STORY, move, loadSoloRules(), async () => null)
    const preview =
      move.kind === 'start' ? { remaining: 1 } : { remaining: 0, requiresSignIn: true }
    return route.fulfill({ json: { ...played, preview } })
  })
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }))
  await page.goto('/stories/s01-summoned-rider-hero/play?lang=th')
  await expect(page.getByText('ลองเล่นฟรี ฉากแรก')).toBeVisible()
  await readUntilAnswer(page)
  await answers(page).first().click()
  const gate = page.getByText('ชอบเรื่องนี้ไหม? เข้าสู่ระบบฟรีเพื่อเล่นต่อ')
  for (let i = 0; i < 20 && !(await gate.isVisible()); i++) {
    const nextBtn = next(page)
    if (await nextBtn.isVisible()) await nextBtn.click()
    else await page.waitForTimeout(150)
  }
  await expect(gate).toBeVisible()
  await assertNoOverflow(page)
})

test('weekly prompt banner appears on community page and studio exposes keepsake + weekly prompt', async ({
  page,
}) => {
  const promptData = {
    week: '2026-W52',
    title: 'ส่งข้อความผิดกรุ๊ปตอนเที่ยงคืน',
    brief: 'แต่งเรื่องที่ตัวเอกส่งข้อความผิดกรุ๊ปแล้วต้องแถกู้หน้าก่อนเช้า',
    endsAt: '2026-12-28T00:00:00.000Z',
    suggestedGenre: 's04-office-startup',
    suggestedMood: 'laugh',
    entries: [
      {
        slug: '33333333-3333-4333-8333-333333333333',
        title: 'แชตหลุดถึงท่านประธาน',
        tagline: 'ตีสองแล้วบอสยังอ่าน',
        backdrop: 'backdrop.night-market-alley',
        portrait: 'character.pharmacist',
        creatorName: 'นักเขียนตัวจริง',
        plays: 14,
        hearts: 5,
      },
    ],
  }
  await page.route('**/api/weekly-prompt*', (route) => route.fulfill({ json: promptData }))
  await page.route('**/api/listed-stories*', (route) =>
    route.fulfill({ json: { stories: [], next: null } }),
  )
  await page.goto('/community?lang=th')
  await expect(page.getByText('ส่งข้อความผิดกรุ๊ปตอนเที่ยงคืน')).toBeVisible()
  await expect(page.getByText('เล่น 14 ครั้ง')).toBeVisible()
  await assertNoOverflow(page)

  // Open Studio via the weekly prompt CTA and verify Rules + Endings parity
  await page.goto('/create/new?promptWeek=2026-W52&lang=th')
  const studioNav = page.getByRole('navigation', { name: 'ส่วนของเรื่อง' })
  await studioNav.getByRole('button', { name: 'ฉากจบ' }).click()
  await expect(page.getByRole('button', { name: 'เลือกของที่ระลึก' })).toBeVisible()
  await studioNav.getByRole('button', { name: 'กติกา' }).click()
  await expect(page.getByText('ส่งเข้าโจทย์ประจำสัปดาห์')).toBeVisible()
  await expect(page.getByText('ร่วมโจทย์สัปดาห์นี้ (2026-W52)')).toBeVisible()
})

test('live solo watch page receives SSE snapshot and sends friend heckle', async ({ page }) => {
  const state = {
    code: 'ABCDEF',
    seq: 1,
    viewers: 2,
    storyId: 'classroom-r301',
    title: 'ห้องเรียน R301',
    playerName: 'บอส',
    backdrop: 'backdrop.classroom-r301',
    speakerName: 'อาจารย์เป๊ะ',
    speakerPortrait: 'cast.classroom-r301.ajarn-pae.neutral',
    line: 'เปิดสไลด์สิลูก!',
    meters: [{ label: 'ความเชื่อใจ', value: 60, goal: 80 }],
    heckles: [{ id: 'h1', name: 'ปาล์ม', text: 'สู้ๆ เพื่อน!', at: 1735280000000 }],
  }
  await page.route('**/api/watch/ABCDEF/stream*', (route) =>
    route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
      body: `id: 1\nevent: watch.snapshot\ndata: ${JSON.stringify({ type: 'watch.snapshot', code: 'ABCDEF', seq: 1, state })}\n\n`,
    }),
  )
  let sentHeckle: unknown = null
  await page.route('**/api/watch/ABCDEF/heckle', (route) => {
    sentHeckle = route.request().postDataJSON()
    return route.fulfill({
      status: 201,
      json: {
        heckle: { id: 'h2', name: 'พลอย', text: 'โม้จัด!', stamp: 'cap', at: Date.now() },
      },
    })
  })
  await page.goto('/watch/ABCDEF?lang=th')
  await expect(page.getByText('2 คนกำลังดู')).toBeVisible()
  await expect(page.getByText('เปิดสไลด์สิลูก!')).toBeVisible()
  await expect(page.getByText('สู้ๆ เพื่อน!')).toBeVisible()
  await page.getByRole('button', { name: 'โม้จัด!' }).click()
  await expect.poll(() => sentHeckle).toMatchObject({ stamp: 'cap' })
  await assertNoOverflow(page)
})
