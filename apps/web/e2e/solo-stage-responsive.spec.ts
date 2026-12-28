import type { SoloTurnResponse } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { answers, next, readUntilAnswer, SOLO_ID, SOLO_STORY, serveSolo } from './solo-fixture.ts'

const open = (page: Page) => page.goto(`/stories/${SOLO_ID}/play?lang=th`)
const [first, second] = SOLO_STORY.cast.map(({ id }) => id)
const shot = (page: Page, name: string) =>
  process.env.SHOT_DIR
    ? page.screenshot({
        path: `${process.env.SHOT_DIR}/${name}-${test.info().project.name}.png`,
      })
    : undefined

/** The first line brings two people on, each to a side; the last one sends one of them away. */
function placed(turn: SoloTurnResponse): SoloTurnResponse {
  const [opening, line] = turn.beats
  if (!opening || !line || !first || !second) return turn
  const come = [
    { who: first, spot: 'far-left' as const },
    { who: second, spot: 'far-right' as const },
  ]
  const go = [{ who: second, spot: 'away' as const }]
  return {
    ...turn,
    beats: [
      { ...opening, stage: { stand: come } },
      { ...line, stage: {} },
      { ...line, who: first, stage: { stand: go } },
    ],
  }
}

test('people stand where the story puts them, and leave when it says so', async ({ page }) => {
  await serveSolo(page, SOLO_ID, undefined, placed)
  await open(page)
  const people = page.locator('[data-actor]')
  // The first line is the storyteller's alone.
  await next(page).click()
  await expect(people).toHaveCount(2)
  const middle = (page.viewportSize()?.width ?? 0) / 2
  const centreOf = async (index: number) => {
    const box = await people.nth(index).boundingBox()
    return box ? box.x + box.width / 2 : 0
  }
  await expect.poll(() => centreOf(0)).toBeLessThan(middle)
  await expect.poll(() => centreOf(1)).toBeGreaterThan(middle)
  await shot(page, 'placed')
  await next(page).click()
  await expect(people).toHaveCount(1)
})

test('sound and pace can be set without leaving the story', async ({ page }) => {
  await serveSolo(page)
  await open(page)
  const line = await page.locator('[data-line]').first().innerText()
  await page.getByRole('button', { name: 'ตั้งค่า', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'เสียงและจังหวะ' })
  await settings.getByRole('slider').first().fill('30')
  await shot(page, 'tune')
  // Nothing of the stage lies over it.
  await settings.getByText('ไปบทต่อไปเอง').click({ trial: true })
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ep.preferences.v1') ?? '{}')),
  ).toMatchObject({ voiceVolume: 0.3 })
  await settings.getByRole('switch', { name: 'เปิดเสียง' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'ปิดเสียงอยู่' })).toBeVisible()
  await expect(page.locator('[data-line]').first()).toHaveText(line)
})

test('the player is told what to aim for, what an answer touches, and what it did', async ({
  page,
}) => {
  await serveSolo(page)
  await open(page)
  const goals = page.locator('[data-meter-goals]')
  await expect(goals).toContainText('ขึ้นเมื่อทำตัวสมเป็นผู้กล้า')
  await shot(page, 'goals')
  await readUntilAnswer(page)
  await expect(goals).toHaveCount(0)
  await expect(page.getByRole('textbox')).toBeInViewport()
  await expect(answers(page).first()).toHaveAccessibleName(/มีผลกับ ศรัทธาราชสำนัก/)
  await answers(page).first().click()
  const moment = page.locator('[data-meter-moment]')
  await expect(moment).toContainText('ศรัทธาราชสำนัก')
  await expect(moment).toContainText(/\+\d/)
  await expect(moment).toBeInViewport({ ratio: 1 })
  await shot(page, 'moment')
})
