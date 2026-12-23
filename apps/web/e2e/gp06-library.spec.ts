import { expect, test } from '@playwright/test'

test('my episodes retains hidden counts and shows match history and unlocked endings after reload', async ({
  page,
}) => {
  await page.route('**/api/episodes', (route) =>
    route.fulfill({
      json: {
        episodes: [
          {
            id: '0b9f6a52-2f0e-4c53-9d3c-1f2e3d4c5b6a',
            episode: { status: 'published', shareSlug: 'test-story' },
            remixCount: null,
          },
        ],
        history: [
          {
            id: '0b9f6a52-2f0e-4c53-9d3c-1f2e3d4c5b6c',
            stage_id: 'dorm-night',
            winner_name: 'Luna',
            winner_score: 742,
            created_at: '2026-01-01T00:00:00.000Z',
          },
        ],
        endings: [
          { stage_id: 'dorm-night', ending_key: 'Good', unlocked_at: '2026-01-01T00:00:00.000Z' },
        ],
      },
    }),
  )
  await page.goto('/create?lang=en')
  await page.reload()
  await page.getByRole('button', { name: /^4\./ }).click()
  await expect(page.getByText('Remixes —')).toBeVisible()
  await expect(page.getByText(/Luna.*742/)).toBeVisible()
  await expect(page.getByText('Good', { exact: true })).toBeVisible()
})
