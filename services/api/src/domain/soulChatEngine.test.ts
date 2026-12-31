import { describe, expect, it } from 'vitest'
import {
  evaluateLorebookEntries,
  parseSoulMetaTrailer,
  type SoulLorebookEntry,
} from './soulChatEngine.ts'

describe('soulChatEngine (Wave 4A)', () => {
  it('parses and strips zero-extra-cost <<<META>>> trailer cleanly', () => {
    const raw =
      '*He sets the clipboard down with a sharp click.* "Still awake at 2 AM?"\n<<<META:{"mood":"blush","heart":8,"trust":5,"choices":["Admit it","Tease him back"],"memoryFact":"{{user}} stayed awake at 2 AM"}>>>'
    const parsed = parseSoulMetaTrailer(raw)
    expect(parsed.text).toBe(
      '*He sets the clipboard down with a sharp click.* "Still awake at 2 AM?"',
    )
    expect(parsed.meta.mood).toBe('blush')
    expect(parsed.meta.heart).toBe(8)
    expect(parsed.meta.trust).toBe(5)
    expect(parsed.meta.choices).toEqual(['Admit it', 'Tease him back'])
    expect(parsed.meta.memoryFact).toBe('{{user}} stayed awake at 2 AM')
  })

  it('enforces RPG Lorebook keywords, probability, sticky turns, and cooldown turns', () => {
    const entries: SoulLorebookEntry[] = [
      {
        id: 'secret-ward',
        title: 'Ward 4 Secret',
        keywords: ['ward 4', 'ชั้น 4'],
        content: 'Nat secretly transferred to Ward 4 to watch over you.',
        probability: 100,
        stickyTurns: 2,
        cooldownTurns: 2,
      },
      {
        id: 'rare-event',
        title: 'Thunderstorm',
        keywords: ['rain'],
        content: 'The power flickers during heavy rain.',
        probability: 20,
      },
    ]

    // Turn 1: matches "ชั้น 4" -> triggers & becomes sticky for turns 2..3
    const t1 = evaluateLorebookEntries(
      entries,
      'ทำไมคุณมาอยู่ชั้น 4 ตอนดึก',
      { turn: 1, stickyUntil: {}, cooldownUntil: {} },
      () => 0.9,
    )
    expect(t1.active.map((e) => e.id)).toEqual(['secret-ward'])

    // Turn 2: no keyword, still active via sticky!
    const t2 = evaluateLorebookEntries(entries, 'hello', t1.nextState, () => 0.9)
    expect(t2.active.map((e) => e.id)).toEqual(['secret-ward'])

    // Turn 3: still sticky
    const t3 = evaluateLorebookEntries(entries, 'hello', t2.nextState, () => 0.9)
    expect(t3.active.map((e) => e.id)).toEqual(['secret-ward'])

    // Turn 4: sticky expired, now on cooldown (4..5) even if keyword appears!
    const t4 = evaluateLorebookEntries(entries, 'ชั้น 4 อีกแล้ว', t3.nextState, () => 0.9)
    expect(t4.active).toEqual([])

    // Rare probability entry triggers when rand <= 0.2
    const tRare = evaluateLorebookEntries(
      entries,
      'heavy rain outside',
      { turn: 1, stickyUntil: {}, cooldownUntil: {} },
      () => 0.1,
    )
    expect(tRare.active.map((e) => e.id)).toEqual(['rare-event'])
  })
})
