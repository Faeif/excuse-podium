import { describe, expect, it } from 'vitest'
import { CreatedStory } from './createdStory.ts'
import { partyStory } from './partyStory.ts'

const SLUG = '5b0f9f0e-4c1d-4c55-9a53-0d6a3c1f7a10'
const member = (id: string, name: string, secret?: string) => ({
  id,
  name,
  portrait: 'cast.dorm-night.ghost.neutral',
  about: 'ขี้สงสัยและขี้งอน',
  ...(secret && { secret }),
})
const ask = (prompt: string) => ({
  kind: 'ask' as const,
  prompt,
  options: [{ id: 'ok', label: 'ยอมรับ', next: 'finish' }],
})
const scene = (id: string, who: string, after: object) => ({
  id,
  name: id,
  backdrop: 'backdrop.dorm-night',
  lines: [{ say: `เกิดเรื่องที่${id}` }, { who, say: 'ว่าไง' }],
  after,
})
const story = (over: object = {}) =>
  CreatedStory.parse({
    locale: 'th',
    title: 'เค้กหาย',
    tagline: 'แมวเห็นทุกอย่าง',
    cast: [
      member('mom', 'แม่'),
      member('dad', 'พ่อ', 'กินเค้กไปครึ่งก้อน'),
      member('cat', 'แมว'),
      member('aunt', 'ป้า'),
    ],
    meters: [],
    scenes: [
      scene('kitchen', 'dad', ask('ใครกินเค้ก')),
      scene('hall', 'dad', { kind: 'go', next: 'yard' }),
      scene('yard', 'cat', ask('แล้วครีมบนหนวดล่ะ')),
    ],
    endings: [{ id: 'end', title: 'จบ', text: 'ล้างจาน', tone: 'bad' }],
    ...over,
  })

describe('partyStory', () => {
  it('turns every scene that asks something into a round, with what just happened', () => {
    const party = partyStory(SLUG, story())
    expect(party?.episode.roundSituations).toEqual([
      'เกิดเรื่องที่kitchen ใครกินเค้ก',
      'เกิดเรื่องที่yard แล้วครีมบนหนวดล่ะ',
    ])
    expect(party?.episode).toMatchObject({ shareSlug: SLUG, backdrop: 'backdrop.dorm-night' })
  })

  it('seats the three who talk most, the busiest one in the middle', () => {
    const cast = partyStory(SLUG, story())?.episode.cast
    expect(cast?.map(({ id, role }) => `${id} ${role}`)).toEqual([
      'dad lead',
      'cat bubble',
      'mom bubble',
    ])
    expect(cast?.[0]?.asset).toBe('cast.dorm-night.ghost')
  })

  it('keeps secrets out of what the room sees', () => {
    const party = partyStory(SLUG, story())
    expect(party?.directorNotes).toBe('พ่อ: กินเค้กไปครึ่งก้อน')
    expect(JSON.stringify(party?.episode)).not.toContain('ครึ่งก้อน')
  })

  it('shortens a round that would not fit on the big screen', () => {
    const long = story({ scenes: [scene('kitchen', 'dad', ask('ก'.repeat(320)))] })
    expect(partyStory(SLUG, long)?.episode.roundSituations?.[0]).toHaveLength(300)
  })

  it('is nothing for a story that never asks anything', () => {
    const told = story({ scenes: [scene('hall', 'dad', { kind: 'go', next: 'finish' })] })
    expect(partyStory(SLUG, told)).toBeNull()
  })
})
