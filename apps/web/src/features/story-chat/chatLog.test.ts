import type { StoryChange } from '@ep/contracts/story-tools'
import { describe, expect, test } from 'vitest'
import { type AiEntry, addStep, forAi, textOf } from './chatLog.ts'

const empty: AiEntry = { id: 'a', from: 'ai', since: 0, steps: [] }
const change: StoryChange = { part: 'scene', id: 'scene-1', did: 'added', name: 'ครัว' }

describe('an answer that is still coming in', () => {
  test('keeps thoughts, words and changes in order, and times each thought', () => {
    const entry = [
      { kind: 'thought', text: 'แม่ควร' } as const,
      { kind: 'thought', text: 'โกรธ' } as const,
      { kind: 'text', text: 'เริ่มจาก' } as const,
      { kind: 'text', text: 'ครัวนะ' } as const,
      { kind: 'change', change } as const,
      { kind: 'text', text: 'เสร็จแล้ว' } as const,
    ].reduce<AiEntry>((so, step, i) => addStep(so, step, i * 1000), {
      ...empty,
      doing: 'put_scene',
    })
    expect(entry.steps).toEqual([
      { kind: 'thought', text: 'แม่ควรโกรธ', since: 0, ms: 2000 },
      { kind: 'text', text: 'เริ่มจากครัวนะ' },
      { kind: 'change', change },
      { kind: 'text', text: 'เสร็จแล้ว' },
    ])
    expect(entry.doing).toBeUndefined()
    expect(textOf(entry)).toBe('เริ่มจากครัวนะ\n\nเสร็จแล้ว')
  })

  test('the AI is reminded of what was said, not of what it thought', () => {
    const only = addStep(empty, { kind: 'thought', text: 'อืม' }, 0)
    expect(forAi([{ id: 'q', from: 'creator', text: 'หวัดดี' }, only])).toEqual([
      { from: 'creator', text: 'หวัดดี' },
    ])
  })
})
