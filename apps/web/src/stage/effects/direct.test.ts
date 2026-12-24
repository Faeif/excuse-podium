import { sceneSoundOf } from '@ep/assets'
import type { SoloBeat } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import { loadScenarios } from '../../../../../packages/scenarios/src/index.ts'
import { getSoloStory, loadSoloScripts } from '../../../../../packages/scenarios/src/soloStory.ts'
import { isStrong, layerOf } from './catalogue.ts'
import { direct } from './direct.ts'

const themeOf = (backdrop: string) => sceneSoundOf(backdrop)?.theme ?? 'playful'
const place = { name: 'ห้องเรียน', backdrop: 'backdrop.classroom-r301' }
const says = (say: string, more: Partial<SoloBeat> = {}): SoloBeat => ({
  who: 'mom',
  say,
  place,
  ...more,
})

describe('how a turn is directed', () => {
  test('the player sees at once whether they were believed', () => {
    const reply = [says('ฉันแอบกินเค้ก', { who: 'you' }), says('อืม ก็ได้')]
    const won = direct(reply, themeOf, { believed: true })[1]?.effects ?? []
    const caught = direct(reply, themeOf, { believed: false })[1]?.effects ?? []
    expect(won).toContain('stars')
    expect(caught).toContain('anger')
  })

  test('a place is opened once, and not again by later narration in it', () => {
    const [first, again] = direct(
      [says('เช้าวันจันทร์', { who: undefined }), says('ทุกคนเงียบ', { who: undefined })],
      themeOf,
    )
    expect(first?.opening?.shots.length).toBeGreaterThan(0)
    expect(again?.opening).toBeUndefined()
  })

  test('the last way of every feeling can follow a strong line', () => {
    const angry = Array.from({ length: 12 }, (_, i) => says(`โกรธ ${i}`, { pose: 'shocked-rage' }))
    const strong = direct(angry, themeOf).map(({ effects }) => isStrong(effects))
    expect(strong).toContain(true)
    expect(strong.some((is, i) => is && strong[i + 1])).toBe(false)
  })
})

const shelves: [string, string[]][] = [
  ...[
    's01-anime-isekai',
    's02-romcom-love',
    's03-campus-dorm',
    's04-office-startup',
    's05-detective-court',
    's06-thai-horror-comedy',
    's07-survival-gameshow',
    's08-family-squad',
    's09-thailand-chaos',
    's10-slice-of-absurd',
  ].map((season): [string, string[]] => [season, Object.keys(loadSoloScripts(season))]),
  ['main stages', loadScenarios().stages.map(({ spec }) => spec.id)],
]

test('the shelves hold every story', () => {
  expect(shelves.flatMap(([, ids]) => ids)).toHaveLength(105)
})

type Story = NonNullable<ReturnType<typeof getSoloStory>>

/** The lines heard from this node until the player has to decide. */
function beatsFrom(story: Story, nodeId: string): SoloBeat[] {
  const node = story.nodes.find(({ id }) => id === nodeId)
  if (node?.kind !== 'scene') return []
  const at = story.places.find(({ id }) => id === node.place) as Story['places'][number]
  const here = { name: at.name, backdrop: at.backdrop }
  return [...node.lines.map((line) => ({ ...line, place: here })), ...beatsFrom(story, node.next)]
}

test.each(shelves)('%s: varied openings, never two strong lines in a row', (_, ids) => {
  const wrong: string[] = []
  for (const id of ids) {
    for (const locale of ['th', 'en'] as const) {
      const story = getSoloStory(id, locale) as Story
      const turns = story.nodes.map((node) => direct(beatsFrom(story, node.id), themeOf))
      const openings = turns.flat().flatMap(({ opening }) => opening?.shots.join() ?? [])
      if (new Set(openings).size < 2) wrong.push(`${id} ${locale} opens every place the same way`)
      for (const turn of turns) {
        const strong = turn.map(({ effects }) => isStrong(effects))
        if (strong.some((is, i) => is && strong[i + 1])) wrong.push(`${id} ${locale} too strong`)
        const doubled = turn.some(
          ({ effects }) => new Set(effects.map(layerOf)).size < effects.length,
        )
        if (doubled) wrong.push(`${id} ${locale} two effects on one layer`)
      }
    }
  }
  expect(wrong).toEqual([])
})
