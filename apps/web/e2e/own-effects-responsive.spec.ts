import { type KeptEffect, type LibraryView, NewEffect } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { SOLO_ID, serveSolo } from './solo-fixture.ts'

const FILL = `function draw(ctx, { width, height, knobs, taps }) {
  ctx.fillStyle = taps.length > 0 ? 'blue' : knobs.isRed > 0 ? 'red' : 'lime'
  ctx.fillRect(0, 0, width, height * 0.3)
}`
const KNOBS = [{ id: 'isRed', label: 'แดง', min: 0, max: 20, value: 20 }]

/** The colour a player sees at one point of the page. */
async function colourAt(page: Page, x: number, y: number): Promise<string> {
  const shot = await page.screenshot({ clip: { x, y, width: 1, height: 1 } })
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    const pen = canvas.getContext('2d')
    pen?.drawImage(image, 0, 0)
    const [r = 0, g = 0, b = 0] = pen?.getImageData(0, 0, 1, 1).data ?? []
    const isOnly = (one: number, ...others: number[]) =>
      one > 150 && others.every((other) => other < 90)
    if (isOnly(r, g, b)) return 'red'
    if (isOnly(g, r, b)) return 'lime'
    return isOnly(b, r, g) ? 'blue' : 'none'
  }, shot.toString('base64'))
}

async function openEffects(page: Page, session: object | null = null) {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: session }))
  await page.goto('/create/new')
  await page
    .getByLabel('บทที่ 1', { exact: true })
    .fill('ใครกินเค้กวันเกิดของแม่ไปหมดทั้งก้อนเลยเนี่ย ออกมารับผิดเดี๋ยวนี้นะ')
  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  await page.getByRole('button', { name: '+ เขียนโค้ดเอง' }).click()
  await page.getByRole('button', { name: 'เอฟเฟกต์ใหม่', exact: true }).click()
}

async function useCode(page: Page, code: string) {
  const field = page.getByRole('textbox', { name: 'โค้ด' })
  if (!(await field.isVisible()))
    await page.getByRole('button', { name: 'โค้ด', exact: true }).click()
  await field.fill(code)
  await page.getByRole('button', { name: 'ใช้โค้ดนี้' }).click()
}

test('an effect is written, turned with a knob and removed', async ({ page }, { project }) => {
  await openEffects(page)
  await expect(page.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts')
  const amount = page.getByRole('slider', { name: '✦ ×' })
  await expect(amount).toBeVisible()
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/own-effect-${project.name}.png` })
  await amount.fill('20')
  await expect(page.locator('iframe')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)

  await page.getByRole('button', { name: 'ลบเอฟเฟกต์ เอฟเฟกต์ใหม่' }).click()
  await expect(amount).toHaveCount(0)
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('an effect is kept in the library and used in another story', async ({ page }) => {
  let effects: KeptEffect[] = []
  const user = { id: 'u1', name: 'Mint', email: 'mint@example.com' }
  await page.route('**/api/my-stories', (route) => route.fulfill({ status: 503, json: {} }))
  await page.route('**/api/library', (route) => {
    const view: LibraryView = {
      pictures: [],
      moves: [],
      effects,
      clips: [],
      used: 0,
      limit: 20,
      styles: 0,
    }
    return route.fulfill({ json: view })
  })
  await page.route('**/api/library/effects', (route) => {
    const id = '77777777-7777-4777-8777-777777777777'
    effects = [{ id, ...NewEffect.parse(route.request().postDataJSON()) }]
    return route.fulfill({ status: 201, json: { id } })
  })
  await openEffects(page, { user, session: { id: 's', userId: 'u1' } })
  await page.getByLabel('ชื่อเอฟเฟกต์').fill('ดาวแตก')
  await page.getByRole('button', { name: 'เก็บเข้าคลัง' }).click()
  await expect(page.getByRole('button', { name: '✓ อยู่ในคลังแล้ว' })).toBeVisible()

  await page.getByRole('button', { name: 'ลบเอฟเฟกต์ ดาวแตก' }).click()
  await page.getByRole('group', { name: 'จากคลังของฉัน' }).getByText('ดาวแตก').click()
  await expect(page.getByLabel('ชื่อเอฟเฟกต์')).toHaveValue('ดาวแตก')
})

test('code that hangs or breaks is stopped, says why, and the studio goes on', async ({ page }) => {
  await openEffects(page)
  await useCode(page, 'function draw() { for (;;) {} }')
  await expect(page.getByRole('alert')).toContainText('a frame takes too long')
  await useCode(page, 'function draw() {\n  missing()\n}')
  await expect(page.getByRole('alert')).toContainText('missing')
  await expect(page.getByRole('alert')).toContainText('line 2')
})

test('code in the box reaches neither the internet nor the page', async ({ page }) => {
  const sent: string[] = []
  page.on('request', (request) => sent.push(request.url()))
  await openEffects(page)
  const attempts = `const found = []
try { found.push(typeof document, typeof localStorage) } catch (error) { found.push('x') }
try { importScripts('/leak.js'); found.push('loaded') } catch (error) { found.push('no script') }
fetch('/leak').then(() => found.push('fetched'), () => found.push('no fetch'))
function draw() { if (found.length > 3) throw new Error(found.join(' ')) }`
  await useCode(page, attempts)
  await expect(page.getByRole('alert')).toContainText('undefined undefined no script no fetch')
  expect(sent.filter((url) => url.includes('leak'))).toEqual([])
})

test('players see the effect over the stage, and it answers their touch', async ({ page }) => {
  await serveSolo(page, SOLO_ID, undefined, (turn) => ({
    ...turn,
    beats: turn.beats.map((beat) => ({
      ...beat,
      stage: { effects: [], own: [{ id: 'paint' }], ms: 15_000 },
    })),
    effects: [{ id: 'paint', name: 'สี', code: FILL, knobs: KNOBS }],
  }))
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
  const middle = (page.viewportSize()?.width ?? 0) / 2
  const seen = () => colourAt(page, middle, 100)
  await expect.poll(seen).toBe('red')
  // The page asks for the story twice while developing, and the second answer begins the line again.
  await expect(async () => {
    await page.locator('main').dispatchEvent('pointerdown', { clientX: middle, clientY: 100 })
    expect(await seen()).toBe('blue')
  }).toPass({ timeout: 15_000 })
})

test('who asked for less motion gets no effects of strangers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await serveSolo(page, SOLO_ID, undefined, (turn) => ({
    ...turn,
    beats: turn.beats.map((beat) => ({ ...beat, stage: { own: [{ id: 'paint' }] } })),
    effects: [{ id: 'paint', name: 'สี', code: FILL, knobs: KNOBS }],
  }))
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
  await page.locator('[data-line]').waitFor()
  await expect(page.locator('iframe')).toHaveCount(0)
})
