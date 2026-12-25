import { expect, type Page, test } from '@playwright/test'
import {
  CATALOG_SEASON_METADATA,
  getCatalogEpisodeById,
  listCatalogSummaries,
  toPublicCatalogEpisode,
} from '../../../packages/scenarios/src/catalog.ts'
import { loadPenNames } from '../../../packages/scenarios/src/penNames.ts'
import { getSoloStory, loadSoloRules } from '../../../packages/scenarios/src/soloStory.ts'
import { playSoloTurn } from '../../../services/api/src/domain/soloPlay.ts'
import { getPublicStageLore } from '../../../services/api/src/domain/stageLore.ts'

const items = listCatalogSummaries({})
const STORY = items[0]?.id ?? ''
const PEN = loadPenNames()[0]
const SESSION = {
  session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00.000Z', token: 't' },
  user: { id: 'u', name: 'Mint', email: 'mint@example.com' },
}

/** Everything of the game itself. What players write may be in any language. */
async function serve(page: Page) {
  await page.route('**/api/**', (route) => route.fulfill({ status: 404, json: {} }))
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: {
        auth: { emailPassword: true, google: true },
        flags: { playModes: ['party', 'solo'], liveMode: 'off', createMode: 'on' },
      },
    }),
  )
  await page.route('**/api/catalog', (route) =>
    route.fulfill({
      json: { total: items.length, seasons: [...CATALOG_SEASON_METADATA], items },
    }),
  )
  await page.route('**/api/catalog/*', (route) => {
    const episode = getCatalogEpisodeById(
      new URL(route.request().url()).pathname.split('/')[3] ?? '',
    )
    return episode
      ? route.fulfill({ json: toPublicCatalogEpisode(episode) })
      : route.fulfill({ status: 404, json: {} })
  })
  await page.route('**/api/creators/*', (route) =>
    route.fulfill({
      json: {
        id: PEN?.id,
        name: PEN?.nameEn,
        face: PEN?.face,
        greeting: PEN?.greetingEn,
        pinned: null,
        followers: 0,
        plays: 0,
        hearts: 0,
        isFollowing: false,
        isMine: false,
        gift: null,
        stories: [],
      },
    }),
  )
  await page.route('**/api/stages/*/lore', (route) => {
    const lore = getPublicStageLore(new URL(route.request().url()).pathname.split('/')[3] ?? '')
    return route.fulfill({ json: { lore } })
  })
  await page.route('**/api/solo/*', async (route) => {
    const story = getSoloStory(STORY, 'en')
    if (!story) throw new Error('missing story')
    const { move } = route.request().postDataJSON()
    return route.fulfill({
      json: await playSoloTurn(story, move, loadSoloRules(), async () => null),
    })
  })
}

/** Thai on the page or in what a screen reader is told. The language itself goes by its own name. */
const thaiOn = (page: Page) =>
  page.evaluate(() => {
    const thai = /\p{Script=Thai}/u
    const found = new Set<string>()
    for (const element of document.body.querySelectorAll('*')) {
      if (element.closest('[lang="th"], script, style')) continue
      const own = [...element.childNodes]
        .filter(({ nodeType }) => nodeType === Node.TEXT_NODE)
        .map(({ textContent }) => textContent ?? '')
      const told = ['aria-label', 'title', 'alt', 'placeholder'].map(
        (name) => element.getAttribute(name) ?? '',
      )
      const value = element instanceof HTMLInputElement ? [element.value] : []
      for (const text of [...own, ...told, ...value])
        if (thai.test(text) && text.trim() !== 'ไทย') found.add(text.trim())
    }
    if (thai.test(document.title)) found.add(document.title)
    return [...found]
  })

const PAGES = [
  '/',
  '/episodes',
  '/episodes?genre=friends',
  '/episodes?genre=s01-anime-isekai',
  '/episodes/mine',
  '/episodes/classroom-r301',
  '/episodes/dorm-night',
  '/episodes/fantasy-throne',
  '/episodes/office-meeting',
  '/episodes/rooftop-mookata',
  `/stories/${STORY}`,
  `/stories/${STORY}/play`,
  `/c/${PEN?.id}`,
  '/swipe',
  '/community',
  '/create',
  '/create/new',
  '/library',
  '/room/new/setup',
  '/j/ABCD',
  '/login',
  '/settings',
  '/settings?tab=plan',
  '/settings?tab=voice',
  '/settings?tab=agents',
  '/terms',
  '/privacy',
  '/no-such-page',
]

for (const path of PAGES) {
  test(`English at ${path} has no Thai in it`, async ({ page }) => {
    await serve(page)
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}lang=en`)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.waitForLoadState('networkidle')
    // Rows further down put themselves up when somebody comes near.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight && y < 9000; y += 700) {
        scrollTo(0, y)
        await new Promise((done) => setTimeout(done, 40))
      }
    })
    expect(await thaiOn(page)).toEqual([])
  })
}
