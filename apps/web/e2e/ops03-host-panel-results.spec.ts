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
