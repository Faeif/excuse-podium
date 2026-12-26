import { beforeEach, expect, test, vi } from 'vitest'
import { rememberSaid, saidElsewhere } from './saidBefore.ts'

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  })
})

test('the latest excuse of each other story comes back, newest first', () => {
  rememberSaid('train', 'The pillow was calling my name')
  rememberSaid('dorm', 'The chicken walked out by itself')
  rememberSaid('train', 'Somebody had to keep the bed warm')
  rememberSaid('court', 'I object to all of this, my lord')
  expect(saidElsewhere('court')).toEqual([
    'Somebody had to keep the bed warm',
    'The chicken walked out by itself',
  ])
})

test('very short answers and broken storage are no memories', () => {
  rememberSaid('train', 'no')
  expect(saidElsewhere('court')).toEqual([])
  localStorage.setItem('ep.said.v1', '{oops')
  expect(saidElsewhere('court')).toEqual([])
})
