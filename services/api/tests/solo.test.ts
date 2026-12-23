import { type SoloState, SoloTurnResponse } from '@ep/contracts'
import { getSoloStory } from '@ep/scenarios'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import { AppError } from '../src/lib/errors.ts'
import { registerSoloRoutes } from '../src/routes/solo.ts'

const EPISODE = 's01-summoned-rider-hero'

const app = new Hono<{ Variables: { requestId: string } }>()
registerSoloRoutes(app)
app.onError((error, c) =>
  error instanceof AppError
    ? c.json({ error: error.code }, error.status)
    : c.json({ error: 'INTERNAL_ERROR' }, 500),
)

const post = (move: unknown, id = EPISODE, locale = 'th') =>
  app.request(`/api/solo/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale, move }),
  })

async function play(move: unknown, id?: string, locale?: string) {
  const response = await post(move, id, locale)
  expect(response.status).toBe(200)
  return SoloTurnResponse.parse(await response.json())
}

const words = getSoloStory(EPISODE, 'th')?.words ?? { must: [], banned: [] }
const excuseWith = (word: string) => `ข้าน้อยขอสาบานว่าเป็นเรื่องของ${word}ล้วนๆ`
const say = (state: SoloState, text: string) => play({ kind: 'say', state, text })

describe('solo play', () => {
  test('opens on the first scene and stops at the first answer', async () => {
    const turn = await play({ kind: 'start' })
    expect(turn.act).toEqual({ now: 1, total: 5 })
    expect(turn.beats.some(({ who }) => who === 'you')).toBe(false)
    expect(turn.meters).toHaveLength(2)
    if (turn.next.kind !== 'answer') throw new Error('expected an answer')
    expect(turn.next.options.length).toBeGreaterThanOrEqual(2)
    expect(turn.next.say?.must.every(({ used }) => !used)).toBe(true)
  })

  test('someone reacts to a tapped answer before the next act', async () => {
    const { state } = await play({ kind: 'start' })
    const turn = await play({ kind: 'choice', state, option: 0 })
    expect(turn.beats[0]?.who).toBe('you')
    expect(turn.beats[1]?.say).toMatch(/ผนึกด้วยความร้อน/)
    expect(turn.act.now).toBe(2)
  })

  test('own words with a mission word are believed once per word', async () => {
    const { state, meters } = await play({ kind: 'start' })
    const word = words.must[0] as string
    const first = await say(state, excuseWith(word))
    expect(first.verdict).toEqual({ believed: true, word })
    expect(first.meters[0]?.value).toBeGreaterThan(meters[0]?.value ?? 100)
    const second = await say(first.state, excuseWith(word))
    expect(second.verdict).toEqual({ believed: false, reason: 'no-word' })
  })

  test('a banned word gives the player away even next to a mission word', async () => {
    const { state } = await play({ kind: 'start' })
    const banned = words.banned[0] as string
    const turn = await say(state, `${excuseWith(words.must[0] as string)} ${banned}`)
    expect(turn.verdict).toEqual({ believed: false, reason: 'banned-word', word: banned })
    expect(turn.meters[0]?.change).toBeLessThan(0)
  })

  test('a very short answer is doubted', async () => {
    const { state } = await play({ kind: 'start' })
    expect((await say(state, words.must[0] as string)).verdict?.reason).toBe('too-short')
  })

  test.each(['th', 'en'])('can be played to an ending in %s', async (locale) => {
    let turn = await play({ kind: 'start' }, EPISODE, locale)
    for (let i = 0; turn.next.kind === 'answer' && i < 10; i++) {
      turn = await play({ kind: 'choice', state: turn.state, option: 0 }, EPISODE, locale)
    }
    expect(turn.next.kind).toBe('ending')
    expect(turn.act.now).toBe(turn.act.total)
  })

  test('rejects positions and answers the story does not have', async () => {
    const { state } = await play({ kind: 'start' })
    const rejected = [
      { kind: 'choice', state: { ...state, nodeId: 'nowhere' }, option: 0 },
      { kind: 'choice', state: { ...state, bonds: {} }, option: 0 },
      { kind: 'choice', state, option: 3 },
      { kind: 'say', state, text: 'ก'.repeat(400) },
    ]
    for (const move of rejected) expect((await post(move)).status).toBe(409)
    expect((await post({ kind: 'jump' })).status).toBe(400)
    expect((await post({ kind: 'start' }, 'no-such-episode')).status).toBe(404)
  })
})
