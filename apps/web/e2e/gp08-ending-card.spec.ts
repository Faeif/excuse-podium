import { expect, test } from '@playwright/test'

test.describe('GP-08 EndingCard 9:16 shareable poster', () => {
  test('opens 9:16 EndingCard from ResultsStage without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/room/R327?fake=1&phase=RESULTS')
    await page.getByRole('button', { name: /การ์ดจบเกม/ }).click()

    const poster = page.getByTestId('ending-card-poster')
    await expect(poster).toBeVisible()
    const box = await poster.boundingBox()
    expect(box).not.toBeNull()
    if (box) {
      const ratio = box.width / box.height
      expect(ratio).toBeGreaterThan(0.5)
      expect(ratio).toBeLessThan(0.62)
    }

    if (process.env.SHOTS === '1') {
      await poster.screenshot({ path: 'screenshots/gp08-ending-card.png' })
    }

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText(/ปลดล็อก/)).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: /บันทึกรูปมีม/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(poster).toBeHidden()
  })

  test('the jurors who earned a bonus are named on the results', async ({ page }) => {
    const juror = { predictedSeat: 1, rankBonus: 300, snipeCount: 0, snipeBonus: 0 }
    await page.route('**/api/rooms/R327/votes', (route) =>
      route.fulfill({
        json: {
          phase: 'RESULTS',
          myPredictionSeat: null,
          myVoteBySeat: {},
          tallies: {},
          runoff: { needsRunoff: false, gap: 0, threshold: 0, finalistSeats: [] },
          mySnipes: [],
          juryStandings: [
            {
              ...juror,
              playerId: 'j1',
              displayName: 'ส้มจี๊ด',
              predictCorrect: true,
              predictBonus: 300,
              totalBonus: 600,
              rank: 1,
            },
            {
              ...juror,
              playerId: 'j2',
              displayName: 'ตั้ม',
              predictCorrect: false,
              predictBonus: 0,
              rankBonus: 0,
              totalBonus: 0,
              rank: 2,
            },
          ],
        },
      }),
    )
    await page.goto('/room/R327?fake=1&phase=RESULTS')
    await expect(page.getByText('ทายแม่นสุด: ส้มจี๊ด')).toBeVisible()
    await expect(page.getByText('+600')).toBeVisible()
    await expect(page.getByText('ตั้ม', { exact: true })).toHaveCount(0)
  })
})
