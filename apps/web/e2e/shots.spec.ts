import { test } from '@playwright/test'

// Screenshots for PR descriptions: `make shots`, then drag files from apps/web/screenshots/ into the PR.
test.skip(!process.env.SHOTS, 'only with SHOTS=1')

test('capture every stage', async ({ page }, info) => {
  await page.goto('/')
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(900)
    const id = (await page.getByRole('heading', { level: 1 }).textContent())?.trim() ?? String(i)
    await page.screenshot({ path: `screenshots/${info.project.name}-${i + 1}-${id}.png` })
    await page.keyboard.press('ArrowRight')
  }
})
