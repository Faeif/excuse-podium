import type { StoryChatMessage } from '@ep/contracts'
import { expect, test } from 'vitest'
import { historyFor } from './chatHistory.ts'

const LONG = 'ก'.repeat(3000)
const talk = (length: number): StoryChatMessage[] =>
  Array.from({ length }, (_, i) => ({ from: i % 2 ? 'ai' : 'creator', text: `${i} ${LONG}` }))
const textOf = ({ content }: { content: unknown }) =>
  typeof content === 'string' ? content : (content as { text: string }[])[0]?.text

test('a short talk is passed on whole, and marked where the next turn will start again', () => {
  const history = historyFor(talk(4))
  expect(history.map(textOf)).toEqual(talk(4).map(({ text }) => text))
  expect(history.map(({ content }) => typeof content)).toEqual([
    'string',
    'string',
    'string',
    'object',
  ])
  expect(historyFor([])).toEqual([])
})

test('a long talk keeps its newest messages whole and the gist of the rest', () => {
  const lengths = historyFor(talk(40)).map((message) => textOf(message)?.length ?? 0)
  expect(lengths.slice(-12).every((length) => length > 3000)).toBe(true)
  expect(lengths.slice(0, 20).every((length) => length < 700)).toBe(true)
})

test('nearly every turn begins with exactly what the turn before was made of', () => {
  let same = 0
  for (let n = 20; n < 58; n += 2) {
    const [now, next] = [historyFor(talk(n)).map(textOf), historyFor(talk(n + 2)).map(textOf)]
    if (JSON.stringify(next.slice(0, n)) === JSON.stringify(now)) same++
  }
  expect(same).toBeGreaterThanOrEqual(15)
})
