import type { SavedStory } from '@ep/contracts'
import { blankStory } from '@ep/contracts/story-edit'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const versions = vi.hoisted(() => new Map<string, string>())
vi.mock('../create/madeStories.ts', () => ({ versionOf: (id: string) => versions.get(id) ?? null }))
const { keepDraft, withUnsaved } = await import('./unsavedDraft.ts')

const id = '55555555-5555-4555-8555-555555555555'
const draft = blankStory('th', { scene: 'ครัว', lead: 'แม่', meter: 'ความเชื่อ' })
const mine = { ...draft, title: 'ที่ยังไม่บันทึก' }
const saved: SavedStory = { id, slug: id, draft, finished: false, version: null }

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  })
  versions.set(id, 'v1')
})
afterEach(() => vi.unstubAllGlobals())

test('opens with what was not saved the last time', () => {
  expect(withUnsaved(saved)).toEqual({ story: draft, saved })
  keepDraft(id, mine)
  expect(withUnsaved(saved)).toEqual({ story: mine, saved })
})

test('a story that changed elsewhere wins, and the unsaved one is an undo away', () => {
  keepDraft(id, mine)
  versions.set(id, 'v2')
  expect(withUnsaved(saved)).toEqual({ story: draft, saved, before: mine })
  expect(withUnsaved(saved)).toEqual({ story: draft, saved })
})
