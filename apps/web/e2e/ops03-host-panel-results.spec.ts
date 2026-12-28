import { expect, test } from '@playwright/test'

test('OPS-03 Host Control Panel opens via H hotkey and renders Runoff & Results podium', async ({
  page,
}) => {
  await page.goto('/room/R327?fake=1&phase=RUNOFF')
  await expect(page.getByRole('heading', { name: 'ศึกดวลชี้ชะตา 2 อันดับแรก!' })).toBeVisible()

  // Host Control Panel is hidden by default on projector
  await expect(page.getByRole('complementary', { name: /แผงควบคุมโฮสต์/ })).toHaveCount(0)

  // Press H to reveal Host Control Panel
  await page.keyboard.press('h')
  await expect(page.getByRole('complementary', { name: /แผงควบคุมโฮสต์/ })).toBeVisible()

  // Advance to Results podium
  await page.getByRole('button', { name: 'เปิดโพเดียมประกาศผล' }).click()
  await expect(page.getByRole('heading', { name: 'โพเดียมผู้รอดชีวิต!' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'เล่นอีกรอบ', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'ปิดห้อง', exact: true })).toBeVisible()
})

test('the big screen opens the episode, crowns a champion and says goodbye', async ({ page }) => {
  await page.goto('/room/R327?fake=1&phase=EYECATCH')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('git push')
  await expect(page.getByText('อ.เป๊ะ')).toBeVisible()
  await page.getByRole('button', { name: 'ข้าม', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'การ์ดป่วนเวที' })).toBeVisible()

  await page.goto('/room/R327?fake=1&phase=RESULTS')
  await expect(page.getByRole('heading', { name: 'เทพข้ออ้าง' })).toBeVisible()
  await expect(page.getByText('ใจถึงทำชาเลนจ์')).toBeVisible()

  await page.goto('/room/R327?fake=1&phase=CLOSED')
  await expect(page.getByRole('link', { name: 'เลือกตอนใหม่' })).toHaveAttribute('href', '/episodes')
  await expect(page.getByText(/defendant|connected/)).toHaveCount(0)
})
