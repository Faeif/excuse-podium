import { CreatedStory, type SavedStory, type SoloTurnResponse } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { next, readUntilAnswer, SOLO_ID, serveSolo, setPace } from './solo-fixture.ts'

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } })

const SECOND = 24_000 * 2
const shot = async (page: Page, name: string) => {
  if (!process.env.SHOT_DIR) return
  await page.screenshot({
    path: `${process.env.SHOT_DIR}/${name}-${test.info().project.name}.png`,
  })
}

/** Speech of a given length, and a list of the lines that were asked for. */
async function serveSpeech(page: Page, seconds: number) {
  const asked: string[] = []
  await page.route('**/api/solo/voice?*', (route) => {
    asked.push(new URL(route.request().url()).searchParams.get('line') ?? '')
    const body = Buffer.alloc(seconds * SECOND, 1)
    return route.fulfill({ contentType: 'application/octet-stream', body })
  })
  return asked
}

const voiced = (turn: SoloTurnResponse): SoloTurnResponse => ({
  ...turn,
  beats: turn.beats.map((beat, i) => (beat.who === 'you' ? beat : { ...beat, voice: `line-${i}` })),
  next:
    turn.next.kind === 'answer' && turn.next.say
      ? { ...turn.next, say: { ...turn.next.say, thinking: 'hmm' } }
      : turn.next,
})

test('what somebody does stands apart from what they say', async ({ page }) => {
  await serveSolo(page, SOLO_ID, undefined, (turn) => ({
    ...turn,
    beats: turn.beats.map((beat, index) =>
      index === turn.beats.length - 1 && beat.who
        ? { ...beat, say: '(แทรกเข้ามาในวิทยุ) มันโง่ แต่มันได้ผล (ดูดชาดังโครก)' }
        : beat,
    ),
  }))
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
  await readUntilAnswer(page)
  const line = page.locator('[data-line]')
  await expect(line.locator('[data-act]')).toHaveText(['แทรกเข้ามาในวิทยุ', 'ดูดชาดังโครก'])
  await expect(line).toContainText('“มันโง่ แต่มันได้ผล”')
  await expect(line).not.toContainText('(')
  await shot(page, 'acts')
})

test('the next line is ready before this one is over, and the wait is mumbled through', async ({
  page,
}) => {
  await serveSolo(page, SOLO_ID, undefined, voiced)
  const asked = await serveSpeech(page, 2)
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
  await expect(next(page)).toBeVisible()
  // While developing, React opens the page twice.
  await expect.poll(() => [...new Set(asked)]).toEqual(['line-0', 'line-1'])
  await readUntilAnswer(page)
  await expect.poll(() => asked).toContain('hmm')
})

test('talk goes on by itself, one line after the other', async ({ page }) => {
  await serveSolo(page, SOLO_ID, undefined, voiced)
  await serveSpeech(page, 1)
  await setPace(page, { textSpeed: 'instant', autoPlay: true })
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
  await expect(page.locator('main section ul button').first()).toBeVisible({ timeout: 25_000 })
})

test('a character and a line get their voice in the studio', async ({ page }) => {
  let saved: SavedStory | null = null
  const id = '55555555-5555-4555-8555-555555555555'
  const user = { id: 'u1', name: 'Mint', email: 'mint@example.com' }
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ json: { user, session: { id: 's', userId: 'u1' } } }),
  )
  await page.route('**/api/my-stories', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] })
    const draft = CreatedStory.parse(route.request().postDataJSON())
    saved = { id, slug: id, draft, finished: false, version: null }
    return route.fulfill({ status: 201, json: saved })
  })
  await page.route(`**/api/my-stories/${id}`, (route) => {
    if (saved && route.request().method() === 'PUT')
      saved = { ...saved, draft: CreatedStory.parse(route.request().postDataJSON()) }
    return route.fulfill({ json: saved })
  })
  const now = '2026-12-25T00:00:00.000Z'
  const own = { userId: 'u1', errorMessage: null, consentConfirmed: true, createdAt: now }
  await page.route('**/api/voices/cloned', (route) =>
    route.fulfill({
      json: {
        configured: true,
        costCoins: 50,
        voices: [{ ...own, voiceId: id, name: 'เสียงมิ้นท์', status: 'ready', updatedAt: now }],
      },
    }),
  )
  const listened: unknown[] = []
  await page.route('**/api/my-stories/listen', (route) => {
    listened.push(route.request().postDataJSON())
    return route.fulfill({ json: { voice: 'signed' } })
  })
  await serveSpeech(page, 1)

  await page.goto('/create/new?lang=th')
  await page.getByLabel('บทที่ 1', { exact: true }).fill('ใครกินเค้ก')
  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  const direct = page.getByRole('region', { name: 'กำกับบท' })
  await direct.getByRole('button', { name: 'เสียงพูด' }).click()
  await direct.getByRole('group', { name: 'น้ำเสียง' }).getByRole('button', { name: 'ประชด' }).click()
  await direct.getByRole('button', { name: 'ฟังบทนี้' }).click()
  await expect.poll(() => listened).toHaveLength(1)
  expect(listened[0]).toMatchObject({ say: 'ใครกินเค้ก', voice: { tone: 'sarcastic' } })
  await shot(page, 'voice-line')
  await direct.getByRole('button', { name: 'เสร็จ' }).click()

  const parts = page.getByRole('navigation', { name: 'ส่วนของเรื่อง' })
  await parts.getByRole('button', { name: 'ตัวละคร' }).click()
  await page.getByRole('button', { name: 'เปลี่ยนเสียง' }).click()
  const picker = page.getByRole('dialog', { name: 'เลือกเสียง' })
  await picker.getByRole('button', { name: /เสียงมิ้นท์/ }).click()
  await expect.poll(() => listened).toHaveLength(2)
  await shot(page, 'voice-picker')
  await picker.getByRole('button', { name: 'ใช้เสียงนี้' }).click()
  await expect(page.getByText('เสียงมิ้นท์')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await shot(page, 'voice-cast')
  await expect
    .poll(() => (saved as SavedStory | null)?.draft)
    .toMatchObject({
      cast: [{ voice: `voice.${id.replaceAll('-', '')}` }],
      scenes: [{ lines: [{ stage: { voice: { tone: 'sarcastic' } } }] }],
    })

  // Creators can also filter by country/accent & gender and pick a direct speaker (`speaker.<name>`)
  await page.getByRole('button', { name: 'เปลี่ยนเสียง' }).click()
  await picker
    .getByRole('group', { name: 'สำเนียงและประเทศ' })
    .getByRole('button', { name: 'ญี่ปุ่น' })
    .click()
  await picker.getByRole('group', { name: 'เพศเสียง' }).getByRole('button', { name: 'ชาย' }).click()
  await picker.getByRole('button', { name: /Haruto/ }).click()
  await expect.poll(() => listened).toHaveLength(3)
  expect(listened[2]).toMatchObject({ who: { voice: 'speaker.haruto' } })
  await picker.getByRole('button', { name: 'ใช้เสียงนี้' }).click()
  await expect(page.getByText('Haruto (ญี่ปุ่น)')).toBeVisible()
  await expect
    .poll(() => (saved as SavedStory | null)?.draft)
    .toMatchObject({
      cast: [{ voice: 'speaker.haruto' }],
    })
})
