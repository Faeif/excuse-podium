import {
  type ClipModels,
  type ClipOrder,
  clipName,
  type LibraryView,
  type OwnClip,
} from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { RED_CLIP } from './clip-fixture.ts'
import { SOLO_ID, serveSolo } from './solo-fixture.ts'

const ID = '88888888-8888-4888-8888-888888888888'
const SESSION = {
  user: { id: 'u1', name: 'Mint', email: 'mint@example.com' },
  session: { id: 's', userId: 'u1' },
}
const MODELS: ClipModels = [
  { id: 'quick', name: 'Mischief 1', coins: 23, seconds: 5, hasSound: false },
  { id: 'smooth', name: 'Grok Imagine Lite', coins: 72, seconds: 5, hasSound: true },
]

const serveClip = (page: Page, isThere = true) =>
  page.route('**/api/clips/*', (route) =>
    isThere
      ? route.fulfill({ body: RED_CLIP, contentType: 'video/webm' })
      : route.fulfill({ status: 404 }),
  )

/** A library that films what it is asked for, unless the wish says it breaks. */
async function filming(page: Page, clips: OwnClip[] = [], usedIn: string[] = []) {
  const orders: ClipOrder[] = []
  let kept = clips
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/my-stories', (route) => route.fulfill({ status: 503, json: {} }))
  await page.route('**/api/library', (route) => {
    const nothing = { pictures: [], moves: [], effects: [] }
    const view: LibraryView = { ...nothing, clips: kept, used: kept.length, limit: 20, styles: 0 }
    return route.fulfill({ json: view })
  })
  await page.route('**/api/library/film', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: MODELS })
    const order: ClipOrder = route.request().postDataJSON()
    orders.push(order)
    await new Promise((done) => setTimeout(done, 400))
    if (order.wish.includes('พัง')) return route.fulfill({ body: ' {"error":"INTERNAL_ERROR"}' })
    kept = [{ id: ID, name: order.name }]
    return route.fulfill({ body: `  {"id":"${ID}"}` })
  })
  await page.route(`**/api/library/clips/${ID}*`, (route) => {
    const isSure = route.request().url().includes('sure=1')
    if (usedIn.length > 0 && !isSure) return route.fulfill({ status: 409, json: { usedIn } })
    kept = []
    return route.fulfill({ status: 204 })
  })
  await serveClip(page)
  return orders
}

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/clip-${name}-${test.info().project.name}.png`,
    })
}

test('a clip is filmed from the place of the scene and plays before the line', async ({ page }) => {
  const orders = await filming(page)
  await page.goto('/create/new')
  await page.getByLabel('บทที่ 1', { exact: true }).fill('ใครอยู่ตรงนั้น')
  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  await page.getByRole('button', { name: 'กล้องและฉาก' }).click()
  await page.getByRole('button', { name: 'ถ่ายคลิปด้วย AI' }).click()
  const dialog = page.getByRole('dialog', { name: 'ถ่ายคลิปใหม่' })
  await dialog.getByLabel('เกิดอะไรขึ้นในคลิป').fill('ประตูพัง')
  await dialog.getByLabel('ชื่อคลิป').fill('ประตูผี')
  await dialog.getByRole('button', { name: 'ถ่ายเลย · 23 เหรียญ' }).click()
  await expect(dialog.getByRole('alert')).toContainText('ไม่คิดเหรียญ')
  await shot(page, 'dialog')

  await dialog.getByLabel('เกิดอะไรขึ้นในคลิป').fill('ประตูค่อยๆ เปิด')
  await dialog.getByRole('button', { name: /มีเสียง · 72/ }).click()
  await dialog.getByRole('button', { name: 'ถ่ายเลย · 72 เหรียญ' }).click()
  await expect(dialog.getByRole('status')).toContainText('กำลังถ่าย')
  await expect(dialog.getByLabel('ประตูผี')).toBeVisible()
  await shot(page, 'filmed')
  expect(orders.at(-1)).toMatchObject({ model: 'smooth', name: 'ประตูผี' })
  expect(orders.at(-1)?.place).toMatch(/^backdrop\./)
  await dialog.getByRole('button', { name: 'ใช้คลิปนี้' }).click()

  await expect(page.getByRole('button', { name: 'ประตูผี', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'เล่นบทนี้' }).click()
  await expect(page.locator('video')).toBeVisible()
  await expect(page.locator('video')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
})

/** The first line of a story has a clip and then a card in front of it. */
async function playClip(page: Page) {
  await serveSolo(page, SOLO_ID, undefined, (turn) => ({
    ...turn,
    beats: turn.beats.map((beat, at) =>
      at === 0 ? { ...beat, stage: { clip: clipName(ID), card: 'ตีสอง' } } : beat,
    ),
  }))
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
}
const card = (page: Page) => page.getByRole('button', { name: 'ตีสอง · ต่อไป' })

test('a player sees the clip, then the card, then the line', async ({ page }) => {
  await serveClip(page)
  await playClip(page)
  await expect(page.locator('video')).toBeVisible()
  await expect(page.locator('[data-line]')).toHaveCount(0)
  await shot(page, 'player')
  await expect(card(page)).toBeVisible()
  await expect(page.locator('video')).toHaveCount(0)
  const line = page.locator('[data-line]')
  // The card also goes on by itself, which a busy machine can get to first.
  await expect(async () => {
    if (await line.isVisible()) return
    await card(page).click({ timeout: 500 })
    await expect(line).toBeVisible({ timeout: 500 })
  }).toPass()
})

test('a clip can be skipped', async ({ page }) => {
  await serveClip(page)
  await playClip(page)
  await page.getByRole('button', { name: 'ข้ามคลิป' }).click()
  await expect(card(page)).toBeVisible()
})

test('a clip that is gone holds nobody up', async ({ page }) => {
  await serveClip(page, false)
  await playClip(page)
  await expect(card(page)).toBeVisible()
})

test('who asked for less motion goes straight to the card', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await serveClip(page)
  await playClip(page)
  await expect(card(page)).toBeVisible()
  await expect(page.locator('video')).toHaveCount(0)
})

test('a clip in the library is watched, and asked about before it is deleted', async ({ page }) => {
  await filming(page, [{ id: ID, name: 'ประตูผี' }], ['ห้องผี'])
  await page.goto('/library')
  await page.getByRole('button', { name: 'ดู ประตูผี' }).click()
  await expect(page.getByLabel('ประตูผี', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'ลบ ประตูผี' }).click()
  await page.getByRole('button', { name: 'ลบ', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('ห้องผี')
  await shot(page, 'library')
  await page.getByRole('button', { name: 'ลบ', exact: true }).click()
  await expect(page.getByText('ยังไม่มีคลิปของคุณ')).toBeVisible()
})
