import type { DrawModels, DrawOrder, LibraryView, OwnMove, OwnPicture } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'

const ID = '77777777-7777-4777-8777-777777777777'
const SECOND = '88888888-8888-4888-8888-888888888888'
const OWN_PLACE = `own.${ID.replaceAll('-', '')}`
const SESSION = {
  user: { id: 'u1', name: 'Mint', email: 'mint@example.com' },
  session: { id: 's', userId: 'u1' },
}

const MODELS: DrawModels = [
  {
    id: 'bytedance-seed/cheap',
    name: 'Seedream 5.5',
    coins: { character: 17, place: 17 },
    coinsPerReference: 4,
  },
  {
    id: 'google/other',
    name: 'Nano Banana 3',
    coins: { character: 25, place: 22 },
    coinsPerReference: 3,
  },
  {
    id: 'openai/third',
    name: 'GPT Image 2.6',
    coins: { character: 28, place: 21 },
    coinsPerReference: 5,
  },
]

/** A drawing on white, painted by the browser itself. */
async function drawing(page: Page, name: string, colour: string) {
  const base64 = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 800
    const pen = canvas.getContext('2d')
    if (!pen) return ''
    pen.fillStyle = 'white'
    pen.fillRect(0, 0, 600, 800)
    pen.fillStyle = fill
    pen.beginPath()
    pen.arc(300, 260, 140, 0, 7)
    pen.fill()
    pen.fillRect(120, 380, 360, 420)
    return canvas.toDataURL('image/png').split(',')[1] ?? ''
  }, colour)
  return { name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

/** A library that keeps what it is sent, and can refuse. */
async function library(
  page: Page,
  { limit = 20, styles = 0, usedIn = [] as string[], orders = [] as DrawOrder[] } = {},
) {
  const files = new Map<string, Buffer>()
  let pictures: OwnPicture[] = []
  let moves: OwnMove[] = []
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/my-stories', (route) => route.fulfill({ status: 503, json: {} }))
  await page.route('**/api/library', (route) => {
    const view: LibraryView = {
      pictures,
      moves,
      effects: [],
      clips: [],
      used: files.size,
      limit,
      styles,
    }
    return route.fulfill({ json: view })
  })
  await page.route('**/api/library/pictures', (route) => {
    const { kind, name, artist } = route.request().postDataJSON()
    pictures = [
      { id: ID, kind, name, artist, poses: [], isDrawn: false, isStyle: false, recipe: null },
    ]
    return route.fulfill({ status: 201, json: { id: ID } })
  })
  await page.route(`**/api/library/pictures/${ID}/*`, (route) => {
    const pose = new URL(route.request().url()).pathname.split('/').at(-1) as 'neutral'
    if (files.size >= limit) return route.fulfill({ status: 409, json: {} })
    files.set(pose, route.request().postDataBuffer() ?? Buffer.alloc(0))
    pictures = pictures.map((own) => ({ ...own, poses: [...own.poses, pose] }))
    return route.fulfill({ status: 204 })
  })
  await page.route(`**/api/library/pictures/${ID}/style`, (route) => {
    const { isStyle } = route.request().postDataJSON()
    pictures = pictures.map((own) => ({ ...own, isStyle }))
    return route.fulfill({ status: 204 })
  })
  await page.route(`**/api/library/pictures/${ID}*`, (route) => {
    const isSure = route.request().url().includes('sure=1')
    if (usedIn.length > 0 && !isSure) return route.fulfill({ status: 409, json: { usedIn } })
    pictures = []
    return route.fulfill({ status: 204 })
  })
  await page.route('**/api/library/draw', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: MODELS })
    const order: DrawOrder = route.request().postDataJSON()
    orders.push(order)
    await new Promise((done) => setTimeout(done, 400))
    if (order.what === 'new' && order.wish.includes('พัง'))
      return route.fulfill({ body: ' {"error":"INTERNAL_ERROR"}' })
    const pose = order.what === 'pose' ? order.pose : 'neutral'
    const colour = pose === 'neutral' ? 'teal' : 'crimson'
    files.set(pose, (await drawing(page, '', colour)).buffer)
    const id = order.what === 'new' && pictures.length > 0 ? SECOND : ID
    if (order.what === 'new')
      pictures = [
        ...pictures,
        {
          id,
          kind: order.kind,
          name: order.name,
          artist: '',
          poses: ['neutral'],
          isDrawn: true,
          isStyle: false,
          recipe: { wish: order.wish, model: order.model, refs: order.refs },
        },
      ]
    else pictures = pictures.map((own) => ({ ...own, poses: [...own.poses, pose] }))
    return route.fulfill({ body: `  {"id":"${id}"}` })
  })
  await page.route('**/api/library/moves', (route) => {
    moves = [{ id: ID, ...route.request().postDataJSON() }]
    return route.fulfill({ status: 201, json: { id: ID } })
  })
  await page.route(`**/api/library/moves/${ID}`, (route) => {
    moves = []
    return route.fulfill({ status: 204 })
  })
  await page.route('**/api/pictures/**', (route) => {
    const [pose] =
      new URL(route.request().url()).pathname
        .split('/')
        .at(-1)
        ?.split(/-\d+\./) ?? []
    const body = files.get(pose ?? '') ?? files.get('neutral')
    return body
      ? route.fulfill({ body, contentType: 'image/webp' })
      : route.fulfill({ status: 404 })
  })
  return files
}

async function openMine(page: Page) {
  await page.goto('/create/new')
  await page
    .getByRole('navigation', { name: 'ส่วนของเรื่อง' })
    .getByRole('button', { name: 'ตัวละคร' })
    .click()
  await page.getByRole('button', { name: '+ เพิ่ม' }).click()
  await page.getByRole('button', { name: 'ของฉัน' }).click()
}

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/own-${name}-${test.info().project.name}.png`,
    })
}

test('an artist brings a character with its expressions and it joins the story', async ({
  page,
}) => {
  const files = await library(page)
  await openMine(page)
  await page.getByRole('button', { name: '+ นำตัวละครมาเอง' }).click()
  const dialog = page.getByRole('dialog', { name: 'นำตัวละครมาเอง' })
  await shot(page, 'empty')
  await dialog
    .getByLabel('เลือกรูปจากเครื่อง')
    .setInputFiles([
      await drawing(page, 'mint-angry.png', 'crimson'),
      await drawing(page, 'mint.png', 'teal'),
    ])
  await expect(dialog.getByRole('button', { name: 'ปกติ', exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'ตกใจโกรธ', exact: true })).toBeVisible()
  await expect(dialog.getByRole('switch', { name: /ลบสีพื้นหลัง/ })).toBeChecked()

  const save = dialog.getByRole('button', { name: 'เก็บเข้าคลังและใช้เลย' })
  await dialog.getByLabel('ชื่อตัวละคร').fill('มินต์')
  await dialog.getByLabel(/^ผู้วาด/).fill('พลอย')
  await expect(save).toBeDisabled()
  await dialog.getByRole('checkbox', { name: /ฉันวาดเอง/ }).check()
  await dialog.getByTestId('fit-preview').scrollIntoViewIfNeeded()
  const preview = await dialog.getByTestId('fit-preview').boundingBox()
  expect((preview?.width ?? 0) / (preview?.height ?? 1)).toBeCloseTo(1.5, 1)
  await shot(page, 'filled')
  const { scrollWidth, clientWidth } = await dialog.evaluate((it) => ({
    scrollWidth: it.scrollWidth,
    clientWidth: it.clientWidth,
  }))
  expect(scrollWidth).toBe(clientWidth)
  await save.click()

  await expect(page.getByLabel('ชื่อในเรื่อง')).toHaveValue('มินต์')
  expect([...files.keys()]).toEqual(['neutral', 'shocked-rage'])
  const corner = await page.evaluate(
    async (bytes) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const pen = canvas.getContext('2d')
      pen?.drawImage(bitmap, 0, 0)
      return { width: bitmap.width, alpha: pen?.getImageData(2, 2, 1, 1).data[3] }
    },
    [...(files.get('neutral') ?? [])],
  )
  expect(corner).toEqual({ width: 1024, alpha: 0 })
  await shot(page, 'in-story')

  // Only the faces it was drawn with are offered.
  await page
    .getByRole('navigation', { name: 'ส่วนของเรื่อง' })
    .getByRole('button', { name: 'ฉาก', exact: true })
    .click()
  await page.getByRole('button', { name: 'มินต์' }).first().click()
  await expect(page.getByRole('button', { name: 'ตกใจโกรธ' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'หัวเราะ' })).toHaveCount(0)
})

test('a full library says so and keeps what was filled in', async ({ page }) => {
  await library(page, { limit: 0 })
  await openMine(page)
  await page.getByRole('button', { name: '+ นำตัวละครมาเอง' }).click()
  const dialog = page.getByRole('dialog', { name: 'นำตัวละครมาเอง' })
  await dialog.getByLabel('เลือกรูปจากเครื่อง').setInputFiles([await drawing(page, 'a.png', 'teal')])
  await dialog.getByLabel('ชื่อตัวละคร').fill('มินต์')
  await dialog.getByRole('checkbox', { name: /ฉันวาดเอง/ }).check()
  await dialog.getByRole('button', { name: 'เก็บเข้าคลังและใช้เลย' }).click()
  await expect(dialog.getByRole('alert')).toContainText('คลังรูปเต็มแล้ว')
  await expect(dialog.getByLabel('ชื่อตัวละคร')).toHaveValue('มินต์')
})

test('a file that is not a picture is named as the problem', async ({ page }) => {
  await library(page)
  await openMine(page)
  await page.getByRole('button', { name: '+ นำตัวละครมาเอง' }).click()
  const broken = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('no') }
  await page.getByLabel('เลือกรูปจากเครื่อง').setInputFiles([broken])
  await expect(page.getByRole('alert')).toContainText('เปิดไฟล์นี้ไม่ได้')
})

test('closing the import leaves the library open', async ({ page }) => {
  await library(page)
  await openMine(page)
  await page.getByRole('button', { name: '+ นำตัวละครมาเอง' }).click()
  const dialog = page.getByRole('dialog', { name: 'นำตัวละครมาเอง' })
  await dialog.getByRole('button', { name: 'ปิด' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'เลือกตัวละคร' })).toBeVisible()
})

test('the library opens again the moment it has closed', async ({ page }) => {
  await page.goto('/create/new')
  await page.getByRole('button', { name: 'ตัวละคร', exact: true }).first().click()
  const swap = page.getByRole('button', { name: 'เปลี่ยนหน้าตา' })
  await swap.click()
  const picker = page.getByRole('dialog', { name: 'เลือกตัวละคร' })
  // Sooner than any hand: before the browser has even said that it is closed.
  await picker.evaluate(
    (dialog, button) => {
      new MutationObserver((_, watch) => {
        watch.disconnect()
        ;(button as HTMLElement).click()
      }).observe(dialog.parentElement as Element, {
        attributes: true,
        childList: true,
        subtree: true,
        attributeFilter: ['open'],
      })
    },
    await swap.elementHandle(),
  )
  await picker.getByRole('listitem').nth(2).getByRole('button').click()
  await expect(picker).toBeVisible()
  await page.waitForTimeout(300)
  await expect(picker).toBeVisible()
})

test('deleting one that a story uses names the story first', async ({ page }) => {
  await library(page, { usedIn: ['เค้กของแม่'] })
  await openMine(page)
  await page.getByRole('button', { name: '+ นำตัวละครมาเอง' }).click()
  const dialog = page.getByRole('dialog', { name: 'นำตัวละครมาเอง' })
  await dialog.getByLabel('เลือกรูปจากเครื่อง').setInputFiles([await drawing(page, 'a.png', 'teal')])
  await dialog.getByLabel('ชื่อตัวละคร').fill('มินต์')
  await dialog.getByRole('checkbox', { name: /ฉันวาดเอง/ }).check()
  await dialog.getByRole('button', { name: 'เก็บเข้าคลังและใช้เลย' }).click()
  await page.getByRole('button', { name: 'เปลี่ยนหน้าตา' }).click()
  await page.getByRole('button', { name: 'ลบ มินต์' }).click()
  await page.getByRole('button', { name: 'ลบ', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('เค้กของแม่')
  await shot(page, 'delete')
  await page.getByRole('button', { name: 'ลบ', exact: true }).click()
  await expect(page.getByText('ยังไม่มีตัวละครของคุณ')).toBeVisible()
})

test('a move is kept under a name and used again on another line', async ({ page }) => {
  await library(page)
  await page.goto('/create/new')
  await page.getByLabel('บทที่ 1', { exact: true }).fill('ใครกินเค้กของแม่ไปหมดเลย')
  await page.keyboard.press('Enter')
  await page.keyboard.type('บอกมาเดี๋ยวนี้')
  await page.getByRole('button', { name: 'กำกับบทที่ 1' }).click()
  await page.getByRole('button', { name: 'ขยับตัวละคร' }).click()
  await expect(page.getByRole('button', { name: 'เก็บท่านี้ไว้ใช้ซ้ำ' })).toHaveCount(0)
  await page.getByRole('button', { name: 'กระโดด' }).click()
  await page.getByRole('button', { name: 'เก็บท่านี้ไว้ใช้ซ้ำ' }).click()
  await page.getByLabel('ตั้งชื่อท่า').fill('ดีใจสุดๆ')
  await shot(page, 'keep-move')
  await page.getByRole('button', { name: 'เก็บ', exact: true }).click()
  const kept = page.getByRole('button', { name: 'ดีใจสุดๆ', exact: true })
  await expect(kept).toBeVisible()

  const keys = page.getByRole('region', { name: 'ไทม์ไลน์ของบท' }).locator('[data-key]')
  const before = await keys.count()
  await page.getByRole('button', { name: 'พุ่งเข้าจอ' }).click()
  await expect(keys).not.toHaveCount(before)
  await kept.click()
  await expect(keys).toHaveCount(before)
  await page.getByRole('button', { name: 'ลบ ดีใจสุดๆ' }).click()
  await expect(kept).toHaveCount(0)
})

test('the library page keeps characters and places apart', async ({ page }) => {
  await library(page)
  await page.goto('/create')
  await page.getByRole('link', { name: /คลังของฉัน/ }).click()
  const places = page.getByRole('region', { name: 'ฉาก' })
  await places.getByRole('button', { name: '+ นำฉากมาเอง' }).click()
  const dialog = page.getByRole('dialog', { name: 'นำฉากมาเอง' })
  await dialog.getByLabel('เลือกรูปจากเครื่อง').setInputFiles([await drawing(page, 'a.png', 'teal')])
  await dialog.getByLabel('ชื่อฉาก').fill('ดาดฟ้า')
  await dialog.getByRole('checkbox', { name: /ฉันวาดเอง/ }).check()
  await shot(page, 'place')
  await dialog.getByRole('button', { name: 'เก็บเข้าคลังและใช้เลย' }).click()
  await expect(places.getByText('ดาดฟ้า')).toBeVisible()
  await expect(page.getByRole('region', { name: 'ตัวละคร' }).getByText('ดาดฟ้า')).toHaveCount(0)
  await shot(page, 'page')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a creator lets the AI draw like their own picture, and nobody else is offered it', async ({
  page,
}, { project }) => {
  await library(page, { styles: 4 })
  await page.goto('/library')
  const characters = page.getByRole('region', { name: 'ตัวละคร' })
  await characters.getByRole('button', { name: '+ นำตัวละครมาเอง' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('เลือกรูปจากเครื่อง').setInputFiles(await drawing(page, 'me.png', 'purple'))
  await dialog.getByLabel('ชื่อตัวละคร').fill('ลุงยาม')
  await dialog.getByRole('checkbox', { name: /ฉันวาดเอง/ }).check()
  await dialog.getByRole('button', { name: /^เก็บเข้าคลัง/ }).click()

  const style = page.getByRole('button', { name: 'ให้ AI วาดตามลายเส้นของ ลุงยาม' })
  await expect(page.getByText(/รูปที่เลือกจะถูกส่งให้ AI ดู/)).toBeVisible()
  await expect(page.getByRole('button', { name: '+ สีหน้าด้วย AI' })).toHaveCount(0)
  await style.click()
  await expect(style).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '+ สีหน้าด้วย AI' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/own-style-${project.name}.png` })
  await characters.getByRole('button', { name: 'วาดตัวละครด้วย AI' }).click()
  await expect(page.getByText('วาดตามลายเส้นของคุณ')).toBeVisible()
})

test('a character is drawn from a description, gets more faces and joins the story', async ({
  page,
}) => {
  const orders: DrawOrder[] = []
  await library(page, { orders })
  await openMine(page)
  await page.getByRole('button', { name: 'วาดตัวละครด้วย AI' }).click()
  const dialog = page.getByRole('dialog', { name: 'วาดตัวละครใหม่' })
  const go = dialog.getByRole('button', { name: 'วาดเลย · 17 เหรียญ' })
  await expect(go).toBeDisabled()
  await dialog.getByLabel('อยากได้แบบไหน').fill('ยามแก่ๆ ที่วาดแล้วพัง')
  await dialog.getByLabel('ชื่อตัวละคร').fill('ลุงยาม')
  await shot(page, 'draw-ask')
  await go.click()
  await expect(dialog.getByRole('alert')).toContainText('ไม่คิดเหรียญ')

  await dialog.getByLabel('อยากได้แบบไหน').fill('ยามแก่ๆ ถือไฟฉาย')
  await dialog.getByRole('button', { name: 'Nano Banana 3 · 25 เหรียญ' }).click()
  await dialog.getByRole('button', { name: 'วาดเลย · 25 เหรียญ' }).click()
  await expect(dialog.getByRole('status')).toContainText('กำลังวาด')
  await shot(page, 'draw-busy')
  await expect(dialog.getByRole('img', { name: 'ลุงยาม' })).toBeVisible()
  await dialog.getByRole('button', { name: 'ครบทุกหน้า · 75 เหรียญ' }).click()
  await dialog.getByRole('button', { name: 'หัวเราะ', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'เอือมระอา', exact: true })).toBeVisible()
  await shot(page, 'draw-done')
  expect(orders.map((order) => (order.what === 'pose' ? order.pose : order.model))).toEqual([
    'bytedance-seed/cheap',
    'google/other',
    'roast-laugh',
    'shocked-rage',
    'facepalm-done',
  ])
  expect(await dialog.evaluate((it) => it.scrollWidth <= it.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: 'ใช้รูปนี้' }).click()
  await expect(page.getByLabel('ชื่อในเรื่อง')).toHaveValue('ลุงยาม')
})

test('a drawing starts from pictures of the game and their own, and the next goes on from it', async ({
  page,
}) => {
  const orders: DrawOrder[] = []
  await library(page, { orders })
  await page.route('**/api/billing/wallet', (route) => {
    const paidBalance = 80 - 25 * orders.length
    const wallet = {
      paidBalance,
      promoBalance: 0,
      totalBalance: paidBalance,
      aiTrialBalance: 0,
      liveMinutesRemaining: 0,
      promoExpiresAt: null,
      canClaimDaily: false,
      checkinStreak: 0,
      firstTopupAvailable: false,
      passActiveUntil: null,
    }
    return route.fulfill({ json: { wallet, costs: { voiceNote: 2 } } })
  })
  let showPicture = () => {}
  const isShown = new Promise<void>((done) => {
    showPicture = done
  })
  await page.route('**/api/pictures/**/neutral-1024.webp', async (route) => {
    await isShown
    return route.fallback()
  })
  await page.goto('/library')
  await page.getByRole('button', { name: 'วาดตัวละครด้วย AI' }).click()
  const dialog = page.getByRole('dialog', { name: 'วาดตัวละครใหม่' })
  await dialog.getByRole('button', { name: 'เพิ่มภาพ' }).click()
  const picker = dialog.getByRole('region', { name: 'เลือกภาพต้นแบบ' })
  await picker.getByRole('searchbox').fill('เจ')
  await picker.getByRole('listitem').getByRole('button').first().click()
  await picker.getByRole('button', { name: 'ฉากในเกม' }).click()
  await picker.getByRole('searchbox').fill('')
  await picker.getByRole('listitem').getByRole('button').first().click()
  await shot(page, 'refs-choose')
  await picker.getByRole('button', { name: '+ จากเครื่อง' }).click()
  const bring = page.getByRole('dialog', { name: 'นำฉากมาเอง' })
  await bring.getByLabel('เลือกรูปจากเครื่อง').setInputFiles([await drawing(page, 'a.png', 'teal')])
  await bring.getByLabel('ชื่อฉาก').fill('ห้องฉัน')
  await bring.getByRole('checkbox', { name: /ฉันวาดเอง/ }).check()
  await bring.getByRole('button', { name: /^เก็บเข้าคลัง/ }).click()
  await picker.getByRole('button', { name: 'ใช้ 3/4 ภาพ' }).click()
  await expect(dialog.getByRole('img', { name: 'ภาพ 3: ห้องฉัน' })).toBeVisible()
  await expect(dialog.getByText(/จะถูกส่งให้ AI ดูสำหรับการวาดครั้งนี้/)).toBeVisible()

  await dialog.getByLabel('อยากได้แบบไหน').fill('คนในภาพ 1 ยืนในห้องของภาพ 3')
  await dialog.getByLabel('ชื่อตัวละคร').fill('เจคนใหม่')
  await dialog.getByRole('button', { name: 'ปิด' }).first().click()
  await page.getByRole('button', { name: 'วาดตัวละครด้วย AI' }).click()
  await expect(dialog.getByLabel('อยากได้แบบไหน')).toHaveValue('คนในภาพ 1 ยืนในห้องของภาพ 3')
  await expect(dialog.getByRole('img', { name: /^ภาพ \d:/ })).toHaveCount(3)
  await shot(page, 'refs-form')
  expect(await dialog.evaluate((it) => it.scrollWidth <= it.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: 'วาดเลย · 25 เหรียญ' }).click()
  await expect(dialog.getByRole('status')).toHaveText('กำลังเปิดรูป…')
  showPicture()
  await expect(dialog.getByRole('status')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'วาดต่อจากรูปนี้' }).click()
  await expect(dialog.getByRole('img', { name: 'ภาพ 1: เจคนใหม่' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'วาดใหม่อีกแบบ · 17 เหรียญ' })).toBeDisabled()
  expect(orders).toMatchObject([
    {
      refs: [
        expect.stringMatching(/^(cast|character|avatar)\./),
        expect.stringMatching(/^backdrop\./),
        OWN_PLACE,
      ],
    },
  ])
  await dialog.getByRole('button', { name: 'ปิด' }).first().click()

  // The balance in the menu went down without opening the page again.
  await expect(page.getByRole('button', { name: /กระเป๋าเหรียญ 55 เหรียญ/ })).toBeVisible()
  await page.getByRole('button', { name: 'กระดาน' }).click()
  const cards = page.getByRole('list', { name: 'กระดานรูป' }).getByRole('listitem')
  await expect(cards).toHaveCount(4)
  await cards.filter({ hasText: 'เจคนใหม่' }).getByRole('button').click()
  await expect(page.getByText('วาดต่อจาก 1 ภาพที่เลือก')).toBeVisible()
  await shot(page, 'board')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'วาดฉากด้วย AI' }).click()
  await expect(
    page.getByRole('dialog', { name: 'วาดฉากใหม่' }).getByRole('img', { name: 'ภาพ 1: เจคนใหม่' }),
  ).toBeVisible()
})
