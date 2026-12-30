import { describe, expect, it } from 'vitest'
import {
  buildCompactSummary,
  classifyNewMemory,
  computeEbbinghausRecency,
  computeRelevance,
  computeSalience,
  formatMemoryPrefixLines,
  rankMemoriesForPrompt,
  type StoredMemory,
  tokenizeText,
} from '../src/domain/memoryEngine.ts'

const NOW = new Date('2026-12-30T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60_000)

function makeMemory(
  overrides: Partial<StoredMemory> & { id: string; content: string },
): StoredMemory {
  return {
    characterId: 'cop',
    kind: 'auto',
    importance: 3,
    visibility: 'private',
    accessCount: 0,
    lastAccessedAt: NOW,
    createdAt: NOW,
    ...overrides,
  }
}

describe('4-Tier Hybrid Memory Engine', () => {
  it('segments spaceless Thai text accurately via Intl.Segmenter + trigrams', () => {
    const q = tokenizeText('จ่าเป้ชอบกินชานมไข่มุกหวานน้อย')
    const relHit = computeRelevance(q, 'ผู้เล่นซื้อชานมไข่มุกมาฝากจ่าเป้')
    const relMiss = computeRelevance(q, 'วันนี้ฝนตกหนักที่สนามบิน')
    expect(relHit).toBeGreaterThan(0.35)
    expect(relHit).toBeGreaterThan(relMiss * 3)
  })

  it('models Ebbinghaus decay scaled by importance (trivial fades fast, core secrets stay)', () => {
    const trivialWeekOld = computeEbbinghausRecency(daysAgo(7), 1, NOW)
    const secretWeekOld = computeEbbinghausRecency(daysAgo(7), 5, NOW)
    expect(trivialWeekOld).toBeLessThan(0.15)
    expect(secretWeekOld).toBeGreaterThan(0.9)
  })

  it('boosts salience logarithmically with accessCount', () => {
    expect(computeSalience(3, 10)).toBeGreaterThan(computeSalience(3, 0))
    expect(computeSalience(5, 0)).toBeGreaterThan(computeSalience(1, 5))
  })

  it('always keeps pinned memories first and enforces Hiyam private/shared scoping', () => {
    const memories: StoredMemory[] = [
      makeMemory({ id: 'pin-1', kind: 'pin', content: 'ห้ามพูดเรื่องโดนัท', visibility: 'shared' }),
      makeMemory({
        id: 'priv-other',
        characterId: 'rival',
        visibility: 'private',
        content: 'แอบคุยลับเรื่องกาแฟเย็นกับคู่แข่ง',
        importance: 5,
      }),
      makeMemory({
        id: 'priv-self',
        characterId: 'cop',
        visibility: 'private',
        content: 'ผู้เล่นชอบกาแฟเย็นไม่หวาน',
        importance: 4,
      }),
      makeMemory({
        id: 'shared-1',
        characterId: 'rival',
        visibility: 'shared',
        content: 'ทุกคนเห็นใบเสร็จร้านโดนัทในฉากสอบปากคำ',
        importance: 4,
      }),
    ]

    const dmRank = rankMemoriesForPrompt(memories, {
      query: 'สั่งกาแฟเย็นให้หน่อย',
      channel: 'dm',
      activeCharacterId: 'cop',
      now: NOW,
    })
    expect(dmRank.pinned.map((m) => m.id)).toEqual(['pin-1'])
    expect(dmRank.ranked.map((m) => m.id)).toContain('priv-self')
    expect(dmRank.ranked.map((m) => m.id)).toContain('shared-1')
    expect(dmRank.ranked.map((m) => m.id)).not.toContain('priv-other')

    // Gossip-risk character in group scene can bridge private memories.
    const gossipRank = rankMemoriesForPrompt(memories, {
      query: 'กาแฟเย็น',
      channel: 'scene',
      activeCharacterId: 'cop',
      allowGossipPrivate: true,
      now: NOW,
    })
    expect(gossipRank.ranked.map((m) => m.id)).toContain('priv-other')
  })

  it('deduplicates identical facts and supersedes updated preferences (Mem0 pattern)', () => {
    const existing = [
      makeMemory({ id: 'm1', kind: 'semantic', content: 'ผู้เล่นชอบกินกาแฟเย็นไม่หวานทุกเช้า' }),
    ]
    expect(classifyNewMemory('ผู้เล่นชอบกินกาแฟเย็นไม่หวานทุกเช้า', existing)).toEqual({
      action: 'skip',
    })
    expect(classifyNewMemory('ผู้เล่นชอบกินกาแฟเย็นหวานน้อยตอนเช้า', existing)).toEqual({
      action: 'supersede',
      targetId: 'm1',
    })
    expect(classifyNewMemory('ผู้เล่นเลี้ยงแมวส้มชื่อถุงทอง', existing)).toEqual({
      action: 'add',
    })
  })

  it('formats memory prefix strictly within the token/character budget', () => {
    const lines = formatMemoryPrefixLines({
      playerPersona: 'นักสืบมือใหม่ขี้สงสัย',
      summary: 'คุยกันเรื่องโดนัทที่หายไป',
      pinned: [makeMemory({ id: 'p1', kind: 'pin', content: 'ชื่อเล่น ต้น' })],
      ranked: Array.from({ length: 12 }, (_, i) =>
        makeMemory({ id: `r${i}`, content: `ความทรงจำสำคัญลำดับที่ ${i} `.repeat(4) }),
      ),
      maxChars: 500,
    })
    const total = lines.reduce((sum, l) => sum + l.text.length, 0)
    expect(total).toBeLessThanOrEqual(500)
    expect(lines[0]?.text).toContain('[Player Persona]')
    expect(lines[1]?.text).toContain('[Story So Far]')
  })

  it('compresses long exchanges into a bounded rolling summary', () => {
    const summary = buildCompactSummary(
      'Earlier summary',
      Array.from({ length: 10 }, (_, i) => ({
        sender: i % 2 === 0 ? 'player' : 'Sergeant Pe',
        body: `Message number ${i} discussing the missing donut evidence`,
      })),
      200,
    )
    expect(summary.length).toBeLessThanOrEqual(200)
  })
})
