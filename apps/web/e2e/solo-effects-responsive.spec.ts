import { SoloTurnRequest } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { getSoloStory, loadSoloRules } from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'
import { answers, next, readUntilAnswer, SOLO_ID, serveSolo } from './solo-fixture.ts'

const front = (page: Page) => page.locator('[data-stage="front"]')
const firstPlace = getSoloStory(SOLO_ID, 'th')?.places[0]?.name ?? ''
const setLevel = (page: Page, effects: string) =>
  page.addInitScript(
    (saved) => localStorage.setItem('ep.preferences.v1', saved),
    JSON.stringify({ textSpeed: 'instant', autoPlay: false, effects }),
  )
const open = (page: Page) => page.goto(`/stories/${SOLO_ID}/play?lang=th`)

test('a place is announced, and the stage is clear again for the next line', async ({ page }) => {
  await serveSolo(page)
  await setLevel(page, 'full')
  await open(page)
  await expect(front(page).getByText(firstPlace)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await next(page).click()
  await expect(answers(page).first()).toBeVisible()
  await expect(front(page).getByText(firstPlace)).toHaveCount(0)
})

test('the whole screen stays covered by the picture while the camera moves', async ({ page }) => {
  await serveSolo(page)
  await setLevel(page, 'full')
  await open(page)
  const picture = page.locator('[data-stage="picture"]')
  await expect(picture).toBeVisible()
  const uncovered = await picture.evaluate(async (el) => {
    let worst = 0
    for (let i = 0; i < 40; i++) {
      await new Promise(requestAnimationFrame)
      const { left, top, right, bottom } = el.getBoundingClientRect()
      worst = Math.max(worst, left, top, innerWidth - right, innerHeight - bottom)
    }
    return worst
  })
  expect(uncovered).toBeLessThanOrEqual(1)
})

test('effects can be switched off, and stay off with reduced motion', async ({ page }) => {
  await serveSolo(page)
  await setLevel(page, 'off')
  await open(page)
  await readUntilAnswer(page)
  await answers(page).first().click()
  await expect(next(page)).toBeVisible()
  await expect(front(page).locator('*')).toHaveCount(0)

  await setLevel(page, 'full')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.locator('[data-line]')).toBeVisible()
  await expect(front(page).locator('*')).toHaveCount(0)
})

test('nothing an effect throws off the edge can drag the stage along', async ({ page }) => {
  await serveSolo(page)
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
  await readUntilAnswer(page)
  const moved = await page.evaluate(() => {
    const stage = document.querySelector('main') as HTMLElement
    const thrown = document.createElement('div')
    thrown.style.cssText = 'position:absolute;left:200%;top:0;width:200px;height:20px'
    stage.append(thrown)
    thrown.scrollIntoView({ inline: 'center' })
    return [stage.scrollLeft, window.scrollX]
  })
  expect(moved).toEqual([0, 0])
})

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`a line carries its character to the last key, motion: ${reducedMotion}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion })
    await serveSolo(page)
    let who = ''
    await page.route('**/api/solo/*', async (route) => {
      const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
      const story = getSoloStory(SOLO_ID, 'th')
      if (!story) throw new Error('missing story')
      const turn = await playSoloTurn(story, move, loadSoloRules(), async () => null)
      who = turn.cast[0]?.id ?? ''
      const place = { size: 100, tilt: 0, y: 0 }
      const keys = [
        { ...place, at: 0, x: -140 },
        { ...place, at: 0.2, x: 20 },
      ]
      const [first, ...rest] = turn.beats
      const beats = [{ ...first, stage: { moves: [{ who, keys }] } }, ...rest]
      return route.fulfill({ json: { ...turn, beats } })
    })
    await open(page)
    const actor = () => page.locator(`[data-actor="${who}"]`)
    await expect(page.locator('[data-line]')).toBeVisible()
    await expect(actor()).toHaveAttribute('style', /translate\(20%/)
    await expect(actor().locator('img')).toBeInViewport()
  })
}
