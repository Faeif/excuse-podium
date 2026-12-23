import { expect, test } from '@playwright/test'

test('navigates catalog -> episode detail -> create remix -> settings -> privacy cleanly and switches TH/EN', async ({
  page,
}) => {
  await page.goto('/episodes')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('คลังด่าน')

  await page
    .getByRole('link', { name: /ดูรายละเอียด/ })
    .first()
    .click()
  await expect(page).toHaveURL(/\/episodes\//)
  await expect(page.getByLabel('แผงควบคุมเพลงพื้นหลัง')).toBeVisible()

  await page.getByRole('link', { name: /ก๊อปไปแก้/ }).click()
  await expect(page).toHaveURL(/\/create\/party\?remixOf=/)
  await expect(page.getByText('ก๊อปเฉพาะโครง · ไม่สปอยล์')).toBeVisible()

  await page.goto('/settings')
  await expect(page.getByText('เสียงพูดตัวละคร')).toBeVisible()
  await expect(page.getByText('ลดเสียงเพลงตอนมีคนพูด')).toBeVisible()

  // Switch language to English via topbar switcher and verify persistence across navigation
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByText('Character Voices')).toBeVisible()
  await expect(page.getByText('Lower music when someone speaks')).toBeVisible()

  await page.goto('/privacy')
  await expect(page.getByText('Privacy Policy')).toBeVisible()

  // Switch back to Thai so default locale works both ways
  await page.getByRole('button', { name: 'TH', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'th')
  await expect(page.getByText('นโยบายความเป็นส่วนตัว')).toBeVisible()
})

test('?fake=1 switches host room phases to ShowtimeStage and phone phases to Recorder & LiveTalk', async ({
  page,
}) => {
  await page.goto('/room/R327?fake=1')
  await expect(page.getByTestId('lobby-room-code')).toHaveText('R327')
  await expect(page.getByTestId('lobby-start-btn')).toBeVisible()
  await page.getByRole('button', { name: 'SHOWTIME', exact: true }).click()
  await expect(page.getByLabel('Showtime Stage')).toBeVisible()

  await page.goto('/j/R327?fake=1&phase=LOBBY')
  await expect(page.getByTestId('phone-nickname-input')).toBeVisible()

  await page.goto('/j/R327?fake=1&phase=RECORD')
  await expect(page.getByLabel('Defendant Voice Recorder')).toBeVisible()

  await page.getByRole('button', { name: 'LIVE', exact: true }).click()
  await expect(page.getByLabel('Live Talk Full-Bleed Stage')).toBeVisible()
  await page.getByRole('button', { name: /แชทลับ/ }).click()
  await expect(page.getByRole('dialog', { name: 'In-Game Secret Phone' })).toBeVisible()
})
