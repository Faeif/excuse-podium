import { CreatedStory, SoloTurnRequest } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { createdSoloStory, loadSoloRules } from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'

const SLUG = '33333333-3333-4333-8333-333333333333'
const ID = '44444444-4444-4444-8444-444444444444'

const story = CreatedStory.parse({
  locale: 'th',
  title: 'เค้กวันเกิดแม่หายไป',
  tagline: 'แมวเป็นพยานคนเดียว',
  cast: [
    { id: 'mum', name: 'แม่', portrait: 'character.market-auntie', about: 'ดุแต่ใจอ่อนเรื่องแมว' },
    { id: 'cat', name: 'ส้ม', portrait: 'avatar.x1-cat', about: 'เห็นหมดทุกอย่าง' },
  ],
  meters: [
    { id: 'love', label: 'ความรักของแม่', start: 0, goal: 3 },
    { id: 'doubt', label: 'ความสงสัย', start: 0, goal: 5 },
    { id: 'cat-love', label: 'ใจแมว', start: 0, goal: 5 },
  ],
  scenes: [
    {
      id: 'kitchen',
      name: 'ห้องครัว',
      backdrop: 'backdrop.dorm-kitchen',
      lines: [{ who: 'mum', say: 'เค้กแม่หายไปไหน' }],
      after: {
        kind: 'ask',
        prompt: 'จะตอบแม่ว่าอะไร',
        options: [
          { id: 'cat-did-it', label: 'แมวกิน', change: { love: 3 }, next: 'finish' },
          { id: 'sorry', label: 'ขอโทษครับ', change: { love: -3 }, next: 'finish' },
        ],
        say: { to: 'mum', believed: { next: 'finish' }, doubted: { next: 'finish' } },
      },
    },
  ],
  endings: [
    {
      id: 'forgiven',
      title: 'แม่ให้อภัย',
      text: 'แม่หัวเราะ',
      tone: 'good',
      when: { meters: [{ id: 'love', min: 3 }] },
    },
    { id: 'dishes', title: 'ล้างจานหนึ่งเดือน', text: 'แม่ไม่เชื่อ', tone: 'bad' },
  ],
})

async function serve(page: Page, told = story) {
  const starts: unknown[] = []
  await page.route(`**/api/shared-stories/${SLUG}`, (route) =>
    route.fulfill({
      json: {
        slug: SLUG,
        locale: 'th',
        title: story.title,
        tagline: story.tagline,
        backdrop: 'backdrop.dorm-kitchen',
        cast: story.cast,
        artists: ['ป้าวาด'],
        endings: 2,
        party: true,
        remix: true,
        basedOn: { slug: ID, title: 'เรื่องต้นฉบับ' },
      },
    }),
  )
  await page.route(`**/api/my-stories/${ID}`, (route) =>
    route.fulfill({
      json: { id: ID, slug: SLUG, draft: story, finished: false, version: null },
    }),
  )
  await page.route(`**/api/solo/${SLUG}`, async (route) => {
    const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
    if (move.kind === 'start') starts.push(move)
    const turn = await playSoloTurn(createdSoloStory(told), move, loadSoloRules(), async () => null)
    const next = turn.next.kind === 'ending' ? { ...turn.next, canRemix: true } : turn.next
    return route.fulfill({ json: { ...turn, next } })
  })
  return starts
}

const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test('a shared story opens, plays to its own ending and remembers it', async ({ page }) => {
  await serve(page)
  await page.goto(`/s/${SLUG}`)
  await expect(page.getByRole('heading', { name: story.title })).toBeVisible()
  await expect(page.getByText('เรื่องนี้จบได้ 2 แบบ')).toBeVisible()
  await expect(page.getByText('ภาพโดย ป้าวาด')).toBeVisible()
  const remix = page.getByRole('link', { name: 'แก้เรื่องนี้เป็นของฉัน' })
  await expect(remix).toHaveAttribute('href', `/create/new?from=${SLUG}`)
  await expect(page.getByRole('link', { name: /เรื่องต้นฉบับ/ })).toHaveAttribute('href', `/s/${ID}`)
  expect(await fits(page)).toBe(true)

  await page.getByRole('link', { name: 'เล่นคนเดียว' }).click()
  await expect(page.getByRole('progressbar', { name: 'ใจแมว' })).toBeVisible()
  await expect(page.getByText('คำโบนัส:')).toHaveCount(0)
  expect(await fits(page)).toBe(true)
  await page.getByRole('button', { name: 'แมวกิน' }).click()
  await expect(page.getByRole('heading', { name: 'แม่ให้อภัย' })).toBeVisible()
  await expect(page.getByText('เจอฉากจบแล้ว 1/2')).toBeVisible()
  await expect(remix).toBeVisible()
  await page.getByRole('link', { name: 'ดูฉากจบทั้งหมด' }).click()
  await expect(page).toHaveURL(new RegExp(`/s/${SLUG}$`))
})

test('a creator plays the draft and goes back to editing it', async ({ page }) => {
  const starts = await serve(page)
  await page.goto(`/create/${ID}/play`)
  await page.getByRole('button', { name: 'ขอโทษครับ' }).click()
  await expect(page.getByRole('heading', { name: 'ล้างจานหนึ่งเดือน' })).toBeVisible()
  expect(starts).toContainEqual({ kind: 'start', draft: true })
  await expect(page.getByRole('link', { name: 'กลับไปแก้เรื่อง' })).toHaveAttribute(
    'href',
    `/create/${ID}`,
  )
  expect(await page.evaluate((slug) => localStorage.getItem(`ep.solo.v1.${slug}`), SLUG)).toBeNull()
})

test('a link that leads nowhere says so', async ({ page }) => {
  await page.route('**/api/shared-stories/*', (route) => route.fulfill({ status: 404, json: {} }))
  await page.goto(`/s/${SLUG}`)
  await expect(page.getByRole('heading').first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'เล่นคนเดียว' })).toHaveCount(0)
})

test('the same story opens a room for friends', async ({ page }) => {
  await serve(page)
  await page.goto(`/s/${SLUG}?lang=th`)
  await expect(page.getByRole('link', { name: 'เล่นกับเพื่อน' })).toHaveAttribute(
    'href',
    `/room/new/setup?stage=${SLUG}`,
  )
})

test('the stage does what the creator chose for a line', async ({ page }) => {
  const [kitchen] = story.scenes
  if (!kitchen) throw new Error('the story has no scene')
  const stage = { card: 'สามชั่วโมงก่อน', mood: 'night' as const, effects: [{ id: 'bang' as const }] }
  const lines = [
    { who: 'mum', say: 'เค้กแม่หายไปไหน', stage },
    { who: 'cat', say: 'เมี้ยว' },
  ]
  await serve(page, { ...story, scenes: [{ ...kitchen, lines }] })
  await page.goto(`/stories/${SLUG}/play?lang=th`)
  const card = page.getByRole('button', { name: /สามชั่วโมงก่อน/ })
  await expect(card).toBeVisible()
  await expect(page.locator('[data-line]')).toHaveCount(0)
  await card.click()
  await expect(page.locator('[data-line]')).toContainText('เค้กแม่หายไปไหน')
  await expect(page.locator('[data-stage="front"]').getByText('!')).toHaveCount(1)
  await expect(page.locator('[data-mood="night"]')).toBeVisible()
  await page.getByRole('button', { name: 'ต่อไป' }).click()
  await expect(page.locator('[data-line]')).toContainText('เมี้ยว')
  await expect(page.locator('[data-mood="night"]')).toBeVisible()
})
