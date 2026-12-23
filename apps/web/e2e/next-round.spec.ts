import { expect, test } from '@playwright/test'
import events from '../../../packages/contracts/fixtures/sse-events.valid.json' with {
  type: 'json',
}

const first = events[0]
if (first.type !== 'room.snapshot' || !('snapshot' in first)) throw new Error('missing fixture')

test('a waiting player learns they are on stage next round', async ({ page }) => {
  const waiting = {
    id: 'waiting-player',
    seat: 4,
    role: 'jury',
    displayName: 'ฟ้า',
    connected: true,
    wantsStage: true,
  }
  const promoted = { ...waiting, seat: 1, role: 'defendant' }
  const room = (player: typeof waiting, seq: number) => {
    const snapshot = { ...first.snapshot, phase: 'LOBBY', seq, players: [player] }
    return { ...first, seq, snapshot }
  }
  let nextRound = false
  const usedTokens: string[] = []

  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/rooms/R327/join', (route) => {
    usedTokens.push(route.request().headers().authorization ?? '')
    return route.fulfill({
      status: 200,
      json: {
        roomCode: 'R327',
        player: nextRound ? promoted : waiting,
        playerToken: `fixture.player.token.${nextRound ? 'speaker' : 'audience'}`,
        snapshot: room(nextRound ? promoted : waiting, nextRound ? 9 : 1).snapshot,
      },
    })
  })
  const streamTokens: string[] = []
  await page.route('**/api/rooms/R327/stream**', (route) => {
    streamTokens.push(new URL(route.request().url()).searchParams.get('token') ?? '')
    return route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `event: room.snapshot\ndata: ${JSON.stringify(nextRound ? room(promoted, 9) : room(waiting, 1))}\n\n`,
    })
  })

  await page.goto('/j/R327?lang=th&token=a.b.c')
  await expect(page.getByText('คุณอยู่ในคิวขึ้นเวที', { exact: false })).toBeVisible()
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/queue.png` })

  nextRound = true
  await expect(page.getByRole('heading', { name: 'จำเลย 1' })).toBeVisible({ timeout: 15_000 })
  await expect.poll(() => streamTokens.at(-1)).toBe('fixture.player.token.speaker')
  expect(usedTokens.filter((token) => token.endsWith('.audience'))).toHaveLength(1)
})
