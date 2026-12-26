import { CreatedStory, SoloTurnRequest, type SoloTurnResponse } from '@ep/contracts'
import type { Page } from '@playwright/test'
import {
  getCatalogEpisodeById,
  toPublicCatalogEpisode,
} from '../../../packages/scenarios/src/catalog.ts'
import {
  createdSoloStory,
  getSoloStory,
  loadSoloRules,
} from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'
import written from './solo-story.json' with { type: 'json' }

export const SOLO_ID = 's01-summoned-rider-hero'
const draft = CreatedStory.parse(written)
/** Stands in for the real story of that name, which may be rewritten without a word to these tests. */
export const SOLO_STORY = createdSoloStory(draft)
const [, second] = draft.scenes
/** An answer that can only be given in the second scene. */
export const SECOND_SCENE_ANSWER =
  second?.after.kind === 'ask' ? (second.after.options[0]?.label ?? '') : ''
const SOLO_ENDINGS = draft.endings.map(({ id, title, text, tone }) => ({
  id: `e-${id}`,
  titleTh: title,
  titleEn: title,
  epilogueTh: text,
  epilogueEn: text,
  secret: tone === 'secret',
  unlockHintTh: 'ลองอีกแบบ',
  unlockHintEn: 'Try another way',
}))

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
  const story = id === SOLO_ID ? SOLO_STORY : getSoloStory(id, 'th')
  if (!story) throw new Error('missing story')
  await setPace(page, { textSpeed: 'instant', autoPlay: false })
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: { flags: { playModes: ['party', 'solo'], liveMode: 'off', createMode: 'off' } },
    }),
  )
  await page.route('**/api/catalog/*', (route) => {
    const episode = getCatalogEpisodeById(id)
    if (!episode) return route.fulfill({ status: 404 })
    const page = toPublicCatalogEpisode(episode)
    return route.fulfill({ json: id === SOLO_ID ? { ...page, endings: SOLO_ENDINGS } : page })
  })
  await page.route('**/api/solo/*', async (route) => {
    const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
    const json = stageIt(await playSoloTurn(story, move, loadSoloRules(), reply))
    return route.fulfill({ json })
  })
}

/** Plays a story that only exists in a test. */
export async function serveStory(page: Page, story: CreatedStory) {
  await serveSolo(page)
  const graph = createdSoloStory(story)
  await page.route('**/api/solo/*', async (route) => {
    const { move } = SoloTurnRequest.parse(route.request().postDataJSON())
    const json = await playSoloTurn(graph, move, loadSoloRules(), async () => null)
    return route.fulfill({ json })
  })
}

/** A card between two scenes says what is on it first. */
export const next = (page: Page) => page.getByRole('button', { name: /(^|· )ต่อไป$/ })
export const answers = (page: Page) => page.locator('[data-options] button')
export const ending = (page: Page) => page.getByRole('button', { name: 'เล่นอีกครั้ง' })

export async function readUntilAnswer(page: Page) {
  const decision = answers(page).first().or(ending(page))
  await next(page).or(decision).first().waitFor()
  while (await next(page).isVisible()) {
    await next(page).click()
    await next(page).or(decision).first().waitFor()
  }
}

/** The quick way through a long story: past the talk, straight to each answer. */
export async function skipToEnding(page: Page) {
  const skip = page.getByRole('button', { name: 'ข้ามบทพูด' })
  // An answer that was just given stays on screen, switched off, until the story goes on.
  const answer = page.locator('[data-options] button:enabled').first()
  const decision = answer.or(ending(page))
  for (;;) {
    await next(page).or(decision).first().waitFor()
    if (await ending(page).isVisible()) return
    if (await answer.isVisible()) await answer.click()
    else if (await skip.isVisible()) await skip.click()
    else await next(page).click()
  }
}
