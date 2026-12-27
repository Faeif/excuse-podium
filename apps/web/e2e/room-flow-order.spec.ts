import { expect, test } from '@playwright/test'

test('host reorders and removes steps, and the room is created that way', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: {
        auth: { emailPassword: true, google: false },
        flags: { playModes: ['party', 'solo'], liveMode: 'off', createMode: 'off' },
      },
    }),
  )
  let sent: { flow?: string[] } = {}
  await page.route('**/api/rooms', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 401, json: { error: 'UNAUTHORIZED' } })
  })
  await page.goto('/room/R327/setup?lang=th')

  await page.getByText('จัดลำดับโชว์เอง').click()
  await page.getByRole('button', { name: 'เลื่อน เรื่องพลิก ขึ้น' }).click()
  await page.getByRole('button', { name: 'เอา ปาการ์ดป่วน ออก' }).click()
  await expect(page.getByRole('button', { name: 'เพิ่ม ปาการ์ดป่วน' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await page.getByRole('button', { name: 'เปิดห้อง แล้วโชว์ QR →' }).click()
  await expect.poll(() => sent.flow).toEqual(['CHALLENGE', 'TWIST', 'PREP'])
})

test('host decides how much votes count, and the room is created that way', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  let sent: { scoring?: object } = {}
  await page.route('**/api/rooms', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 401, json: { error: 'UNAUTHORIZED' } })
  })
  await page.goto('/room/R327/setup?lang=th')

  await page.getByText('ใครตัดสินผู้ชนะ').click()
  await page.getByRole('button', { name: 'ห้องเป็นใหญ่' }).click()
  await expect(page.getByRole('slider', { name: 'น้ำหนักคะแนน' })).toHaveValue('80')
  await page.getByRole('slider', { name: 'น้ำหนักคะแนน' }).press('ArrowLeft')
  await page.getByRole('group', { name: 'พิมพ์แทนพูด' }).getByRole('button', { name: 'เท่ากัน' }).click()
  await page.getByRole('button', { name: 'โหด' }).click()
  await page.getByRole('button', { name: 'ปรับเอง' }).click()
  await page.getByRole('slider', { name: 'เข้าบท' }).fill('0')
  await expect(page.getByRole('slider', { name: 'ตลก' })).toHaveAttribute('aria-valuetext', '33%')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/scoring.png`, fullPage: true })

  await page.getByRole('button', { name: 'เปิดห้อง แล้วโชว์ QR →' }).click()
  await expect
    .poll(() => sent.scoring)
    .toEqual({
      voteShare: 75,
      banned: 'normal',
      typing: 'equal',
      challenge: 'normal',
      tie: 'close',
      judges: {
        mood: 'harsh',
        taste: { believable: 50, funny: 50, creative: 50, inCharacter: 0 },
      },
    })
})

test('host tunes room timers and sabotage card limits, and the room is created that way', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  let sent: { pacing?: object } = {}
  await page.route('**/api/rooms', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 401, json: { error: 'UNAUTHORIZED' } })
  })
  await page.goto('/room/R327/setup?lang=th')

  await page.getByText('เวลาและการ์ดป่วน').click()
  await page.getByRole('button', { name: 'สบายๆ' }).click()
  const recordSlider = page.getByRole('slider', { name: 'เวลาแถบนเวที' })
  await expect(recordSlider).toHaveValue('30')
  await recordSlider.press('ArrowLeft')
  await expect(recordSlider).toHaveAttribute('aria-valuetext', '25 วิ')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/pacing.png`, fullPage: true })

  await page.getByRole('button', { name: 'เปิดห้อง แล้วโชว์ QR →' }).click()
  await expect
    .poll(() => sent.pacing)
    .toEqual({
      sabotage: 40,
      prep: 60,
      record: 25,
      sabotagePerJuror: 3,
      sabotagePerDefendant: 3,
    })
})

test('host picks game format, weird judge archetype, and custom rule', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let sent: { format?: string; scoring?: { judges?: object } } = {}
  await page.route('**/api/rooms', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 401, json: { error: 'UNAUTHORIZED' } })
  })
  await page.goto('/room/R327/setup?lang=th')

  await page.getByRole('button', { name: /แยกสอบคู่หู/ }).click()
  await page.getByText('ใครตัดสินผู้ชนะ').click()
  await page.getByRole('button', { name: /สายมูดูดวง/ }).click()
  await page.getByLabel(/กติกาลับกรรมการ/).fill('ห้ามอ้างเรื่องฝนตก')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await page.getByRole('button', { name: 'เปิดห้อง แล้วโชว์ QR →' }).click()
  await expect.poll(() => sent.format).toBe('alibi-sync')
  await expect
    .poll(() => sent.scoring?.judges)
    .toEqual({
      mood: 'normal',
      archetype: 'fortuneteller',
      customRule: 'ห้ามอ้างเรื่องฝนตก',
    })
})
