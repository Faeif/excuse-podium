import { expect, test } from '@playwright/test'

test('shows Sabotage, Prep, Challenge, and Record states on both screens', async ({ page }) => {
  await page.goto('/room/R327?fake=1&phase=SABOTAGE')
  await expect(page.getByRole('heading', { name: 'การ์ดป่วนเวที' })).toBeVisible()
  await page.goto('/j/R327?fake=1&phase=SABOTAGE&role=jury')
  await expect(page.getByRole('button', { name: 'โยนการ์ด' })).toBeVisible()

  await page.goto('/room/R327?fake=1&phase=PREP')
  await expect(page.getByRole('heading', { name: 'เตรียมตัวก่อนอัด' })).toBeVisible()
  await page.goto('/j/R327?fake=1&phase=PREP&role=defendant')
  await expect(page.getByRole('button', { name: 'พร้อมแล้ว' })).toBeVisible()
  await page.getByRole('button', { name: 'พร้อมแล้ว' }).click()
  await expect(page.getByText('พร้อมแล้ว 1 / 2 คน')).toBeVisible()

  await page.goto('/room/R327?fake=1&phase=CHALLENGE')
  await expect(page.getByRole('heading', { name: 'เลือกโจทย์ของคุณ' })).toBeVisible()
  await page.goto('/j/R327?fake=1&phase=CHALLENGE&role=defendant')
  await expect(page.getByRole('button', { name: 'เลือกโจทย์นี้' }).first()).toBeVisible()
  await expect(page.getByText(/เหลือ (?:[0-9]|1[0-2]) วินาที/)).toBeVisible()

  await page.goto('/room/R327?fake=1&phase=TWIST')
  await expect(page.getByRole('region', { name: 'เดี๋ยวก่อน! เรื่องพลิก' })).toContainText('จอใหญ่')
  await page.goto('/j/R327?fake=1&phase=TWIST&role=defendant')
  await expect(page.getByText('ข้ออ้างของคุณต้องรับมือเรื่องนี้ด้วย')).toBeVisible()

  await page.goto('/room/R327?fake=1&phase=RECORD')
  await expect(page.getByRole('heading', { name: 'บอส กำลังแก้ตัว' })).toBeVisible()
  await expect(page.getByText(/เหลือ (?:[0-9]|1[0-5]) วินาที/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'บอส', exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: 'ระดับสัญญาณไมค์' })).toBeVisible()
  await page.goto('/j/R327?fake=1&phase=RECORD&role=defendant')
  await expect(page.getByLabel('Defendant Voice Recorder')).toBeVisible()
})
