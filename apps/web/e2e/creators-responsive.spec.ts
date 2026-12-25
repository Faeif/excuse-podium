import type { CreatorPage, ListedStory, StoryStanding } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import {
  CATALOG_SEASON_METADATA,
  getCatalogEpisodeById,
  listCatalogSummaries,
  toPublicCatalogEpisode,
} from '../../../packages/scenarios/src/catalog.ts'
import { loadPenNames } from '../../../packages/scenarios/src/penNames.ts'

const CREATOR = '88888888-8888-4888-8888-888888888888'
const slugAt = (index: number) => `77777777-7777-4777-8777-${String(index).padStart(12, '0')}`
const SLUG = slugAt(0)
const SESSION = {
  session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00.000Z', token: 't' },
  user: { id: 'u', name: 'Somchai Realname', email: 'fan@example.com' },
}

const listed = (index: number): ListedStory => ({
  slug: slugAt(index),
  locale: 'th',
  title: `เค้กวันเกิดแม่หายไปตอนที่ ${index + 1}`,
  tagline: 'แมวเป็นพยานคนเดียว',
  backdrop: 'backdrop.dorm-kitchen',
  mood: 'laugh',
  minutes: 3,
  pose: 'neutral',
  portrait: 'character.market-auntie',
  adult: false,
  party: true,
  plays: 9,
  genre: 's08-family-squad',
  creator: { id: CREATOR, name: 'แมวส้มเล่าเรื่อง', face: 'avatar.x1-cat', frame: 'drama' },
  hearts: 4,
})

const items = listCatalogSummaries({})
async function serveCatalog(page: Page) {
  await page.route('**/api/catalog', (route) =>
    route.fulfill({
      json: { total: items.length, seasons: [...CATALOG_SEASON_METADATA], items },
    }),
  )
  await page.route('**/api/catalog/*', (route) => {
    const episode = getCatalogEpisodeById(
      new URL(route.request().url()).pathname.split('/')[3] ?? '',
    )
    return episode
      ? route.fulfill({ json: toPublicCatalogEpisode(episode) })
      : route.fulfill({ status: 404, json: {} })
  })
}

const page0: CreatorPage = {
  id: CREATOR,
  name: 'แมวส้มเล่าเรื่อง',
  face: 'avatar.x1-cat',
  greeting: 'มาแถกับแมวส้มไหม',
  about: 'เขียนเรื่องตอนตีสาม',
  home: 'backdrop.temple-fair',
  frame: 'drama',
  pinned: slugAt(1),
  followers: 7,
  plays: 120,
  hearts: 31,
  isFollowing: false,
  isMine: false,
  gift: 20,
  stories: [listed(0), listed(1), listed(2)],
}

const standing: StoryStanding = {
  creator: {
    id: CREATOR,
    name: page0.name,
    face: page0.face,
    greeting: page0.greeting,
    frame: page0.frame,
    followers: 7,
  },
  hearts: 4,
  isHearted: false,
  isFollowing: false,
  isMine: false,
  gift: 20,
}

async function serve(page: Page, { signedIn = true, isMine = false } = {}) {
  const sent: string[] = []
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ json: signedIn ? SESSION : null }),
  )
  await page.route('**/api/listed-stories**', (route) =>
    route.fulfill({ json: { stories: [listed(0), listed(1)], next: null } }),
  )
  await page.route('**/api/creators?**', (route) =>
    route.fulfill({
      json: [
        {
          id: CREATOR,
          name: page0.name,
          face: page0.face,
          frame: page0.frame,
          stories: 3,
          followers: 7,
        },
      ],
    }),
  )
  await page.route(`**/api/creators/${CREATOR}**`, (route) =>
    route.fulfill({ json: { ...page0, isMine } }),
  )
  await page.route(`**/api/creators/${CREATOR}/*`, (route) => {
    const request = route.request()
    const what = new URL(request.url()).pathname.split('/').at(-1)
    sent.push(`${request.method()} ${what} ${request.headers()['x-idempotency-key'] ?? ''}`.trim())
    return what === 'gift'
      ? route.fulfill({ json: { paidBalance: 80 } })
      : route.fulfill({ status: 204 })
  })
  await page.route(`**/api/shared-stories/${SLUG}`, (route) =>
    route.fulfill({
      json: {
        slug: SLUG,
        locale: 'th',
        title: 'เค้กวันเกิดแม่หายไป',
        tagline: 'แมวเป็นพยานคนเดียว',
        synopsis: 'แม่กลับมาแล้วเค้กเหลือแต่กล่อง\nคุณมีเวลาไม่นาน',
        mood: 'heat',
        minutes: 3,
        portrait: 'character.market-auntie',
        pose: 'neutral',
        backdrop: 'backdrop.dorm-kitchen',
        cast: [{ id: 'mum', name: 'แม่', portrait: 'character.market-auntie', about: 'ดุ' }],
        endings: 2,
        party: false,
        remix: true,
        adult: false,
        artists: [],
      },
    }),
  )
  await page.route(`**/api/shared-stories/${SLUG}/standing`, (route) =>
    route.fulfill({ json: standing }),
  )
  await page.route(`**/api/shared-stories/${SLUG}/heart`, (route) => {
    sent.push(`${route.request().method()} heart`)
    return route.fulfill({ status: 204 })
  })
  return sent
}

const shot = (page: Page, name: string) =>
  process.env.SHOT_DIR &&
  page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${test.info().project.name}.png` })
const fitsTheScreen = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)

test('a story says who made it, and a player likes it, follows and gives a present', async ({
  page,
}) => {
  const sent = await serve(page)
  await page.goto(`/s/${SLUG}?lang=th`)
  const bar = page.getByRole('region', { name: 'สร้างโดย' })
  await bar.getByRole('button', { name: 'ถูกใจ 4' }).click()
  await expect(bar.getByRole('button', { name: 'ถูกใจ 5' })).toHaveAttribute('aria-pressed', 'true')
  await bar.getByRole('button', { name: 'ติดตาม', exact: true }).click()
  await expect(bar.getByRole('button', { name: 'ติดตามแล้ว' })).toBeVisible()
  await bar.getByRole('button', { name: /เลี้ยงชานม · 20/ }).click()
  expect(sent.filter((line) => line.includes('gift'))).toHaveLength(0)
  await bar.getByRole('button', { name: /ยืนยัน/ }).click()
  await expect(bar.getByRole('status')).toContainText('ขอบคุณ')
  expect(sent.slice(0, 2)).toEqual(['PUT heart', 'PUT follow'])
  expect(sent[2]).toMatch(/^POST gift [0-9a-f-]{36}$/)
  await shot(page, 'made-credits')
  await fitsTheScreen(page)
  await bar.getByRole('link', { name: /แมวส้มเล่าเรื่อง/ }).click()
  await expect(page).toHaveURL(new RegExp(`/c/${CREATOR}`))
})

test('somebody without an account is asked to sign in before liking', async ({ page }) => {
  const sent = await serve(page, { signedIn: false })
  await page.goto(`/s/${SLUG}?lang=th`)
  await page.getByRole('button', { name: 'ถูกใจ 4' }).click()
  await expect(page).toHaveURL(/\/login\?next=%2Fs%2F/)
  expect(sent).toHaveLength(0)
})

test('a creator page greets, shows the pinned story first, and counts a new follower', async ({
  page,
}) => {
  await serve(page)
  await page.goto(`/c/${CREATOR}?lang=th`)
  await expect(page.getByRole('heading', { name: page0.name, level: 1 })).toBeVisible()
  await expect(page.getByText(page0.greeting)).toBeVisible()
  const works = page.getByRole('region', { name: '3 เรื่อง' }).getByRole('listitem')
  await expect(works.first()).toContainText('ตอนที่ 2')
  await page.getByRole('button', { name: 'ติดตาม', exact: true }).click()
  await expect(page.getByText('8', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'แก้หน้าของฉัน' })).toHaveCount(0)
  await shot(page, 'creator')
  await fitsTheScreen(page)
})

test('a creator changes their own page', async ({ page }) => {
  await serve(page, { isMine: true })
  let saved: unknown
  await page.route('**/api/creator', (route) => {
    saved = route.request().postDataJSON()
    return route.fulfill({ json: { ...(saved as object), id: CREATOR } })
  })
  await page.goto(`/c/${CREATOR}?lang=th`)
  await expect(page.getByRole('button', { name: /เลี้ยงชานม/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'แก้หน้าของฉัน' }).click()
  const name = page.getByLabel('นามปากกา')
  await name.fill('ป้าข้างบ้าน')
  const box = await name.boundingBox()
  expect((box?.x ?? 0) + (box?.width ?? 9999)).toBeLessThan(page.viewportSize()?.width ?? 0)
  await page.getByLabel('แนะนำตัวสั้นๆ').fill('แมวเป็นบรรณาธิการ')
  await page.getByRole('button', { name: 'เขียว' }).click()
  await page.getByRole('radio', { name: 'งานวัด', exact: true }).check()
  await shot(page, 'creator-form')
  await fitsTheScreen(page)
  await page.getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.getByRole('heading', { name: 'ป้าข้างบ้าน', level: 1 })).toBeVisible()
  expect(saved).toMatchObject({ name: 'ป้าข้างบ้าน', face: page0.face, pinned: page0.pinned })
  expect(saved).toMatchObject({
    about: 'แมวเป็นบรรณาธิการ',
    frame: 'saved',
    home: 'backdrop.temple-fair',
  })
  await expect(page.getByText('แมวเป็นบรรณาธิการ')).toBeVisible()
})

test('a pen name of the team has a page like anybody, says whose it is, and takes no presents', async ({
  page,
}) => {
  const sent = await serve(page)
  await serveCatalog(page)
  const pen = loadPenNames().toSorted((a, b) => b.stories.length - a.stories.length)[0]
  const story = items.find(({ id }) => pen?.stories.includes(id))
  if (!pen || !story) throw new Error('no pen name with a story')
  const by = { id: pen.id, name: pen.nameTh, face: pen.face, greeting: pen.greetingTh }
  await page.route('**/api/catalog/*/standing**', (route) =>
    route.fulfill({
      json: { ...standing, creator: { ...by, followers: 0 }, hearts: 0, gift: null },
    }),
  )
  await page.route('**/api/catalog/*/heart', (route) => {
    sent.push(`${route.request().method()} heart`)
    return route.fulfill({ status: 204 })
  })
  const totals = { pinned: null, followers: 0, plays: 3, hearts: 1, gift: null, stories: [] }
  await page.route(`**/api/creators/${pen.id}?**`, (route) =>
    route.fulfill({ json: { ...by, ...totals, isFollowing: false, isMine: false } }),
  )
  await page.route(`**/api/creators/${pen.id}/follow`, (route) => route.fulfill({ status: 204 }))

  await page.goto(`/episodes?lang=th&q=${encodeURIComponent(pen.nameTh)}`)
  await expect(page.getByText(`โดย ${pen.nameTh} ✓`).first()).toBeVisible()
  await shot(page, 'by-cards')
  await page.goto(`/stories/${story.id}?lang=th`)
  const bar = page.getByRole('region', { name: 'สร้างโดย' })
  await expect(bar.getByText('สร้างโดย ทีมงาน ✓')).toBeVisible()
  await expect(bar.getByRole('button', { name: /เลี้ยงชานม/ })).toHaveCount(0)
  await bar.getByRole('button', { name: 'ถูกใจ 0' }).click()
  await expect(bar.getByRole('button', { name: 'ถูกใจ 1' })).toBeVisible()
  expect(sent).toEqual(['PUT heart'])
  await shot(page, 'pen-story')
  await fitsTheScreen(page)

  await bar.getByRole('link', { name: new RegExp(pen.nameTh) }).click()
  await expect(page.getByRole('heading', { name: pen.nameTh, level: 1 })).toBeVisible()
  await expect(page.getByText('นามปากกาของทีมงาน ✓')).toBeVisible()
  const works = page.getByRole('region', { name: `${pen.stories.length} เรื่อง` })
  await expect(works.getByRole('listitem')).toHaveCount(pen.stories.length)
  await expect(page.getByRole('button', { name: /เลี้ยงชานม/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'ติดตาม', exact: true }).click()
  await expect(page.getByRole('button', { name: 'ติดตามแล้ว' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await shot(page, 'pen-name')
  await fitsTheScreen(page)
})

test('a story without a pen name says so, and the first like is asked for', async ({ page }) => {
  await serve(page)
  await page.route(`**/api/shared-stories/${SLUG}/standing`, (route) =>
    route.fulfill({ json: { ...standing, creator: null, hearts: 0 } }),
  )
  await page.goto(`/s/${SLUG}?lang=th`)
  const bar = page.getByRole('region', { name: 'สร้างโดย' })
  await expect(bar.getByText('คนสร้างยังไม่ได้ตั้งนามปากกา')).toBeVisible()
  await expect(bar.getByText('ถูกใจเป็นคนแรก')).toBeVisible()
})

test('my episodes say who can find them and how they do', async ({ page }) => {
  await serve(page)
  const card = (index: number, listing: string, version: number | null) => ({
    id: slugAt(index),
    slug: slugAt(index),
    title: `เค้กวันเกิดแม่หายไปตอนที่ ${index}`,
    backdrop: 'backdrop.dorm-kitchen',
    finished: true,
    version,
    updatedAt: '2026-12-24T00:00:00.000Z',
    plays: 12,
    hearts: 3,
    listing,
  })
  await page.route('**/api/my-stories', (route) =>
    route.fulfill({ json: [card(1, 'listed', 1), card(2, 'link', 1), card(3, 'link', null)] }),
  )
  await page.route('**/api/episodes', (route) =>
    route.fulfill({ json: { episodes: [], history: [], endings: [] } }),
  )
  await page.goto('/episodes/mine?lang=th')
  const rows = page.getByRole('region', { name: 'เรื่องของฉัน' }).getByRole('listitem')
  await expect(rows.nth(0)).toContainText('อยู่บนหน้ารวม')
  await expect(rows.nth(0)).toContainText('เล่นแล้ว 12 ครั้ง · ♥ 3')
  await expect(rows.nth(1)).toContainText('คนมีลิงก์เล่นได้')
  await expect(rows.nth(2)).toContainText('ฉบับร่าง')
  await expect(rows.nth(2)).not.toContainText('เล่นแล้ว')
  await expect(rows.nth(0).getByRole('button', { name: 'แชร์ลิงก์' })).toBeVisible()
  await expect(rows.nth(2).getByRole('button', { name: 'แชร์ลิงก์' })).toHaveCount(0)
  await shot(page, 'mine')
  await fitsTheScreen(page)
})

test('one story at a time over the whole screen, and answering opens it', async ({ page }) => {
  await serveCatalog(page)
  await page.goto('/swipe?lang=th')
  const slides = page.getByRole('article')
  await expect(slides.first().getByRole('link', { name: 'ตอบเลย →' })).toBeInViewport()
  await expect(slides.nth(1).getByRole('heading')).not.toBeInViewport()
  await page.waitForTimeout(700)
  await shot(page, 'swipe')
  await slides.nth(1).evaluate((slide) => slide.scrollIntoView())
  const next = slides.nth(1).getByRole('link', { name: 'ตอบเลย →' })
  await expect(next).toBeInViewport()
  await fitsTheScreen(page)
  await next.click()
  await expect(page).toHaveURL(/\/stories\/.+\/play/)
})

test('the episodes page shows who to follow, and a story page more of its kind', async ({
  page,
}) => {
  await serve(page)
  await serveCatalog(page)
  await page.route('**/api/popular-stories', (route) =>
    route.fulfill({ json: items.slice(0, 5).map(({ id }) => ({ id, plays: 9 })) }),
  )
  await page.goto('/episodes?lang=th')
  const creators = page.getByRole('region', { name: 'คนสร้างที่น่าติดตาม' })
  await expect(creators.getByRole('link', { name: /แมวส้มเล่าเรื่อง/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'จากคนที่คุณติดตาม' })).toBeVisible()
  const popular = page.getByRole('region', { name: 'คนเล่นเยอะช่วงนี้' })
  await expect(popular.getByRole('listitem')).toHaveCount(5)
  await popular.getByRole('link').first().scrollIntoViewIfNeeded()
  await shot(page, 'popular')
  await fitsTheScreen(page)
  await popular.getByRole('link').first().click()
  await expect(page.getByRole('region', { name: 'คุณอาจชอบ' })).toBeVisible()
  await page.evaluate(() => scrollTo(0, 0))
  await shot(page, 'story')
  await fitsTheScreen(page)
})
