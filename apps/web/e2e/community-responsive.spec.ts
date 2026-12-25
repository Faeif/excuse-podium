import { CreatedStory, type ListedStory } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'

const slugAt = (index: number) => `77777777-7777-4777-8777-${String(index).padStart(12, '0')}`
const SLUG = slugAt(0)
const CREATOR = '88888888-8888-4888-8888-888888888888'

const listed = (index: number, more: Partial<ListedStory> = {}): ListedStory => ({
  slug: slugAt(index),
  locale: 'th',
  title: `เค้กวันเกิดแม่หายไปตอนที่ ${index + 1}`,
  tagline: 'แมวเป็นพยานคนเดียว',
  backdrop: 'backdrop.dorm-kitchen',
  mood: 'laugh',
  minutes: 3,
  pose: 'neutral',
  portrait: index % 2 ? 'avatar.x1-cat' : 'character.market-auntie',
  adult: false,
  party: true,
  genre: null,
  creator: { id: CREATOR, name: 'แมวส้มเล่าเรื่อง', face: 'avatar.x1-cat', frame: 'marquee' },
  hearts: index,
  plays: index * 3,
  ...more,
})

const story = CreatedStory.parse({
  locale: 'th',
  title: 'เค้กวันเกิดแม่หายไป',
  tagline: 'แมวเป็นพยานคนเดียว',
  cast: [{ id: 'mum', name: 'แม่', portrait: 'character.market-auntie', about: 'ดุแต่ใจอ่อน' }],
  meters: [],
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
          { id: 'cat', label: 'แมวกิน', next: 'finish' },
          { id: 'me', label: 'หนูเอง', next: 'finish' },
        ],
      },
    },
  ],
  endings: [{ id: 'end', title: 'ล้างจาน', text: 'ทั้งเดือน', tone: 'bad' }],
})

const shot = (page: Page, name: string) =>
  process.env.SHOT_DIR &&
  page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${test.info().project.name}.png` })
const fitsTheScreen = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)

test('stories of players are on the episode page and all together on their own', async ({
  page,
}) => {
  await page.route('**/api/listed-stories**', (route) => {
    const after = new URL(route.request().url()).searchParams.get('after')
    const stories = after
      ? [listed(24)]
      : Array.from({ length: 24 }, (_, index) => listed(index, { adult: index === 1 }))
    return route.fulfill({ json: { stories, next: after ? null : `next_${slugAt(23)}` } })
  })
  await page.goto('/episodes?lang=th')
  const shelf = page.getByRole('region', { name: 'เรื่องจากผู้เล่น' })
  await expect(shelf.getByRole('listitem')).toHaveCount(12)
  await shelf.scrollIntoViewIfNeeded()
  await shot(page, 'made-shelf')
  await fitsTheScreen(page)
  await shelf.getByRole('link', { name: 'ดูทั้งหมด' }).click()
  await expect(page).toHaveURL(/\/community/)
  const cards = page.getByRole('main').getByRole('link', { name: /ตอนที่/ })
  await expect(cards).toHaveCount(24)
  await expect(cards.nth(1)).toContainText('18+')
  await shot(page, 'community')
  await cards.nth(23).scrollIntoViewIfNeeded()
  await expect(cards).toHaveCount(25)
  await expect(page.getByRole('button', { name: 'ดูเพิ่ม' })).toHaveCount(0)
  await fitsTheScreen(page)
})

test('the episode page has no empty shelf when nothing is listed', async ({ page }) => {
  await page.route('**/api/listed-stories**', (route) =>
    route.fulfill({ json: { stories: [], next: null } }),
  )
  const asked = page.waitForResponse('**/api/listed-stories**')
  await page.goto('/episodes?lang=th')
  await asked
  await expect(page.getByRole('heading', { name: 'เรื่องจากผู้เล่น' })).toHaveCount(0)
  await page.goto('/community?lang=th')
  await expect(page.getByRole('status')).toContainText('เป็นคนแรกได้เลย')
})

test('a player reports a story', async ({ page }) => {
  let sent: unknown
  await page.route(`**/api/shared-stories/${SLUG}`, (route) =>
    route.fulfill({
      json: {
        slug: SLUG,
        locale: 'th',
        title: story.title,
        tagline: story.tagline,
        synopsis: '',
        mood: null,
        minutes: 3,
        portrait: 'character.market-auntie',
        pose: 'neutral',
        backdrop: 'backdrop.dorm-kitchen',
        cast: [{ id: 'mum', name: 'แม่', portrait: 'character.market-auntie', about: 'ดุ' }],
        endings: 1,
        party: true,
        remix: false,
        adult: false,
        artists: [],
      },
    }),
  )
  await page.route(`**/api/shared-stories/${SLUG}/report`, (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 204 })
  })
  await page.goto(`/s/${SLUG}?lang=th`)
  await page.getByRole('button', { name: 'รายงานเรื่องนี้' }).click()
  const dialog = page.getByRole('dialog', { name: 'รายงานเรื่องนี้' })
  await expect(dialog.getByRole('button', { name: 'ส่งรายงาน' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'พูดถึงคนจริง' }).click()
  await dialog.getByLabel('เล่าเพิ่มได้').fill('ชื่อครู\nผม')
  await shot(page, 'report')
  await dialog.getByRole('button', { name: 'ส่งรายงาน' }).click()
  await expect(dialog.getByRole('status')).toContainText('ได้รับแล้ว')
  expect(sent).toEqual({ kind: 'realPerson', note: 'ชื่อครู ผม' })
})

test('a reviewer reads a story and decides', async ({ page }) => {
  const waiting = {
    slug: SLUG,
    version: 3,
    state: 'waiting',
    story,
    reports: [{ kind: 'violent', note: 'น่ากลัวไป' }],
  }
  const decisions: unknown[] = []
  await page.route('**/api/story-reviews', (route) =>
    route.fulfill({ json: decisions.length > 0 ? [] : [waiting] }),
  )
  await page.route(`**/api/story-reviews/${SLUG}`, (route) => {
    decisions.push(route.request().postDataJSON())
    return route.fulfill({ status: 204 })
  })
  await page.goto('/review?lang=th')
  await expect(page.getByText('น่ากลัวไป')).toBeVisible()
  await page.getByText('อ่านบททั้งหมด').click()
  await expect(page.getByText('เค้กแม่หายไปไหน')).toBeVisible()
  await shot(page, 'review')
  await fitsTheScreen(page)
  await page.getByLabel('เหตุผล').fill('รุนแรงไปหน่อย')
  await page.getByRole('button', { name: 'ไม่ให้ขึ้น' }).click()
  await expect(page.getByRole('status')).toContainText('ไม่มีเรื่องรออยู่')
  expect(decisions).toEqual([{ version: 3, decision: 'refuse', reason: 'รุนแรงไปหน่อย' }])
})

test('nobody else finds the page for reviewers', async ({ page }) => {
  await page.route('**/api/story-reviews', (route) =>
    route.fulfill({ status: 404, json: { error: 'NOT_FOUND' } }),
  )
  await page.goto('/review?lang=th')
  await expect(page.getByRole('heading', { name: 'เรื่องที่รอตรวจ' })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
})
