import { expect, test } from '@playwright/test'

test.describe('GP-08 Custom Card Moderation', () => {
  test('host approves and rejects pending custom cards on SabotageStage', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/room/R327?fake=1&phase=SABOTAGE')

    const queue = page.getByTestId('custom-card-queue')
    await expect(queue).toBeVisible()
    await expect(queue.getByText('ชานมไข่มุก')).toBeVisible()
    await expect(queue.getByText('ลืมตั้งปลุก')).toBeVisible()

    // Approve first card, reject second card
    await queue.getByRole('button', { name: 'อนุมัติ' }).first().click()
    await expect(queue.getByText('เข้ากองแล้ว 1')).toBeVisible()
    await expect(queue.getByText('ชานมไข่มุก')).toHaveCount(0)

    await queue.getByRole('button', { name: 'ปฏิเสธ' }).first().click()
    await expect(queue.getByText('อนุมัติหรือตรวจครบทุกใบแล้ว')).toBeVisible()

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    )
    expect(noOverflow).toBe(true)
  })

  test('juror proposes a custom card on SabotagePhone without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/j/R327?fake=1&phase=SABOTAGE&role=jury')

    await page.getByRole('button', { name: /เสนอคำป่วนเอง/ }).click()
    const input = page.getByRole('textbox', { name: /เสนอคำป่วนเอง/ })
    await expect(input).toBeVisible()
    await input.fill('ติดฝนหน้าคณะ')
    await page.getByRole('button', { name: 'ส่งให้โฮสต์ตรวจ' }).click()

    await expect(page.getByText('ติดฝนหน้าคณะ').first()).toBeVisible()
    await expect(page.getByRole('status')).toContainText('อนุมัติแล้ว')

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    )
    expect(noOverflow).toBe(true)
  })
})
