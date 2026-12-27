import { CreatedStory, type SavedStory } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { copyWrittenStory } from '../../../packages/scenarios/src/storyCopy.ts'
import written from './solo-story.json' with { type: 'json' }

const ID = '55555555-5555-4555-8555-555555555555'
const SLUG = '66666666-6666-4666-8666-666666666666'
const SESSION = {
  user: { id: 'u1', name: 'Mint', email: 'mint@example.com' },
  session: { id: 's', userId: 'u1' },
}

/** Keeps the story the way the server would, and says what was sent to it. */
async function account(page: Page, { finished = false, draft = null as CreatedStory | null } = {}) {
  let saved: SavedStory | null = draft && { id: ID, slug: SLUG, draft, finished, version: null }
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/my-stories', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] })
    const draft = CreatedStory.parse(route.request().postDataJSON())
    saved = { id: ID, slug: SLUG, draft, finished, version: null }
    return route.fulfill({ status: 201, json: saved })
  })
  await page.route(`**/api/my-stories/${ID}`, (route) => {
    if (!saved) return route.fulfill({ status: 404, json: {} })
    if (route.request().method() === 'PUT') {
      saved = { ...saved, draft: CreatedStory.parse(route.request().postDataJSON()) }
    }
    return route.fulfill({ json: saved })
  })
  await page.route(`**/api/my-stories/${ID}/publish`, (route) =>
    route.fulfill({ json: { ...saved, version: 1 } }),
  )
  return () => saved?.draft
}

const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'ส่วนของเรื่อง' }).getByRole('button', { name })
const panel = (page: Page) => page.getByRole('region', { name: /ฉาก|ตัวละคร|หลอดใจ|กติกา/ })

async function writeWholeStory(page: Page) {
  await page.getByLabel('บทที่ 1', { exact: true }).fill('เค้กแม่หายไป')
  await page.keyboard.press('Enter')
  await page.keyboard.type('ใครกินบอกมา')
  await expect(page.getByLabel('บทที่ 2', { exact: true })).toHaveValue('ใครกินบอกมา')
  await page.getByRole('button', { name: 'ให้ผู้เล่นตอบ' }).click()
  await page.getByLabel('คำตอบ', { exact: true }).first().pressSequentially('แมวกิน')
  await page.getByRole('button', { name: 'ขึ้นมาก' }).first().click()
  await page.getByLabel('คำตอบ', { exact: true }).last().fill('ขอโทษครับ')
  await tab(page, 'ตัวละคร').click()
  await page.getByLabel(/^นิสัย/).fill('ดุแต่ใจอ่อนเรื่องแมว')
  await tab(page, 'ฉากจบ').click()
  await page.getByLabel('ชื่อฉากจบ').fill('แม่ให้อภัย')
  await page.getByLabel('เกิดอะไรขึ้น').fill('แม่หัวเราะ')
  await page.getByRole('button', { name: /ยังไม่มีชื่อ.*ที่เหลือทั้งหมด/ }).click()
  await page.getByLabel('ชื่อฉากจบ').fill('ล้างจาน')
  await page.getByLabel('เกิดอะไรขึ้น').fill('ล้างทั้งเดือน')
  await tab(page, 'หน้าปก').click()
  await page.getByLabel('ชื่อเรื่อง').fill('เค้กของแม่')
  await page.getByLabel('คำโปรย').fill('ใครกินเค้ก')
}

test('a story is written, saved by itself and published', async ({ page }) => {
  const stored = await account(page, { finished: true })
  await page.goto('/create/new')
  await writeWholeStory(page)
  await expect(page).toHaveURL(new RegExp(`/create/${ID}$`))
  await expect(page.getByRole('status').filter({ hasText: 'บันทึกอัตโนมัติแล้ว' })).toBeVisible()
  expect(stored()?.title).toBe('เค้กของแม่')
  await expect(page.getByLabel('คำโปรย')).toHaveValue('ใครกินเค้ก')

  await page.getByRole('button', { name: /^เผยแพร่/ }).click()
  await expect(page.getByText('ยังไม่มีทางเล่นให้ถึง')).toHaveCount(0)
  await page.getByRole('button', { name: 'เผยแพร่และรับลิงก์' }).click()
  await expect(page.getByText(`/s/${SLUG}`)).toBeVisible()
})

test('the cover is put together before anybody else sees the story', async ({ page }) => {
  const stored = await account(page, { finished: true })
  const shot = async (name: string) => {
    const { SHOT_DIR } = process.env
    if (SHOT_DIR)
      await page.screenshot({ path: `${SHOT_DIR}/${name}-${test.info().project.name}.png` })
  }
  await page.goto('/create/new?lang=th')
  await writeWholeStory(page)
  await expect(page.getByRole('heading', { name: 'เค้กของแม่', level: 3 })).toBeVisible()
  await page.getByLabel('เรื่องย่อ').fill('แม่กลับมาแล้วเค้กเหลือแต่กล่อง')
  await page.getByRole('button', { name: 'ตกใจโกรธ' }).click()
  await page.getByRole('button', { name: 'กดดัน' }).click()
  await page.getByRole('button', { name: 'ฉากบนปก' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'งานวัด' }).first().click()
  await shot('cover')
  await expect
    .poll(() => stored())
    .toMatchObject({
      synopsis: 'แม่กลับมาแล้วเค้กเหลือแต่กล่อง',
      mood: 'heat',
      cover: { pose: 'shocked-rage', backdrop: 'backdrop.temple-fair' },
    })
  await page.getByRole('button', { name: /^เผยแพร่/ }).click()
  const dialog = page.getByRole('dialog', { name: 'เผยแพร่เรื่องนี้' })
  await expect(dialog.getByRole('heading', { name: 'เค้กของแม่' })).toBeVisible()
  await shot('publish-cover')
  await dialog.getByRole('button', { name: 'แก้หน้าปก' }).click()
  await expect(page.getByLabel('เรื่องย่อ')).toBeVisible()
})

test('a published story asks for the public page and is taken off it again', async ({ page }) => {
  await account(page, { finished: true })
  await page.route(`**/api/my-stories/${ID}/listing`, (route) => {
    const state = route.request().method() === 'PUT' ? 'waiting' : 'link'
    return route.fulfill({ json: { state, reason: null } })
  })
  await page.goto('/create/new')
  await writeWholeStory(page)
  await page.getByRole('button', { name: /^เผยแพร่/ }).click()
  await expect(page.getByText('หน้ารวมเรื่องจากผู้เล่น')).toHaveCount(0)
  await page.getByRole('button', { name: 'เผยแพร่และรับลิงก์' }).click()
  await page.getByRole('button', { name: 'ขอขึ้นหน้ารวม' }).click()
  await expect(page.getByText('รอคนอ่าน')).toBeVisible()
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/listing-${test.info().project.name}.png`,
    })
  await page.getByRole('button', { name: 'ไม่เอาขึ้นหน้ารวมแล้ว' }).click()
  await expect(page.getByRole('button', { name: 'ขอขึ้นหน้ารวม' })).toBeVisible()
})

test('a story only fit for adults is marked before it goes out', async ({ page }) => {
  const stored = await account(page, { finished: true })
  await page.route(`**/api/my-stories/${ID}/publish`, (route) =>
    stored()?.adult
      ? route.fallback()
      : route.fulfill({ status: 422, json: { error: 'ADULTS_ONLY' } }),
  )
  await page.route('**/api/age', (route) => route.fulfill({ json: { age: 'adult' } }))
  await page.goto('/create/new')
  await writeWholeStory(page)
  await page.getByRole('button', { name: /^เผยแพร่/ }).click()
  await page.getByRole('button', { name: 'เผยแพร่และรับลิงก์' }).click()
  await expect(page.getByRole('alert')).toContainText('เปิด “เรื่องนี้สำหรับ 18+”')
  await page.getByRole('switch', { name: /เรื่องนี้สำหรับ 18\+/ }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/adult-${test.info().project.name}.png` })
  await page.getByRole('button', { name: 'เผยแพร่และรับลิงก์' }).click()
  await expect(page.getByText(`/s/${SLUG}`)).toBeVisible()
})

test('an ending that a new one took the place of is pointed out before publishing', async ({
  page,
}) => {
  await account(page, { finished: true })
  await page.goto('/create/new')
  await writeWholeStory(page)
  await tab(page, 'ฉากจบ').click()
  await page.getByRole('button', { name: /เพิ่มฉากจบ/ }).click()
  await page.getByLabel('ชื่อฉากจบ').fill('จบซ้ำเงื่อนไข')
  await page.getByLabel('เกิดอะไรขึ้น').fill('ไม่มีใครเคยเห็น')
  await tab(page, 'กติกา').click()

  await page.getByRole('button', { name: /^เผยแพร่/ }).click()
  await expect(page.getByText('ยังไม่มีทางเล่นให้ถึง')).toBeVisible()
  if (process.env.SHOT_DIR) {
    await page.screenshot({ path: `${process.env.SHOT_DIR}/lost-${test.info().project.name}.png` })
  }
  await page.getByRole('button', { name: 'แก้ “แม่ให้อภัย”' }).click()
  await expect(page.getByLabel('ชื่อฉากจบ')).toHaveValue('แม่ให้อภัย')
})

test('what is missing is named, and tapping it goes there', async ({ page }) => {
  await account(page)
  await page.goto('/create/new')
  await page.getByRole('button', { name: 'ลองเล่น' }).click()
  const dialog = page.getByRole('dialog', { name: 'เผยแพร่เรื่องนี้' })
  await expect(dialog.getByRole('button', { name: 'เผยแพร่และรับลิงก์' })).toBeDisabled()
  await dialog.getByRole('button', { name: /ตัวละคร/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByLabel(/^นิสัย/)).toBeVisible()
})

test('any character and place can be picked, and undone', async ({ page }) => {
  await account(page)
  await page.goto('/create/new')
  await page.getByRole('button', { name: 'เปลี่ยนฉากหลัง' }).click()
  const places = page.getByRole('dialog', { name: 'เลือกฉากหลัง' })
  await expect(places.getByRole('listitem')).toHaveCount(104)
  await places.getByRole('searchbox').fill('หมูกระทะ')
  await places.getByRole('button', { name: 'หมูกระทะดาดฟ้า' }).click()
  await expect(places).toHaveCount(0)

  await tab(page, 'ตัวละคร').click()
  await page.getByRole('button', { name: '+ เพิ่ม' }).click()
  const people = page.getByRole('dialog', { name: 'เลือกตัวละคร' })
  await expect(people.getByRole('listitem')).toHaveCount(68)
  await people.getByRole('button', { name: 'ทนายปากแดง' }).click()
  await expect(page.getByLabel('ชื่อในเรื่อง')).toHaveValue('ทนายปากแดง')
  await page.getByRole('button', { name: 'ย้อนกลับ' }).click()
  await expect(panel(page).getByRole('button', { name: 'ทนายปากแดง' })).toHaveCount(0)
})

test('new scenes appear on the map and every tab fits the screen', async ({ page }) => {
  await account(page)
  await page.goto('/create/new')
  const map = page.getByRole('navigation', { name: 'ผังเรื่อง' })
  await page.getByRole('button', { name: '+ ฉากต่อจากนี้' }).click()
  await page.getByLabel('ชื่อฉาก').fill('ห้องครัว')
  await expect(map.getByRole('button', { name: /ห้องครัว/ })).toHaveAttribute('aria-current', 'true')
  for (const name of ['ฉาก', 'ตัวละคร', 'หลอดใจ', 'ฉากจบ', 'กติกา', 'หน้าปก']) {
    await tab(page, name).first().click()
    const spill = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(spill, name).toBe(0)
    if (process.env.SHOT_DIR) {
      await page.waitForTimeout(400)
      await page.screenshot({
        path: `${process.env.SHOT_DIR}/studio-${page.viewportSize()?.width}-${name}.png`,
      })
    }
  }
})

test('a visitor can write first and sign in later', async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }))
  await page.goto('/create/new')
  await page.getByLabel('บทที่ 1', { exact: true }).fill('ยังไม่ได้ล็อกอิน')
  await expect(page.getByText('เก็บไว้ในเครื่องนี้')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('บทที่ 1', { exact: true })).toHaveValue('ยังไม่ได้ล็อกอิน')
  await page.getByRole('button', { name: /^เผยแพร่/ }).click()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'เข้าสู่ระบบ' })).toHaveAttribute(
    'href',
    /next=%2Fcreate%2Fnew/,
  )
})

test('a failed save says so and can be retried', async ({ page }) => {
  await account(page)
  let down = true
  await page.route('**/api/my-stories', (route) =>
    down ? route.fulfill({ status: 503, json: {} }) : route.fallback(),
  )
  await page.goto('/create/new')
  await page.getByLabel('บทที่ 1', { exact: true }).fill('เน็ตหลุด')
  await expect(page.getByText('ยังไม่ได้บันทึก')).toBeVisible()
  down = false
  await page.getByRole('button', { name: 'ลองอีกครั้ง' }).click()
  await expect(page).toHaveURL(new RegExp(`/create/${ID}$`))
  await expect(page.getByLabel('บทที่ 1', { exact: true })).toHaveValue('เน็ตหลุด')
})

test('any built-in story opens whole, ready to change', async ({ page }) => {
  await account(page)
  const builtIn = copyWrittenStory('classroom-r301', 'th')
  await page.route('**/api/solo/classroom-r301/copy?*', (route) => route.fulfill({ json: builtIn }))
  await page.goto('/create')
  await expect(page.getByRole('link', { name: 'เริ่มจากหน้าเปล่า' })).toBeVisible()
  if (process.env.SHOT_DIR) {
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/start-${page.viewportSize()?.width}.png`,
      fullPage: true,
    })
  }
  await page.locator('a[href="/create/new?from=classroom-r301"]').click()
  const map = page.getByRole('navigation', { name: 'ผังเรื่อง' })
  // Every scene, and the start of them all.
  await expect(map.getByRole('button')).toHaveCount((builtIn?.scenes.length ?? 0) + 1)
  await expect(page.getByRole('button', { name: /^เผยแพร่$/ })).toBeVisible()
  if (process.env.SHOT_DIR) {
    await page.getByRole('button', { name: 'ขยายผังเรื่อง' }).click()
    await page.getByRole('button', { name: 'ดูทั้งหมด' }).click()
    await map.getByRole('button').nth(3).click()
    await page.waitForTimeout(500)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/copy-${page.viewportSize()?.width}.png`,
    })
  }
})

test('every choice is a tap, a drag or a list of our own', async ({ page }) => {
  const stored = await account(page)
  await page.goto('/create/new?lang=th')
  const shot = async (name: string) => {
    if (!process.env.SHOT_DIR) return
    const { width = 0 } = page.viewportSize() ?? {}
    await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${width}.png` })
  }

  const speaker = page.getByRole('group', { name: 'ใครพูดบทที่ 1' })
  await speaker.getByRole('button', { name: 'ผู้เล่น' }).click()
  await expect(speaker.getByRole('button', { name: 'ผู้เล่น' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByLabel('บทที่ 1', { exact: true }).fill('ผมไม่ได้กิน')
  await shot('speaker')

  const next = page.getByRole('button', { name: /^แล้วไปที่:/ }).first()
  await next.click()
  const list = page.getByRole('dialog', { name: 'แล้วไปที่' })
  await expect(list.getByRole('button', { pressed: true })).toBeFocused()
  await shot('next-scene')
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(next).toBeFocused()
  await next.click()
  await list.getByRole('button', { name: '+ สร้างฉากใหม่' }).click()
  await expect(list).toBeHidden()
  await expect(next).toHaveAccessibleName(/ฉาก 2/)

  await tab(page, 'ฉากจบ').click()
  const level = page.getByRole('slider', { name: 'ค่า' })
  const before = Number(await level.inputValue())
  await page.getByRole('button', { name: 'เพิ่มค่า' }).click()
  await expect(level).toHaveValue(String(before + 1))
  await level.press('ArrowRight')
  await page.getByRole('button', { name: 'ย้อนกลับ' }).click()
  await expect(level).toHaveValue(String(before))
  await page.getByRole('button', { name: 'เพิ่มค่า' }).click()
  await page.getByRole('button', { name: 'ไม่เกิน' }).click()
  await shot('condition')
  await expect.poll(() => stored()?.endings[0]?.when?.meters[0]).toMatchObject({ max: before + 1 })
  await expect(page.locator('select')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a creator sees where players leave a published story', async ({ page }) => {
  await account(page)
  const card = {
    id: ID,
    slug: SLUG,
    title: 'เค้กวันเกิดแม่',
    backdrop: 'backdrop.dorm-kitchen',
    finished: true,
    version: 1,
    updatedAt: '2026-12-24T00:00:00.000Z',
    plays: 12,
    hearts: 3,
    listing: 'listed',
  }
  await page.route('**/api/my-stories', (route) => route.fulfill({ json: [card] }))
  await page.route('**/api/my-stories/*/plays', (route) =>
    route.fulfill({
      json: {
        plays: 12,
        finished: 7,
        remixes: 2,
        endings: [{ id: 'end', name: 'แม่ให้อภัย', count: 7 }],
        stops: [{ id: 'kitchen', name: 'ห้องครัว', count: 5 }],
      },
    }),
  )
  await page.goto('/create')
  await page.getByRole('button', { name: 'คนเล่นถึงไหน' }).click()
  const dialog = page.getByRole('dialog', { name: 'เค้กวันเกิดแม่' })
  await expect(dialog.getByText('เล่น 12 ครั้ง · เล่นจนจบ 58%')).toBeVisible()
  await expect(dialog.getByRole('progressbar', { name: 'ห้องครัว' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('the rules show what friends get from the same story', async ({ page }) => {
  await account(page)
  await page.goto('/create/new?lang=th')
  await writeWholeStory(page)
  await tab(page, 'กติกา').click()
  const friends = page.getByRole('region', { name: 'เล่นกับเพื่อน' })
  await friends.scrollIntoViewIfNeeded()
  await expect(friends.getByRole('listitem')).toHaveCount(1)
  await expect(friends).toContainText('กรรมการ:')
  if (process.env.SHOT_DIR) {
    const width = page.viewportSize()?.width
    await page.screenshot({ path: `${process.env.SHOT_DIR}/friends-${width}.png` })
  }
})

test('a door, a lamp and a dark room are set up by hand', async ({ page }) => {
  const stored = await account(page)
  const room = () => stored()?.scenes[0]
  await page.goto('/create/new?lang=th')
  const put = async (name: string) => {
    await page.getByRole('button', { name: '+ วางของ' }).click()
    const shelf = page.getByRole('dialog', { name: 'เลือกของ' })
    await shelf.getByRole('searchbox').fill(name)
    await shelf.getByRole('button', { name, exact: true }).click()
  }
  await put('โคมไฟตั้งโต๊ะ')
  await expect(page.getByRole('switch', { name: /เปิดปิดได้/ })).toBeChecked()
  await put('ประตูเหล็ก')
  await expect(page.getByRole('switch', { name: /เป็นทางไปฉากอื่น/ })).toBeChecked()
  await page.getByRole('button', { name: 'ใส่รหัส 4 ตัว' }).click()
  await page.getByRole('switch', { name: /ห้องมืดสนิท/ }).click()
  await expect
    .poll(() => ({
      dark: room()?.dark,
      jobs: room()?.things?.map(({ turnsOn, door }) => turnsOn ?? door),
    }))
    .toEqual({ dark: true, jobs: [{ lights: true }, { to: 'finish', code: '1234' }] })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  const dir = process.env.SHOT_DIR
  if (dir) {
    await page.getByRole('switch', { name: /เป็นทางไปฉากอื่น/ }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${dir}/door-${page.viewportSize()?.width}.png` })
  }
})

test('a character is moved frame by frame, by hand and in one drag', async ({ page }) => {
  const stored = await account(page)
  const moves = () => stored()?.scenes[0]?.lines[0]?.stage?.moves
  const shot = async (name: string) => {
    const dir = process.env.SHOT_DIR
    if (dir) await page.screenshot({ path: `${dir}/${name}-${page.viewportSize()?.width}.png` })
  }
  await page.goto('/create/new?lang=th')
  await page.getByLabel('บทที่ 1', { exact: true }).fill('ใครกินเค้กของแม่ไปหมดเลย บอกมาเดี๋ยวนี้!')
  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  await page.getByRole('button', { name: 'ขยับตัวละคร' }).click()
  const time = page.getByRole('region', { name: 'ไทม์ไลน์ของบท' })
  const keys = time.locator('[data-key]')
  const actor = page.locator('[data-actor]').first()
  const left = async () => (await actor.boundingBox())?.x ?? 0

  await page.getByRole('button', { name: 'เข้าจากซ้าย' }).click()
  await expect(keys).toHaveCount(2)
  // It plays at once, then goes back to the chosen frame.
  await expect(page.getByTestId('mover')).toHaveCount(0)
  await expect(page.getByTestId('mover')).toBeVisible({ timeout: 8000 })
  const outside = await left()
  await time.getByRole('button', { name: 'จุดถัดไป' }).click()
  await expect.poll(left).toBeGreaterThan(outside + 100)
  await shot('moves')

  await time.getByRole('slider', { name: 'เฟรม' }).fill('30')
  const box = (await page.getByTestId('mover').boundingBox()) as { x: number; y: number }
  const at = { x: box.x + 60, y: box.y + 60 }
  const settled = await left()
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + 80, at.y + 10, { steps: 6 })
  await page.mouse.up()
  await expect(keys).toHaveCount(3)
  await expect.poll(left).toBeCloseTo(settled + 80, -1)
  await page.getByRole('button', { name: 'ตกใจโกรธ' }).click()
  await expect.poll(() => moves()?.[0]?.keys.at(-1)).toMatchObject({ pose: 'shocked-rage' })
  await page.getByRole('button', { name: 'ลบจุดนี้' }).click()
  await expect(keys).toHaveCount(2)

  await time.getByRole('button', { name: 'อัดการลาก' }).click()
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  for (const step of [30, 80, 20, 90]) {
    await page.mouse.move(at.x + step, at.y + step / 2, { steps: 4 })
    await page.waitForTimeout(120)
  }
  await page.mouse.up()
  await expect(time.getByRole('button', { name: 'อัดการลาก' })).toBeVisible()
  await expect.poll(() => keys.count()).toBeGreaterThan(3)
  await shot('recorded')
  await time.getByRole('button', { name: 'เล่น', exact: true }).click()
  await expect(page.getByTestId('mover')).toHaveCount(0)
  await time
    .getByRole('button', { name: /หยุดเดิน/ })
    .first()
    .click()
  await expect.poll(moves).toBeUndefined()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a line is directed by hand, shown at once, and given back', async ({ page }) => {
  const stored = await account(page)
  await page.goto('/create/new?lang=th')
  await page.getByLabel('บทที่ 1', { exact: true }).fill('ใครกินเค้ก!')
  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  const direct = page.getByRole('region', { name: 'กำกับบท' })
  const stage = page.getByRole('region', { name: 'เวที' })
  await direct.getByRole('button', { name: 'ช็อก', exact: true }).click()
  await expect(stage.locator('[data-stage="front"]').getByText('!')).toHaveCount(1)
  await direct.getByRole('slider', { name: 'เริ่มตอน' }).first().fill('50')
  await direct.getByRole('button', { name: 'ซูมกระชาก', exact: true }).click()

  await direct.getByRole('button', { name: 'เสียงและบรรยากาศ' }).click()
  await direct.getByRole('button', { name: 'กลางคืน' }).click()
  await expect(stage.locator('[data-mood="night"]')).toBeVisible()
  await direct.getByRole('button', { name: 'กล้องและฉาก' }).click()
  await direct.getByLabel('การ์ดคั่นก่อนบทนี้').fill('3 ชั่วโมงต่อมา')
  await stage.getByRole('button', { name: 'เล่นบทนี้' }).click()
  await stage.getByRole('button', { name: /3 ชั่วโมงต่อมา/ }).click()
  await expect
    .poll(() => stored()?.scenes[0]?.lines[0]?.stage)
    .toMatchObject({
      card: '3 ชั่วโมงต่อมา',
      mood: 'night',
    })
  const effects = stored()?.scenes[0]?.lines[0]?.stage?.effects?.map(({ id }) => id)
  expect(effects).not.toContain('snap')
  if (process.env.SHOT_DIR) {
    const width = page.viewportSize()?.width
    await direct.getByRole('button', { name: 'เอฟเฟกต์', exact: true }).click()
    await page.screenshot({ path: `${process.env.SHOT_DIR}/direct-${width}.png` })
  }

  await direct.getByRole('button', { name: 'ให้ระบบเลือกแทน' }).click()
  await expect(stage.locator('[data-mood]')).toHaveCount(0)
  await direct.getByRole('button', { name: 'เสร็จ' }).click()
  await expect(page.getByLabel('บทที่ 1', { exact: true })).toHaveValue('ใครกินเค้ก!')
})

test('several lines are copied into another scene, and undone in one step', async ({ page }) => {
  const stored = await account(page)
  await page.goto('/create/new?lang=th')
  const line = (number: number) => page.getByLabel(`บทที่ ${number}`, { exact: true })
  await line(1).fill('หนึ่ง')
  await line(1).press('Enter')
  await line(2).fill('สอง')
  await line(2).press('Enter')
  await line(3).fill('สาม')
  await page.getByRole('button', { name: 'เลือกบทที่ 1' }).click()
  await page.getByRole('button', { name: 'เลือกบทที่ 3' }).click({ modifiers: ['Shift'] })
  const bar = page.getByRole('region', { name: 'เลือกไว้ 3 บท' })
  if (process.env.SHOT_DIR) {
    const width = page.viewportSize()?.width
    await page.screenshot({ path: `${process.env.SHOT_DIR}/picked-${width}.png` })
  }
  await bar.getByRole('button', { name: 'คัดลอก', exact: true }).click()
  await page.getByRole('button', { name: '+ ฉากต่อจากนี้' }).click()
  await page.getByRole('button', { name: 'วาง 3 บท' }).click()
  await expect(line(4)).toHaveValue('สาม')
  await page.getByRole('button', { name: 'ย้อนกลับ', exact: true }).click()
  await expect(line(4)).toHaveCount(0)
  await expect.poll(() => stored()?.scenes[1]?.lines.length).toBe(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a keyboard is enough on a large screen', async ({ page }, { project }) => {
  test.skip(!['host', 'projector'].includes(project.name), 'phones have no keyboard')
  await account(page)
  await page.goto('/create/new?lang=th')
  const line = (number: number) => page.getByLabel(`บทที่ ${number}`, { exact: true })
  await line(1).fill('หนึ่ง')
  await line(1).press('Control+z')
  await expect(line(1)).toHaveValue('')
  await line(1).press('Control+Shift+z')
  await expect(line(1)).toHaveValue('หนึ่ง')
  await line(1).blur()
  await page.keyboard.press('Control+d')
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await expect(line(3)).toHaveValue('หนึ่ง')
  await page.keyboard.press('Backspace')
  await expect(line(3)).toBeVisible()
  await page.getByRole('button', { name: 'เลือกบทที่ 3' }).click()
  await page.keyboard.press('Backspace')
  await expect(line(3)).toHaveCount(0)

  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  await page.getByRole('button', { name: 'ขยับตัวละคร' }).click()
  await page.getByRole('button', { name: 'กระโดด' }).click()
  await expect(page.getByTestId('mover')).toHaveCount(0)
  await expect(page.getByTestId('mover')).toBeVisible({ timeout: 8000 })
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText(/^1 \/ \d+/)).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('mover')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'ไทม์ไลน์ของบท' })).toHaveCount(0)

  await page.getByRole('button', { name: 'จอมือถือ' }).click()
  const { width, height } = (await page.getByRole('region', { name: 'เวที' }).boundingBox()) ?? {}
  expect((width ?? 0) / (height ?? 1)).toBeCloseTo(9 / 16, 1)
  if (process.env.SHOT_DIR) {
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/as-phone-${page.viewportSize()?.width}.png`,
    })
  }
  await page.keyboard.press('Shift+Slash')
  await expect(page.getByRole('dialog', { name: 'คีย์ลัด' })).toBeVisible()
})

test('the map is a canvas to look around on, and takes the room it needs', async ({ page }) => {
  await account(page)
  await page.route('**/api/solo/classroom-r301/copy?*', (route) =>
    route.fulfill({ json: copyWrittenStory('classroom-r301', 'th') }),
  )
  await page.goto('/create/new?from=classroom-r301')
  const isPhone = (page.viewportSize()?.width ?? 0) < 1024
  const map = page.getByRole('navigation', { name: 'ผังเรื่อง' })
  const last = map.getByRole('button', { name: /^ฉากจบ/ })
  const place = async () => (await last.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }
  await page.getByRole('button', { name: 'ขยายผังเรื่อง' }).click()
  await page.getByRole('button', { name: 'ดูทั้งหมด' }).click()
  await expect(last).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByLabel('ชื่อฉาก')).toBeVisible({ visible: !isPhone })
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/map-wide-${page.viewportSize()?.width}.png`,
    })

  const whole = await place()
  await page.getByRole('button', { name: 'ซูมเข้า' }).click()
  await expect.poll(async () => (await place()).width).toBeGreaterThan(whole.width * 1.2)

  // A drag that begins on a card moves the map and does not open the card.
  const card = map.getByRole('button').nth(1)
  const from = (await card.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }
  const [x, y] = [from.x + from.width / 2, from.y + from.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 40, { steps: 6 })
  await page.mouse.up()
  const moved = async () => {
    const now = (await card.boundingBox()) ?? from
    return [Math.round(now.x - from.x), Math.round(now.y - from.y)]
  }
  await expect.poll(moved).toEqual([60, 40])
  await expect(card).not.toHaveAttribute('aria-current', 'true')

  await page.getByRole('button', { name: 'ดูทั้งหมด' }).click()
  await card.click()
  await expect(page.getByLabel('ชื่อฉาก')).toBeVisible()
  if (isPhone) await expect(page.getByRole('button', { name: 'ขยายผังเรื่อง' })).toBeVisible()
  else await expect(card).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'เวที' })).toBeVisible()
})

test('the edges of the studio can be dragged, and stay where they were put', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, 'a phone has no edges to drag')
  await account(page)
  await page.goto('/create/new')
  const name = page.getByLabel('ชื่อฉาก')
  const width = async () => (await name.boundingBox())?.width ?? 0
  const edge = page.getByRole('separator', { name: 'ปรับความกว้างแผงแก้ไข' })
  const [before, at] = [await width(), await edge.boundingBox()]
  if (!at) throw new Error('no edge')
  await page.mouse.move(at.x + 2, at.y + 200)
  await page.mouse.down()
  await page.mouse.move(at.x - 98, at.y + 200, { steps: 5 })
  await page.mouse.up()
  expect(Math.round((await width()) - before)).toBe(100)
  await page.reload()
  await expect.poll(async () => Math.round((await width()) - before)).toBe(100)

  const under = page.getByRole('separator', { name: 'ปรับความสูงของส่วนใต้เวที' })
  await under.focus()
  await page.keyboard.press('ArrowUp')
  await expect(under).toHaveAttribute('aria-valuenow', '264')
})

test('what was typed last is still there when the page closed before it was saved', async ({
  page,
}) => {
  const stored = await account(page)
  await page.goto('/create/new')
  const line = page.getByLabel('บทที่ 1', { exact: true })
  await line.fill('บันทึกแล้ว')
  await expect(page).toHaveURL(new RegExp(`/create/${ID}$`))
  await expect(page.getByText(/^บันทึกอัตโนมัติแล้ว \d/)).toBeVisible()

  let isDown = true
  await page.route(`**/api/my-stories/${ID}`, (route) =>
    isDown && route.request().method() === 'PUT' ? route.abort() : route.fallback(),
  )
  await line.fill('พิมพ์แล้วแท็บปิดไปเลย')
  // Not `reload`: a page that is thrown away does not get to run anything first.
  const again = await page.context().newPage()
  await account(again)
  await again.route(`**/api/my-stories/${ID}`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: { id: ID, slug: SLUG, draft: stored(), finished: false, version: null },
        })
      : route.fulfill({
          json: {
            id: ID,
            slug: SLUG,
            draft: route.request().postDataJSON(),
            finished: false,
            version: null,
          },
        }),
  )
  await again.goto(`/create/${ID}`)
  await expect(again.getByLabel('บทที่ 1', { exact: true })).toHaveValue('พิมพ์แล้วแท็บปิดไปเลย')
  await expect(again.getByText(/^บันทึกอัตโนมัติแล้ว/)).toBeVisible()
  await again.close()

  await expect(page.getByText('ยังไม่ได้บันทึก')).toBeVisible()
  isDown = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => stored()?.scenes[0]?.lines[0]?.say).toBe('พิมพ์แล้วแท็บปิดไปเลย')
})

test('what was taken back right away does not return when the story is opened again', async ({
  page,
}) => {
  await account(page)
  await page.goto('/create/new')
  const line = page.getByLabel('บทที่ 1', { exact: true })
  await line.fill('เก็บไว้')
  await expect(page.getByText(/^บันทึกอัตโนมัติแล้ว \d/)).toBeVisible()
  const place = page.getByLabel('ชื่อฉาก', { exact: true })
  const before = await place.inputValue()
  await place.fill('ไม่เอาแล้ว')
  await page.getByRole('button', { name: 'ย้อนกลับ' }).click()
  await expect(place).toHaveValue(before)
  await expect(page.getByText(/^บันทึกอัตโนมัติแล้ว \d/)).toBeVisible()
  expect(await page.evaluate((id) => localStorage.getItem(`ep.studio.v1.${id}`), ID)).toBeNull()
})

test('the time of a line can be stretched and given the whole space, with the stage in sight', async ({
  page,
}, { project }) => {
  await account(page)
  await page.goto('/create/new?lang=th')
  await page.getByLabel('บทที่ 1', { exact: true }).fill('ใครกินเค้กของแม่ไปหมดเลย')
  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  await page.getByRole('button', { name: 'ขยับตัวละคร' }).click()
  const time = page.getByRole('region', { name: 'ไทม์ไลน์ของบท' })
  await page.getByRole('button', { name: 'เข้าจากซ้าย' }).click()
  await expect(time.locator('[data-key]')).toHaveCount(2)
  const heightOf = async () => (await time.boundingBox())?.height ?? 0
  const low = await heightOf()
  await time.getByRole('button', { name: 'ขยายเต็มพื้นที่' }).click()
  await expect(time.getByRole('button', { name: 'ย่อกลับ' })).toBeVisible()
  if (project.name === 'host' || project.name === 'projector')
    await expect.poll(heightOf).toBeGreaterThan(low)
  const rows = time.locator('[style*="width"]').first()
  const widthOf = async () => (await rows.boundingBox())?.width ?? 0
  const narrow = await widthOf()
  await time.getByRole('button', { name: 'ขยายเวลา' }).click()
  await time.getByRole('button', { name: 'ขยายเวลา' }).click()
  await expect.poll(widthOf).toBeGreaterThan(narrow * 3.9)
  await expect(page.getByRole('slider', { name: 'เฟรม' })).toBeInViewport()
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/time-${project.name}.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(time.getByRole('button', { name: 'ขยายเต็มพื้นที่' })).toBeVisible()
})

test('people are put on stage by hand, with a sound, and stay where they were put', async ({
  page,
}) => {
  const stored = await account(page)
  await page.goto('/create/new')
  await writeWholeStory(page)
  await page
    .getByRole('navigation', { name: 'ส่วนของเรื่อง' })
    .getByRole('button', { name: 'ฉาก', exact: true })
    .click()
  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  const direct = page.getByRole('region', { name: 'กำกับบท' })
  await direct.getByRole('button', { name: 'ยืนตรงไหน' }).click()
  await direct.getByRole('button', { name: 'ขวาสุด' }).click()
  await expect(direct.getByRole('button', { name: 'ขวาสุด' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/stand-${test.info().project.name}.png` })
  await direct.getByRole('button', { name: 'เสียงและบรรยากาศ' }).click()
  await direct.getByText('ประตูและบ้าน').first().click()
  await direct.getByRole('button', { name: 'เคาะประตู', exact: true }).click()
  await direct.getByRole('slider', { name: 'เริ่มตอน' }).fill('50')
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/sound-${test.info().project.name}.png` })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await expect
    .poll(() => stored()?.scenes[0]?.lines[0]?.stage)
    .toMatchObject({ stand: [{ spot: 'far-right' }], sounds: [{ id: 'knock', at: 0.5 }] })
})

test('a meter gets a face, says what raises it, and can be tried out', async ({ page }) => {
  const stored = await account(page)
  await page.goto('/create/new?lang=th')
  await tab(page, 'หลอดใจ').first().click()
  await panel(page).getByLabel('บอกผู้เล่นว่าอะไรทำให้ขึ้น').first().fill('ขึ้นเมื่อพูดความจริง')
  await panel(page)
    .getByRole('button', { name: /รูปประจำหลอด/ })
    .first()
    .click()
  await page.getByRole('dialog').getByRole('button', { name: /ไว้ใจ/ }).click()
  await expect
    .poll(() => stored()?.meters[0])
    .toMatchObject({
      look: 'trust',
      about: 'ขึ้นเมื่อพูดความจริง',
    })
  await panel(page).getByRole('button', { name: 'ลองขยับ' }).first().click()
  await expect(panel(page).locator('[data-meter-moment]').first()).toContainText(/\+\d/)
})

test('a creator tries the opening that belongs to one ending', async ({ page }) => {
  const follows = {
    story: 'dorm-night',
    title: 'ไก่ชิ้นสุดท้าย',
    part: 2,
    openings: [
      { ending: 'paid', title: 'จ่ายครบ', lines: [{ say: 'มีคนโอนเงินคืน' }] },
      { lines: [{ say: 'เช้านี้เงียบ' }] },
    ],
  }
  await account(page, { draft: CreatedStory.parse({ ...written, follows }) })
  const asked = page.waitForRequest(`**/api/solo/${SLUG}`)
  await page.goto(`/create/${ID}?lang=th`)
  await tab(page, 'กติกา').click()
  const opening = page.getByRole('group', { name: 'ถ้าจบแบบ "จ่ายครบ"' })
  await opening.getByRole('button', { name: 'ลองเล่นบทเปิดนี้' }).click()
  await expect(page).toHaveURL(new RegExp(`/create/${ID}/play\\?after=paid$`))
  expect((await asked).postDataJSON().move).toEqual({ kind: 'start', draft: true, after: 'paid' })
})
