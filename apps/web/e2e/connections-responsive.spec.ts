import type { Connections, CreatedStory, SavedStory } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { copyWrittenStory } from '../../../packages/scenarios/src/storyCopy.ts'

const ID = '55555555-5555-4555-8555-555555555555'
const SESSION = {
  user: { id: 'u1', name: 'Mint', email: 'mint@example.com' },
  session: { id: 's', userId: 'u1' },
}
const HELPER = {
  id: 'c1',
  name: 'Helper',
  site: 'ai.example',
  since: '2026-12-20T03:00:00.000Z',
  canEdit: true,
  last: null,
} satisfies Connections['apps'][number]
const lastAt = (isAtWork: boolean, id = ID) => ({
  at: new Date(Date.now() - 180_000).toISOString(),
  did: 'writing' as const,
  isAtWork,
  story: { id, title: 'เค้กที่หายไป' },
})
const ASKED = new URLSearchParams({
  client_id: 'app-1',
  redirect_uri: 'https://ai.example/callback',
  scope: 'stories:read stories:write offline_access',
  sig: 'signature',
})
// The server lists what it signed, and only that is sent back to it.
for (const name of [...ASKED.keys()]) ASKED.append('ba_param', name)

async function signedIn(page: Page, apps: Connections['apps'] = []) {
  let left = apps
  let coins: Connections['coins'] = { perDay: 0, used: 0 }
  const show = (now: Connections['apps']) => {
    left = now
  }
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/connections', (route) =>
    route.fulfill({
      json: {
        url: 'https://play.example/api/mcp',
        apps: left,
        edits: { used: 40, limit: 100 },
        coins,
      },
    }),
  )
  await page.route('**/api/connections/*', (route) => {
    if (route.request().url().endsWith('/coins'))
      coins = { perDay: route.request().postDataJSON().perDay, used: 21 }
    else left = []
    return route.fulfill({ status: 204 })
  })
  return show
}

async function fitsTheScreen(page: Page) {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(tooWide).toBeLessThanOrEqual(0)
}

test('an app is found in the settings and disconnected after asking once more', async ({ page }, {
  project,
}) => {
  await signedIn(page, [HELPER])
  await page.goto('/settings')
  await page.getByRole('link', { name: 'แอป AI ของฉัน' }).click()

  await expect(page.getByText('ai.example')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: /เดือนนี้/ })).toHaveAttribute(
    'aria-valuenow',
    '40',
  )
  await fitsTheScreen(page)
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/apps-${project.name}.png`,
      fullPage: true,
    })

  await page.getByRole('button', { name: 'ตัดการเชื่อมต่อ Helper' }).click()
  await expect(page.getByText('ai.example')).toBeVisible()
  await page.getByRole('button', { name: 'ตัดเลย' }).click()
  await expect(page.getByText('ยังไม่มีแอปที่เชื่อมต่อ')).toBeVisible()
})

test('apps spend no coins until their person says how many a day', async ({ page }, {
  project,
}) => {
  await signedIn(page, [
    { ...HELPER, last: { did: 'making', story: null, at: HELPER.since, isAtWork: false } },
  ])
  await page.goto('/settings?tab=agents')
  await expect(page.getByText('ล่าสุดทำภาพหรือคลิป')).toBeVisible()
  const coins = page.getByRole('region', { name: 'ให้แอป AI ใช้เหรียญทำภาพและคลิป' })
  await expect(coins.getByRole('button', { name: 'ไม่ให้ใช้' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(coins.getByRole('progressbar')).toHaveCount(0)
  await coins.getByRole('button', { name: '150 เหรียญ' }).click()
  await expect(coins.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '21')
  await expect(coins.getByRole('button', { name: '150 เหรียญ' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await coins.scrollIntoViewIfNeeded()
  await fitsTheScreen(page)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/app-coins-${project.name}.png` })
})

test('an app that was just allowed in shows up by itself, and then what it does', async ({ page }, {
  project,
}) => {
  const show = await signedIn(page)
  await page.goto('/settings?tab=agents')
  await expect(page.getByText('ยังไม่มีแอปที่เชื่อมต่อ')).toBeVisible()
  const claude = { ...HELPER, id: 'c2', name: 'Claude', site: 'claude.ai' }
  show([claude])
  await expect(page.getByText('ยังไม่เคยใช้')).toBeVisible({ timeout: 15_000 })
  show([{ ...claude, last: lastAt(true) }])
  await expect(page.getByText('กำลังทำงาน')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(/ล่าสุดแก้เรื่อง เค้กที่หายไป · 3 นาที/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'เปิดดูเรื่องนี้' })).toHaveAttribute(
    'href',
    `/create/${ID}`,
  )
  await fitsTheScreen(page)
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/app-new-${project.name}.png`,
      fullPage: true,
    })
})

test('the way to connect fits the app somebody has', async ({ page }) => {
  await signedIn(page)
  await page.goto('/settings?tab=agents')
  await expect(page.getByText('https://play.example/api/mcp')).toBeVisible()
  await page.getByRole('button', { name: 'Claude Code' }).click()
  await expect(page.getByText(/^claude mcp add .*https:\/\/play\.example\/api\/mcp$/)).toBeVisible()
  await fitsTheScreen(page)
})

test('an app only gets what its person agrees to', async ({ page }, { project }) => {
  await signedIn(page)
  await page.route('**/api/auth/oauth2/public-client*', (route) =>
    route.fulfill({ json: { client_id: 'app-1', client_name: 'Helper' } }),
  )
  let answered: Record<string, unknown> = {}
  await page.route('**/api/auth/oauth2/consent', (route) => {
    answered = route.request().postDataJSON()
    return route.fulfill({ json: { redirect: true, url: '/settings?tab=about' } })
  })
  await page.goto(`/connect?${ASKED}`)
  await expect(page.getByRole('heading', { name: /Helper/ })).toBeVisible()
  await expect(page.getByText(/ai\.example/)).toBeVisible()
  await fitsTheScreen(page)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/connect-${project.name}.png` })

  await page.getByRole('switch', { name: /แก้เรื่องได้ด้วย/ }).uncheck()
  await page.getByRole('button', { name: 'อนุญาต', exact: true }).click()
  await expect(page).toHaveURL(/tab=about/)
  expect(answered).toMatchObject({ accept: true, scope: 'stories:read offline_access' })
  expect(answered.oauth_query).toContain('client_id=app-1')
})

test('signing in for an app leads on to its question, not to the episodes', async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }))
  await page.route('**/api/auth/sign-in/email', (route) =>
    route.fulfill({ json: { redirect: true, url: `/connect?${ASKED}` } }),
  )
  await page.goto(`/login?${ASKED}`)
  await page.getByLabel('อีเมล').fill('mint@example.com')
  await page.getByLabel('รหัสผ่าน').fill('long enough')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/connect\?/)
})

test('an open studio shows what an app changed, and undo brings the old text back', async ({
  page,
}, { project }) => {
  const show = await signedIn(page, [HELPER])
  const draft = copyWrittenStory('classroom-r301', 'th') as CreatedStory
  let saved: SavedStory = { id: ID, slug: ID, draft, finished: false, version: null }
  let revision = 1
  await page.route(`**/api/my-stories/${ID}`, (route) => {
    const headers = { ETag: `W/"${revision}"` }
    const request = route.request()
    if (request.method() === 'PUT') {
      if (request.headers()['if-match'] !== headers.ETag)
        return route.fulfill({ status: 412, json: {} })
      saved = { ...saved, draft: request.postDataJSON() }
      revision += 1
      return route.fulfill({ json: saved, headers: { ETag: `W/"${revision}"` } })
    }
    if (request.headers()['if-none-match'] === headers.ETag) return route.fulfill({ status: 304 })
    return route.fulfill({ json: saved, headers })
  })
  await page.goto(`/create/${ID}`)
  await expect(page.getByRole('heading', { name: draft.title })).toBeVisible()
  show([{ ...HELPER, last: lastAt(true) }])
  await expect(page.getByRole('link', { name: 'Helper กำลังแก้เรื่องนี้' })).toBeVisible({
    timeout: 15_000,
  })
  await fitsTheScreen(page)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/app-studio-${project.name}.png` })

  saved = { ...saved, draft: { ...draft, title: 'ชื่อที่แอปตั้งให้' } }
  revision += 1
  await expect(page.getByRole('heading', { name: 'ชื่อที่แอปตั้งให้' })).toBeVisible()
  await expect(page.getByText('อัปเดตจากที่อื่นแล้ว')).toBeVisible()

  await page.getByRole('button', { name: 'ย้อนกลับ' }).click()
  await expect(page.getByRole('heading', { name: draft.title })).toBeVisible()
  await expect.poll(() => saved.draft.title).toBe(draft.title)
})
