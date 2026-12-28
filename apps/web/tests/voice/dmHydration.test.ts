import { describe, expect, it } from 'vitest'
import type { DmContactThread } from '../../src/voice/InGamePhoneDrawer.tsx'
import { mergePersistedDmHistory } from '../../src/voice/useLiveTalkSession.ts'

describe('mergePersistedDmHistory', () => {
  it('hydrates persisted DM messages and unlocked card onto initial threads without losing unsaved local turns', () => {
    const baseThreads: DmContactThread[] = [
      {
        characterId: 'captain-joke',
        characterName: 'กัปตันมุก',
        roleLabel: 'เพื่อนร่วมทีม',
        unreadCount: 1,
        turnsUsed: 0,
        maxTurns: 30,
        quickReplies: ['ช่วยหน่อย'],
        messages: [{ id: 'local-new-p', sender: 'player', text: 'ข้อความใหม่ล่าสุด' }],
      },
      {
        characterId: 'gossip-queen',
        characterName: 'เจ๊เม้าท์',
        roleLabel: 'สายเม้าท์',
        unreadCount: 0,
        turnsUsed: 0,
        maxTurns: 30,
        quickReplies: [],
        messages: [],
      },
    ]

    const merged = mergePersistedDmHistory(baseThreads, {
      roomCode: 'R327',
      sceneId: 'classroom-r301',
      whispersRemaining: 9,
      suspicionRisk: 18,
      jealousyAlert: null,
      threads: [
        {
          targetCharacterId: 'captain-joke',
          turnsUsed: 2,
          unlockedCardTitle: 'Alibi: กัปตันมุก',
          messages: [
            {
              id: 'dm_1-p',
              sender: 'player',
              text: 'ช่วยแถเรื่องเซิร์ฟเวอร์หน่อย',
              createdAt: '2026-12-21T00:00:00.000Z',
            },
            {
              id: 'dm_1-n',
              sender: 'npc',
              text: '*ยิ้มมุมปาก* "จัดไปเพื่อน!"',
              createdAt: '2026-12-21T00:00:01.000Z',
            },
          ],
        },
      ],
    })

    expect(merged[0]?.turnsUsed).toBe(3)
    expect(merged[0]?.unlockedCardTitle).toBe('Alibi: กัปตันมุก')
    expect(merged[0]?.messages.map((m) => m.id)).toEqual(['dm_1-p', 'dm_1-n', 'local-new-p'])
    expect(merged[1]?.messages).toEqual([])
  })
})
