import { describe, expect, it, vi } from 'vitest'
import {
  computeDeltaNodes,
  createTranslationMemory,
  translationMemoryKey,
} from '../src/domain/translationMemory.ts'

describe('Global Translation Memory (content-addressed + singleflight)', () => {
  it('reuses cached translations for $0 and coalesces concurrent callers into 1 LLM call', async () => {
    const tm = createTranslationMemory(10)
    const translate = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 20))
      return '오늘 밤 계약서를 다시 확인해요.'
    })

    const [a, b, c] = await Promise.all([
      tm.getOrTranslate('th', 'ko', 'คืนนี้ตรวจสัญญาอีกรอบนะ', translate),
      tm.getOrTranslate('th', 'ko', 'คืนนี้ตรวจสัญญาอีกรอบนะ', translate),
      tm.getOrTranslate('th', 'ko', 'คืนนี้ตรวจสัญญาอีกรอบนะ', translate),
    ])

    expect(translate).toHaveBeenCalledTimes(1)
    expect(a.text).toBe('오늘 밤 계약서를 다시 확인해요.')
    expect(b.text).toBe(a.text)
    expect(c.text).toBe(a.text)
    expect(tm.stats().coalesced).toBe(2)

    const hit = await tm.getOrTranslate('th', 'ko', 'คืนนี้ตรวจสัญญาอีกรอบนะ', translate)
    expect(hit.source).toBe('cache')
    expect(translate).toHaveBeenCalledTimes(1)
  })

  it('produces identical keys across NFC/whitespace normalization', () => {
    expect(translationMemoryKey('th', 'ja', '  雨の夜  ')).toBe(
      translationMemoryKey('TH', 'JA', '雨の夜'),
    )
  })

  it('evicts oldest entries cleanly when exceeding LRU bound', () => {
    const tm = createTranslationMemory(2)
    tm.set('en', 'ja', 'one', '一')
    tm.set('en', 'ja', 'two', '二')
    tm.set('en', 'ja', 'three', '三')
    expect(tm.get('en', 'ja', 'one')).toBeNull()
    expect(tm.get('en', 'ja', 'two')).toBe('二')
    expect(tm.get('en', 'ja', 'three')).toBe('三')
  })
})

describe('Delta Retranslation (per-node sourceHash diff)', () => {
  it('marks only edited or newly added nodes as changed', () => {
    const first = computeDeltaNodes(
      {},
      { 'n-01': 'Opening line', 'n-02': 'Climax line', 'n-03': 'Ending line' },
    )
    expect(first.changedIds).toEqual(['n-01', 'n-02', 'n-03'])

    const second = computeDeltaNodes(first.nextHashes, {
      'n-01': 'Opening line',
      'n-02': 'Climax line — REVISED!',
      'n-03': 'Ending line',
      'n-04': 'Bonus epilogue',
    })
    expect(second.unchangedIds).toEqual(['n-01', 'n-03'])
    expect(second.changedIds).toEqual(['n-02', 'n-04'])
  })
})
