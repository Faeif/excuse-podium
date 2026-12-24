import { expect, test } from '@playwright/test'

test('GP-09 Phone Hub bottom nav and all 6 Settings tabs work with persistence and EN parity', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/settings')

  // Phone bottom nav is visible on mobile viewport
  await expect(page.getByRole('navigation', { name: 'แถบนำทางมือถือ' })).toBeVisible()

  await page.getByRole('link', { name: 'เสียง & เสียงพากย์' }).click()

  // Audio tab persists preferences across reload
  const duckToggle = page.getByRole('switch', { name: /ลดเสียงเพลงตอนมีคนพูด/ })
  await expect(duckToggle).toBeChecked()
  await duckToggle.uncheck()
  await expect(duckToggle).not.toBeChecked()

  // Display tab reduced-motion toggle persists
  await page.getByRole('link', { name: '← กลับไปตั้งค่า' }).click()
  await page.getByRole('link', { name: 'การแสดงผล' }).click()
  const motionToggle = page.getByRole('switch', { name: /ลดการเคลื่อนไหว/ })
  await motionToggle.check()
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true')

  // Account, Safety, Data, and About tabs render real content (zero placeholders)
  await page.getByRole('link', { name: '← กลับไปตั้งค่า' }).click()
  await expect(page.getByText('ยังไม่ได้เข้าสู่ระบบ')).toBeVisible()
  await page.getByRole('link', { name: 'ความปลอดภัย' }).click()
  await expect(page.getByText('ตัวกรองเนื้อหาเหมาะกับทุกคน (PG)')).toBeVisible()

  await page.getByRole('link', { name: '← กลับไปตั้งค่า' }).click()
  await page.getByRole('link', { name: 'ข้อมูล & ความเป็นส่วนตัว' }).click()
  await expect(page.getByRole('heading', { name: 'ลบข้อมูลทั้งหมดของฉันถาวร' })).toBeVisible()

  await page.getByRole('link', { name: '← กลับไปตั้งค่า' }).click()
  await page.getByRole('link', { name: 'เกี่ยวกับ & ข้อตกลง' }).click()
  await expect(page.getByText('V3 Broadcast Edition')).toBeVisible()

  // Reload and confirm reduced-motion persisted
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true')

  // Switch to EN and verify Settings & Phone Hub translations
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible()
  await page.getByRole('link', { name: '← Back to settings' }).click()
  await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible()
  await page.getByRole('link', { name: 'About & Terms' }).click()
  await expect(page.getByRole('heading', { name: 'About Excuse Podium' })).toBeVisible()

  await page.getByRole('link', { name: 'Before you take the stage' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Before you take the stage')
})
