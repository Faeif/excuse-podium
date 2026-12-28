import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const SHOTS = process.env.SHOTS === '1'
const OUT = join(process.cwd(), 'screenshots')

test.describe('GP-05 jury phone screenshots', () => {
  test.skip(!SHOTS, 'run with SHOTS=1')

  test('captures all GP-05 jury screens at 390x844', async ({ page }) => {
    mkdirSync(OUT, { recursive: true })
    await page.setViewportSize({ width: 390, height: 844 })

    await page.goto('/j/R327?fake=1&phase=PREP&role=jury')
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: join(OUT, 'gp05-jury-predict.png'), fullPage: true })

    await page.goto('/j/R327?fake=1&phase=SHOWTIME&role=jury')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: /ลองจำลองดักคำโดน/ }).click()
    await page.screenshot({ path: join(OUT, 'gp05-jury-vote-snipe.png'), fullPage: true })

    await page.goto('/j/R327?fake=1&phase=RUNOFF&role=jury')
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: join(OUT, 'gp05-jury-runoff.png'), fullPage: true })

    await page.goto('/j/R327?fake=1&phase=RESULTS&role=jury')
    await expect(page.getByText(/#1/)).toHaveCount(0)
    await page.goto('/j/R327?fake=1&phase=SHOWTIME&role=jury')
    await page.getByRole('button', { name: /ลองจำลองดักคำโดน/ }).click()
    await page.getByLabel(/ตัวสลับช่วงเวลา|Phase Switcher/).selectOption('RESULTS')
    await expect(page.getByText(/#1/).first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: join(OUT, 'gp05-jury-results.png'), fullPage: true })

    await page.goto('/j/R327?fake=1&phase=CLOSED&role=jury')
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: join(OUT, 'gp05-jury-closed.png'), fullPage: true })
  })
})
