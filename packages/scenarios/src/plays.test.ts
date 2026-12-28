import { describe, expect, test } from 'vitest'
import { getCatalogEpisodeById, toPublicCatalogEpisode } from './catalog.ts'
import { playProblems } from './playCheck.ts'
import { playIds, playInBoth } from './plays.ts'
import { getSoloStory } from './soloStory.ts'

test.each(playIds())(
  '%s is finished',
  (id) => {
    expect(playProblems(id)).toEqual([])
  },
  60_000,
)

describe('a story written as a play', () => {
  const id = 's06-sleeper-train-berth-13'

  test('is what one player plays, and leads on to another story', () => {
    const story = getSoloStory(id, 'en')
    expect(story?.nodes.some((node) => node.kind === 'ending' && node.id.includes('for-him'))).toBe(
      true,
    )
    expect(story?.leadsTo?.title).toBe(getCatalogEpisodeById(story?.leadsTo?.id ?? '')?.titleEn)
  })

  test('its page shows its own title, hook and endings, and gives no hidden ending away', () => {
    const episode = getCatalogEpisodeById(id)
    if (!episode) throw new Error('missing')
    const page = toPublicCatalogEpisode(episode)
    const play = playInBoth(id)
    expect(page.titleTh).toBe(play?.th.story.title)
    expect(page.hookEn).toBe(play?.en.story.synopsis)
    expect(page.endings.map((ending) => ending.id)).toEqual(
      play?.th.story.endings.map((ending) => `e-${ending.id}`),
    )
    expect(page.endings.filter(({ secret }) => secret)).toHaveLength(1)
    expect(page.chapters[0]?.leadLineTh).not.toBe('')
    const firstScene = play?.th.story.scenes[0]
    const lastLine = firstScene?.lines.at(-1)?.say ?? ''
    const prompt = firstScene?.after.kind === 'ask' ? firstScene.after.prompt : ''
    expect(
      lastLine.includes(page.chapters[0]?.leadLineTh ?? '___') ||
        page.chapters[0]?.leadLineTh === prompt,
    ).toBe(true)
  })
})
