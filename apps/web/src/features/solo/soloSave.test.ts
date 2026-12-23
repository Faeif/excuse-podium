import type { SoloTurnResponse } from '@ep/contracts'
import { beforeEach, expect, test, vi } from 'vitest'
import { dropSoloTurn, readSoloSave, saveSoloTurn } from './soloSave.ts'

const place = { name: 'ตลาด', backdrop: 'bg.classroom' }
const turn: SoloTurnResponse = {
  title: 'เรื่อง',
  state: { nodeId: 'answer-1', bonds: { boss: 0 }, clues: [], flags: [], usedWords: [] },
  act: { now: 1, total: 5 },
  cast: [{ id: 'boss', name: 'บอส', portrait: 'cast.boss' }],
  meters: [],
  beats: [{ say: 'เริ่มเรื่อง', place }],
  next: { kind: 'answer', prompt: 'ตอบยังไง', options: [] },
} as SoloTurnResponse
const ending = (id: string): SoloTurnResponse => ({
  ...turn,
  next: { kind: 'ending', id, tone: 'good', title: 'รอด', text: 'จบแบบรอด' },
})

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  })
})

test('an unfinished story can be resumed and a finished one starts over', () => {
  expect(saveSoloTurn('s01-a', turn)).toBe(false)
  expect(readSoloSave('s01-a').turn?.state.nodeId).toBe('answer-1')
  expect(saveSoloTurn('s01-a', ending('ending-busted'))).toBe(true)
  expect(readSoloSave('s01-a')).toEqual({ endings: ['ending-busted'] })
})

test('an ending counts as new only once and each story keeps its own', () => {
  saveSoloTurn('s01-a', ending('ending-busted'))
  expect(saveSoloTurn('s01-a', ending('ending-busted'))).toBe(false)
  expect(saveSoloTurn('s01-a', ending('ending-secret'))).toBe(true)
  expect(readSoloSave('s01-a').endings).toEqual(['ending-busted', 'ending-secret'])
  expect(readSoloSave('s01-b').endings).toEqual([])
})

test('starting over keeps the endings already found', () => {
  saveSoloTurn('s01-a', ending('ending-busted'))
  saveSoloTurn('s01-a', turn)
  dropSoloTurn('s01-a')
  expect(readSoloSave('s01-a')).toEqual({ endings: ['ending-busted'] })
})

test('a damaged save is ignored', () => {
  localStorage.setItem('ep.solo.v1.s01-a', '{"endings":"x"}')
  expect(readSoloSave('s01-a')).toEqual({ endings: [] })
  localStorage.setItem('ep.solo.v1.s01-a', '{broken')
  expect(readSoloSave('s01-a')).toEqual({ endings: [] })
})
