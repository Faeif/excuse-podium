import { SoloTurnRequest, type SoloTurnResponse } from '@ep/contracts'
import type { Page } from '@playwright/test'
import {
  getCatalogEpisodeById,
  toPublicCatalogEpisode,
} from '../../../packages/scenarios/src/catalog.ts'
import { getSoloStory, loadSoloRules } from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'

export const SOLO_ID = 's01-summoned-rider-hero'

type Reply = Parameters<typeof playSoloTurn>[3]

/** Lines stand still for a test unless it asks for more; the last call wins. */
export const setPace = (page: Page, pace: { textSpeed: string; autoPlay: boolean }) =>
  page.addInitScript(
    (saved) => localStorage.setItem('ep.preferences.v1', saved),
    JSON.stringify(pace),
  )

/** Answers with the real game rules, so only the network is replaced. */
export async function serveSolo(
  page: Page,
  id = SOLO_ID,
  reply: Reply = async () => null,
  /** Changes how the lines are staged, which no built-in story does by hand. */
  stageIt = (turn: SoloTurnResponse) => turn,
) {
  const story = getSoloStory(id, 'th')
  if (!story) throw new Error('missing story')
  await setPace(page, { textSpeed: 'instant', autoPlay: false })
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: { flags: { playModes: ['party', 'solo'], liveMode: 'off', createMode: 'off' } },
    }),
  )
  await page.route('**/api/catalog/*', (route) => {
    const episode = getCatalogEpisodeById(id)
    return episode
      ? route.fulfill({ json: toPublicCatalogEpisode(episode) })
      : route.fulfill({ status: 404 })
  })
  await page.route('**/api/solo/*', async (route) => {
    const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
    const json = stageIt(await playSoloTurn(story, move, loadSoloRules(), reply))
    return route.fulfill({ json })
  })
}

export const next = (page: Page) => page.getByRole('button', { name: 'ต่อไป', exact: true })
export const answers = (page: Page) => page.locator('main section ul button')
export const ending = (page: Page) => page.getByRole('button', { name: 'เล่นอีกครั้ง' })

export async function readUntilAnswer(page: Page) {
  const decision = answers(page).first().or(ending(page))
  await next(page).or(decision).first().waitFor()
  while (await next(page).isVisible()) {
    await next(page).click()
    await next(page).or(decision).first().waitFor()
  }
}
