import { expect, test } from '@playwright/test'
import events from '../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}
import deck from '../../../packages/scenarios/deck/th.json' with { type: 'json' }

test('host previews the challenge deck and reveals only confirmed selections', async ({ page }) => {
  const first = events[0]
  const challenge = deck.challenges[0]
  if (first.type !== 'room.snapshot' || !('snapshot' in first)) throw new Error('missing snapshot')
  let picked = false
  const defendant = {
    id: 'defendant-1',
    role: 'defendant',
    seat: 1,
    displayName: 'บอส',
    connected: true,
  }
  await page.route('**/api/rooms/R327/stream**', (route) => {
    const seq = picked ? 2 : 1
    const snapshot = {
      ...first,
      seq,
      snapshot: {
        ...first.snapshot,
        phase: 'CHALLENGE',
        seq,
        players: [...first.snapshot.players, defendant],
        challengeSelections: picked
          ? [{ seat: defendant.seat, challengeId: challenge.id, autoPicked: true }]
          : [],
      },
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`,
    })
  })

  await page.goto('/room/R327')
  await expect(page.getByRole('list', { name: 'สำรับโจทย์' }).getByRole('listitem')).toHaveCount(
    first.snapshot.rules.limits.challengeChoices,
  )
  await expect(page.getByText(challenge.title)).toHaveCount(0)

  picked = true
  await page.reload()
  await expect(page.getByRole('heading', { name: challenge.title })).toBeVisible()
  await expect(page.getByText('ระบบเลือกให้อัตโนมัติ')).toBeVisible()
})
