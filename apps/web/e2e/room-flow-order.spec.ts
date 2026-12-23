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
