import { SoloTurnRequest } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { CATALOG_SEASON_METADATA } from '../../../packages/scenarios/src/catalog.ts'
import { getSoloStory, loadSoloRules } from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'
import { items, serveCatalog } from './catalog-fixture.ts'
import { answers, next, readUntilAnswer, setPace } from './solo-fixture.ts'

const shot = (page: Page, name: string) =>
  process.env.SHOT_DIR &&
  page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${test.info().project.name}.png` })

test('stories are chosen by mood, by who is in them, and by genre', async ({ page }) => {
  await serveCatalog(page)
  await page.goto('/episodes?lang=th')
  const moods = page.getByRole('navigation', { name: 'วันนี้อยากได้แบบไหน' })
  await moods.getByRole('link', { name: 'หลอน' }).click()
  const spooky = page.getByRole('region', { name: 'หลอน' })
  await expect(spooky.getByRole('listitem')).toHaveCount(
    items.filter(({ mood }) => mood === 'spooky').length,
  )
  await moods.getByRole('link', { name: 'หลอน' }).click()
  await expect(spooky).toHaveCount(0)

  const face = page.getByRole('region', { name: 'อยากเถียงกับใคร' }).getByRole('link').first()
  const count = Number(/(\d+) เรื่อง/.exec(await face.innerText())?.[1])
  expect(count).toBeGreaterThan(1)
  await face.scrollIntoViewIfNeeded()
  await page.waitForLoadState('networkidle')
  await shot(page, 'explore')
  await face.click()
  const theirs = page.getByRole('region', { name: /^เรื่องที่มี/ })
  await expect(theirs.getByRole('listitem')).toHaveCount(count)
  await shot(page, 'explore-with')
  await page.goBack()

  const genres = page.getByRole('region', { name: 'หมวดเรื่อง' }).getByRole('link')
  await expect(genres).toHaveCount(CATALOG_SEASON_METADATA.length)
  await genres.first().scrollIntoViewIfNeeded()
  await shot(page, 'explore-genres')
  await genres.first().click()
  await expect(page).toHaveURL(/genre=/)
})

test('an answer typed on the episodes page waits at the first question of the story', async ({
  page,
}) => {
  await setPace(page, { textSpeed: 'instant', autoPlay: false })
  await serveCatalog(page)
  await page.route('**/api/solo/*', async (route) => {
    const story = getSoloStory(new URL(route.request().url()).pathname.split('/').pop() ?? '', 'th')
    if (!story) return route.fulfill({ status: 404 })
    const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
    return route.fulfill({
      json: await playSoloTurn(story, move, loadSoloRules(), async () => null),
    })
  })
  await page.goto('/episodes?lang=th')
  const pick = page.locator('section[aria-labelledby="todays-pick"]')
  await expect(pick.getByText(/^≈ \d+ นาที/)).toBeVisible()
  await pick.getByRole('textbox').fill('แมวกินไปแล้วครับ')
  await shot(page, 'explore-try')
  const asked = await pick.locator('p').last().innerText()
  await pick.getByRole('link', { name: 'ตอบเลย' }).click()
  await expect(page).toHaveURL(/\/play/)
  await readUntilAnswer(page)
  // Whoever asked on the page asks the same thing in the story.
  await expect(page.getByText(asked.replaceAll('\u2060', '').slice(0, 12)).first()).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveValue('แมวกินไปแล้วครับ')
  const submit = page.getByRole('button', { name: 'แถเลย' })
  await submit.click()
  await expect(submit).toBeHidden()
  const skip = page.getByRole('button', { name: 'ข้ามบทพูด' })
  const advance = async () => {
    const decision = answers(page).first()
    await next(page).or(decision).first().waitFor()
    while (await next(page).isVisible()) {
      await ((await skip.isVisible()) ? skip : next(page)).click()
      await next(page).or(decision).first().waitFor()
    }
  }
  await advance()
  // Rewritten stories only ask for free speech on some scenes; walk to the next one and ensure the first answer was spent.
  for (let step = 0; step < 8 && !(await page.getByRole('textbox').isVisible()); step++) {
    const answer = await answers(page).first().elementHandle()
    await answer?.click()
    await answer?.waitForElementState('hidden')
    await advance()
  }
  await expect(page.getByRole('textbox')).toHaveValue('')
})
