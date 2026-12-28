import { readFileSync } from 'node:fs'
import { CreatedStory, partyStory, RoomSnapshot } from '@ep/contracts'
import { expect, test } from 'vitest'
import { followStory, openStory, type SpeakLines } from './roomStory.ts'

const sample = (file: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../packages/contracts/fixtures/${file}`, import.meta.url),
      'utf8',
    ),
  )
const fixture = sample('room-snapshot-created.valid.json')
const SLUG = '6f1c2b34-8d5e-4a7b-9c0d-1e2f3a4b5c6d'
const line = (say: string, who?: string) => ({ say, ...(who && { who }) })
const scene = (id: string, say: string, after: object) => ({
  id,
  name: id,
  backdrop: 'backdrop.dorm-kitchen',
  lines: [line(say)],
  after,
})
const story = CreatedStory.parse({
  locale: 'th',
  title: 'เค้กหาย',
  tagline: 'แมวเป็นพยาน',
  cast: [{ id: 'mum', name: 'แม่', portrait: 'avatar.f2-cafe', about: 'ดุแต่ใจอ่อน' }],
  meters: [{ id: 'love', label: 'ความรัก', start: 0, goal: 3 }],
  scenes: [
    scene('kitchen', 'เช้าวันเกิดแม่', {
      kind: 'ask',
      prompt: 'ใครกินเค้กของแม่',
      options: [],
      say: { to: 'mum', believed: { next: 'party' }, doubted: { next: 'jail' } },
    }),
    scene('party', 'แม่ให้ช่วยจัดงาน', {
      kind: 'ask',
      prompt: 'จะเอาเค้กที่ไหนมาแทน',
      options: [
        { id: 'run', label: 'หนีเลย', change: { love: -3 }, next: 'finish' },
        { id: 'bake', label: 'อบเอง', change: { love: 3 }, next: 'finish' },
      ],
    }),
    scene('jail', 'แม่ขังไว้ในห้อง', {
      kind: 'ask',
      prompt: 'จะขอแม่ออกจากห้องยังไง',
      options: [
        { id: 'cry', label: 'ร้องไห้', next: 'finish' },
        { id: 'wait', label: 'รอ', next: 'finish' },
      ],
    }),
  ],
  endings: [
    {
      id: 'loved',
      title: 'แม่ให้อภัย',
      text: 'กอดกัน',
      tone: 'good',
      when: { meters: [{ id: 'love', min: 3 }] },
    },
    { id: 'dishes', title: 'ล้างจาน', text: 'ทั้งเดือน', tone: 'bad' },
  ],
})
const map = { story, version: 2 }
const speak: SpeakLines = (_story, { beats }) => beats.map((beat) => ({ ...beat, voice: 'signed' }))
const room = RoomSnapshot.parse({
  ...fixture,
  customEpisode: partyStory(SLUG, story)?.episode,
  scores: [],
})
const asked = (at: RoomSnapshot) => at.customEpisode?.roundSituations
const lines = (at: RoomSnapshot) => at.story?.turn.beats.map(({ say }) => say)

/** One round in which บีม gets these points. */
const play = async (at: RoomSnapshot, points: number, found: typeof map | null = map) => {
  const [score] = RoomSnapshot.parse(fixture).scores
  if (!score) throw new Error('missing score')
  const next = await followStory(
    { ...at, scores: [] },
    { ...at, scores: [{ ...score, totalScore: points }] },
    { speak, find: async (_slug, version) => (version === map.version ? found : null) },
  )
  return RoomSnapshot.parse(next)
}

test('the best excuse decides where a room goes, round after round, to an ending', async () => {
  const start = RoomSnapshot.parse(await openStory(room, map, speak))
  expect(asked(start)).toEqual(['เช้าวันเกิดแม่ ใครกินเค้กของแม่'])
  expect(start.story).toMatchObject({ round: 0, version: 2 })

  const believed = await play(start, 640)
  expect(asked(believed)).toEqual(['แม่ให้ช่วยจัดงาน จะเอาเค้กที่ไหนมาแทน'])
  expect(believed.story).toMatchObject({
    round: 1,
    believed: true,
    champion: { name: 'บีม', points: 640 },
  })
  expect(lines(believed)).toEqual(['แม่ให้ช่วยจัดงาน'])

  const end = await play(believed, 700)
  expect(end.story?.turn.next).toMatchObject({ kind: 'ending', title: 'แม่ให้อภัย' })
  expect(asked(end)).toEqual(asked(start))
  expect(end.story?.again).toEqual(start.story?.turn)
  expect(end.story?.turn.beats.every(({ voice }) => voice === 'signed')).toBe(true)
  const again = await play(end, 100)
  expect(asked(again)).toEqual(['แม่ขังไว้ในห้อง จะขอแม่ออกจากห้องยังไง'])
})

test('the shared sample of a room with a story is what the server sends', async () => {
  const told = await play(await openStory(room, map, speak), 640)
  expect(sample('room-snapshot-story.valid.json')).toEqual(told)
})

test('a weak excuse goes the other way, and so does a round in which nobody spoke', async () => {
  const start = await openStory(room, map, speak)
  const doubted = await play(start, 499)
  expect(asked(doubted)).toEqual(['แม่ขังไว้ในห้อง จะขอแม่ออกจากห้องยังไง'])
  expect(doubted.story?.believed).toBe(false)
  const silent = await followStory(
    start,
    { ...start, scores: [] },
    {
      speak,
      find: async () => map,
    },
  )
  expect(silent.story).toMatchObject({ believed: false })
  expect(silent.story?.champion).toBeUndefined()

  const worst = await play(await play(start, 640), 10)
  expect(worst.story?.turn.next).toMatchObject({ kind: 'ending', title: 'ล้างจาน' })
})

test('a room whose story is gone goes on without a map', async () => {
  const start = await openStory(room, map, speak)
  const next = await play(start, 640, null)
  expect(next.story).toBeUndefined()
  expect(asked(next)).toEqual(asked(start))
})
