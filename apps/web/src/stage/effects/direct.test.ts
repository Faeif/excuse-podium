import type { SoloBeat } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import {
  loadAllCatalogEpisodes,
  loadScenarios,
} from '../../../../../packages/scenarios/src/index.ts'
import { getSoloStory } from '../../../../../packages/scenarios/src/soloStory.ts'
import { isStrong, layerOf } from './catalogue.ts'
import { direct, heldAt } from './direct.ts'
import { STAGE_SETS } from './sets.ts'

const place = { name: 'ห้องเรียน', backdrop: 'backdrop.classroom-r301' }
const says = (say: string, more: Partial<SoloBeat> = {}): SoloBeat => ({
  who: 'mom',
  say,
  place,
  ...more,
})

describe('how a turn is directed', () => {
  test('a line makes room for a strong one the writer put after it', () => {
    const loud = says('Correct. Pork neck. Wrong answers get morning glory.', {
      pose: 'roast-laugh',
    })
    const struck = says('ไม่!', { stage: { effects: [{ id: 'bang', power: 'strong' }] } })
    expect(isStrong(direct([loud])[0]?.effects ?? [])).toBe(true)
    expect(isStrong(direct([loud, struck])[0]?.effects ?? [])).toBe(false)
  })

  test('the player sees at once whether they were believed', () => {
    const reply = [says('ฉันแอบกินเค้ก', { who: 'you' }), says('อืม ก็ได้')]
    const effectsWhen = (believed: boolean) =>
      direct(reply, { believed })[1]?.effects.map(({ id }) => id)
    expect(effectsWhen(true)).toContain('stars')
    expect(effectsWhen(false)).toContain('anger')
  })

  test('a place is opened once, and not again by later narration in it', () => {
    const [first, again] = direct([
      says('เช้าวันจันทร์', { who: undefined }),
      says('ทุกคนเงียบ', { who: undefined }),
    ])
    expect(first?.shots?.length).toBeGreaterThan(0)
    expect(again?.opening).toBeUndefined()
  })

  test('the last way of every feeling can follow a strong line', () => {
    const angry = Array.from({ length: 12 }, (_, i) => says(`โกรธ ${i}`, { pose: 'shocked-rage' }))
    const strong = direct(angry).map(({ effects }) => isStrong(effects))
    expect(strong).toContain(true)
    expect(strong.some((is, i) => is && strong[i + 1])).toBe(false)
  })
})

describe('what the creator chose', () => {
  const chosen = { effects: [{ id: 'aura' as const, at: 0.5 }], cut: 'none' as const }

  test('comes before what the words suggest, and the rest is still chosen', () => {
    const [opening] = direct([says('เช้าวันจันทร์', { who: undefined, stage: chosen })])
    expect(opening).toMatchObject(chosen)
    expect(opening?.shots?.length).toBeGreaterThan(0)
  })

  test('an empty list keeps the stage still', () => {
    const angry = says('โกรธ!', { pose: 'shocked-rage', stage: { effects: [] } })
    expect(direct([angry])[0]?.effects).toEqual([])
  })

  test('music stays until the place changes, over an answer too', () => {
    const elsewhere = { ...place, name: 'ดาดฟ้า' }
    const beats = [
      says('เงียบ', { stage: { music: 'quiet' } }),
      says('ยังเงียบ'),
      says('ข้างบน', { place: elsewhere }),
    ]
    expect([0, 1, 2].map((at) => heldAt(beats, at, 'music'))).toEqual(['quiet', 'quiet', undefined])
    const next = [says('ตอบแล้ว')]
    expect(heldAt(next, 0, 'music', { place: place.name, music: 'quiet' })).toBe('quiet')
    expect(heldAt(next, 0, 'music', { place: 'ดาดฟ้า', music: 'quiet' })).toBeUndefined()
  })
})

test.each(Object.entries(STAGE_SETS))('the set %s shows all of its effects', (_, effects) => {
  const slots = effects.map(({ id, ...more }) => `${layerOf(id)} ${'at' in more ? more.at : 0}`)
  expect(new Set(slots).size).toBe(slots.length)
})

const catalogEpisodes = loadAllCatalogEpisodes()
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
  ].map((season): [string, string[]] => [
    season,
    catalogEpisodes.filter((e) => e.seasonId === season).map((e) => e.id),
  ]),
  ['main stages', loadScenarios().stages.map(({ spec }) => spec.id)],
]

test('the shelves hold every story', () => {
  expect(shelves.flatMap(([, ids]) => ids)).toHaveLength(111)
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
      const turns = story.nodes.map((node) => direct(beatsFrom(story, node.id)))
      const openings = turns.flat().flatMap(({ shots }) => shots?.join() ?? [])
      if (new Set(openings).size < 2) wrong.push(`${id} ${locale} opens every place the same way`)
      for (const turn of turns) {
        const strong = turn.map(({ effects }) => isStrong(effects))
        if (strong.some((is, i) => is && strong[i + 1])) wrong.push(`${id} ${locale} too strong`)
        const doubled = turn.some(
          ({ effects }) => new Set(effects.map(({ id }) => layerOf(id))).size < effects.length,
        )
        if (doubled) wrong.push(`${id} ${locale} two effects on one layer`)
      }
    }
  }
  expect(wrong).toEqual([])
})

test('handles throne, cozy, and every backdrop theme without throwing on opening narration', () => {
  const probeBackdrops = [
    'backdrop.astra-arena-day',
    'backdrop.astra-grand-hall',
    'backdrop.board-game-cafe',
    'backdrop.rainy-cafe',
    'backdrop.classroom-r301',
    'backdrop.unknown-custom-bg',
  ] as const
  for (const backdrop of probeBackdrops) {
    const out = direct([
      {
        say: 'บรรยากาศรอบตัวเงียบลงชั่วขณะ เมื่อประตูบานใหญ่ค่อยๆ เปิดออก',
        place: { name: 'Opening', backdrop: backdrop as SoloBeat['place']['backdrop'] },
      },
      {
        who: 'lead-a',
        say: 'พร้อมเริ่มต้นเรื่องราวของเราหรือยัง?',
        place: { name: 'Opening', backdrop: backdrop as SoloBeat['place']['backdrop'] },
      },
    ])
    expect(out).toHaveLength(2)
    expect(out[0]?.shots?.length).toBeGreaterThan(0)
  }
})
