import { beforeEach, expect, test } from 'vitest'
import { addMessages, forgetChats, messagesLeft, readChats } from './chatStore.ts'

const mine = (text: string) => ({ mine: true as const, text })

beforeEach(() => {
  const kept = new Map<string, string>()
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
      removeItem: (key: string) => kept.delete(key),
    },
  })
})

test('every stop of the story has battery for five messages, replies not counted', () => {
  for (const text of ['ก', 'ข']) addMessages('story', 'mom', [mine(text)], 'kitchen')
  const chats = addMessages('story', 'mom', [{ text: 'อะไร' }], 'kitchen')
  expect(messagesLeft(chats, 'kitchen')).toBe(3)
  expect(messagesLeft(chats, 'yard')).toBe(5)
  const later = addMessages('story', 'dad', [mine('ค')], 'yard')
  expect(messagesLeft(later, 'yard')).toBe(4)
  expect(later.threads.mom).toHaveLength(3)
})

test('a new game starts with an empty phone', () => {
  addMessages('story', 'mom', [mine('ก')], 'kitchen')
  forgetChats('story')
  expect(readChats('story').threads).toEqual({})
})
