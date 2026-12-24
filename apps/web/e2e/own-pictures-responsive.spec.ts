import type { LibraryView, OwnPicture } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'

const ID = '77777777-7777-4777-8777-777777777777'
const SESSION = {
  user: { id: 'u1', name: 'Mint', email: 'mint@example.com' },
  session: { id: 's', userId: 'u1' },
}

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
async function library(page: Page, { limit = 20, usedIn = [] as string[] } = {}) {
  const files = new Map<string, Buffer>()
  let pictures: OwnPicture[] = []
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/my-stories', (route) => route.fulfill({ status: 503, json: {} }))
  await page.route('**/api/library', (route) => {
    const view: LibraryView = { pictures, used: files.size, limit }
    return route.fulfill({ json: view })
  })
  await page.route('**/api/library/pictures', (route) => {
    const { kind, name, artist } = route.request().postDataJSON()
    pictures = [{ id: ID, kind, name, artist, poses: [] }]
    return route.fulfill({ status: 201, json: { id: ID } })
  })
  await page.route(`**/api/library/pictures/${ID}/*`, (route) => {
    const pose = new URL(route.request().url()).pathname.split('/').at(-1) as 'neutral'
    if (files.size >= limit) return route.fulfill({ status: 409, json: {} })
    files.set(pose, route.request().postDataBuffer() ?? Buffer.alloc(0))
    pictures = pictures.map((own) => ({ ...own, poses: [...own.poses, pose] }))
    return route.fulfill({ status: 204 })
  })
  await page.route(`**/api/library/pictures/${ID}*`, (route) => {
    const isSure = route.request().url().includes('sure=1')
    if (usedIn.length > 0 && !isSure) return route.fulfill({ status: 409, json: { usedIn } })
    pictures = []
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
