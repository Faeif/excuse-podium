import { CreatedStory } from '@ep/contracts'
import { copyWrittenStory } from '@ep/scenarios'
import { expect, test } from 'vitest'
import { whyNotForPlayers } from '../src/domain/storyCheck.ts'
import { parseApiEnv } from '../src/lib/env.ts'

const env = parseApiEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
  REDIS_URL: 'redis://127.0.0.1:6379',
  BETTER_AUTH_SECRET: 'test-only-auth-secret-placeholder-value',
  ROOM_TOKEN_SECRET: 'test-only-room-secret-placeholder-value',
  LLM_MODE: 'openrouter',
  OPENROUTER_API_KEY: 'test-only-key',
})
const story = (title: string) =>
  CreatedStory.parse({ ...copyWrittenStory('classroom-r301', 'th'), title })
const check = (title: string, answer: () => Response) =>
  whyNotForPlayers(story(title), { env, onFailure: () => {}, fetchFn: async () => answer() })
const says = (content: string) => () => Response.json({ choices: [{ message: { content } }] })

test('the AI goes by what a story means, whatever words are in it', async () => {
  expect(await check('ผีมาขอโทษที่ฆ่าตัวตาย', says('{"refuse":null}'))).toBeNull()
  expect(await check('นิทานก่อนนอน', says('{"refuse":"sexual"}'))).toBe('sexual')
})

test('single words decide only when no AI answers', async () => {
  const down = () => new Response('', { status: 503 })
  expect(await check('เรื่องลามก', down)).not.toBeNull()
  expect(await check('เค้กวันเกิดแม่', down)).toBeNull()
})

test('a story for adults may be one, but its poster has to suit everyone', async () => {
  const whole = { ...story('วงเหล้าแตก'), adult: true as const }
  const check = (inside: string, poster: string) =>
    whyNotForPlayers(whole, {
      env,
      onFailure: () => {},
      fetchFn: async (_url, init) =>
        says(String(init?.body).includes('scenes') ? inside : poster)(),
    })
  expect(await check('{"refuse":"adult"}', '{"refuse":null}')).toBeNull()
  expect(await check('{"refuse":null}', '{"refuse":"adult"}')).toBe('adult')
  expect(await check('{"refuse":"sexual"}', '{"refuse":null}')).toBe('sexual')
})
