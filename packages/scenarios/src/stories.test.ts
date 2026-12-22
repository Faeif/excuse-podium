import { readFileSync } from 'node:fs'
import { checkStory, STORY_GENRES } from '@ep/contracts'
import { expect, test } from 'vitest'
import { loadStories } from './stories.ts'

const stories = loadStories()

test.each(stories.map((story) => [story.id, story] as const))(
  '%s can always be finished and every ending is really reachable',
  (_id, story) => {
    const { errors, endings } = checkStory(story)
    expect(errors).toEqual([])
    expect(endings.length).toBeGreaterThanOrEqual(4)
  },
)

test.each(stories.map((story) => [story.id, story] as const))(
  '%s lets the player speak and uses every clue and flag it sets',
  (_id, story) => {
    const kinds = story.nodes.map((node) => node.kind)
    expect(kinds.filter((kind) => kind === 'speak').length).toBeGreaterThanOrEqual(2)
    const conditions = JSON.stringify(
      story.nodes.flatMap((node) =>
        node.kind === 'gate'
          ? node.routes.map(({ when }) => when)
          : node.kind === 'choice'
            ? node.options.map(({ needs }) => needs ?? {})
            : [],
      ),
    )
    const unused = story.clues.filter(({ id }) => !conditions.includes(`"clue":"${id}"`))
    expect(unused.map(({ id }) => id)).toEqual([])
    const flags = [
      ...JSON.stringify(story.nodes).matchAll(
        /"effect":\{(?:"bond":\{[^}]*\},)?[^}]*"flag":"([^"]+)"/g,
      ),
    ]
    expect(flags.map(([, id]) => id).filter((id) => !conditions.includes(`lag":"${id}"`))).toEqual(
      [],
    )
  },
)

test('there is one story for each genre', () => {
  expect(stories.map(({ genre }) => genre).sort()).toEqual([...STORY_GENRES].sort())
})

test('every place and portrait is a picture we have', () => {
  const pictures = JSON.parse(
    readFileSync(new URL('../../assets/manifest.json', import.meta.url), 'utf8'),
  )
  const used = stories.flatMap(({ places, cast }) => [
    ...places.map(({ backdrop }) => backdrop),
    ...cast.flatMap(({ portrait }) => portrait ?? []),
  ])
  expect(used.filter((id) => !(id in pictures))).toEqual([])
})
