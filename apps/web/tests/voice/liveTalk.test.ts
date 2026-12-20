import { describe, expect, test } from 'vitest'
import {
  canSendToThread,
  countTotalUnreadDms,
  sanitizeDmMessage,
  sliceByCodePoints,
} from '../../src/voice/InGamePhoneDrawer.tsx'
import { getLiveInputMultiplier, getMicLockLabel } from '../../src/voice/LiveTalkStage.tsx'

describe('InGamePhoneDrawer & LiveTalkStage helpers (#29 AI-04)', () => {
  test('enforces whisper quota, unread count, Thai Sara-Am normalization, and code-point slicing', () => {
    expect(countTotalUnreadDms([{ unreadCount: 1 }, { unreadCount: 2 }, { unreadCount: -1 }])).toBe(
      3,
    )

    expect(canSendToThread({ turnsUsed: 0, maxTurns: 2 }, 1)).toBe(true)
    expect(canSendToThread({ turnsUsed: 0, maxTurns: 2 }, 0)).toBe(false)
    expect(canSendToThread({ turnsUsed: 1, maxTurns: 2 }, 0)).toBe(true)
    expect(canSendToThread({ turnsUsed: 2, maxTurns: 2 }, 2)).toBe(false)

    // Control chars + invisible chars + decomposed Sara-Am (\u0e4d\u0e32 -> \u0e33)
    expect(sanitizeDmMessage('  ค\u0e4d\u0e32\u0007ลับ\u200b   มาก  ')).toBe('คำ ลับ มาก')
    expect(sanitizeDmMessage('\u200b\u0007   ')).toBe('')

    // Emoji surrogate pair never split mid-character
    expect(sliceByCodePoints('😭😭😭', 2)).toBe('😭😭')
  })

  test('computes input multipliers and mic-lock/barge-in labels cleanly', () => {
    expect(getLiveInputMultiplier('voice')).toBe(1.0)
    expect(getLiveInputMultiplier('text')).toBe(0.9)
    expect(getLiveInputMultiplier('choice')).toBe(0.6)

    expect(
      getMicLockLabel({
        isConnected: false,
        canSpeak: true,
        isUserSpeaking: false,
        isAiSpeaking: false,
      }),
    ).toContain('เชื่อมต่อ')

    expect(
      getMicLockLabel({
        isConnected: true,
        canSpeak: true,
        isUserSpeaking: true,
        isAiSpeaking: false,
      }),
    ).toContain('กำลังฟัง')

    expect(
      getMicLockLabel({
        isConnected: true,
        canSpeak: false,
        isUserSpeaking: false,
        isAiSpeaking: true,
        canBargeIn: true,
      }),
    ).toContain('แทรกได้ทันที')

    expect(
      getMicLockLabel({
        isConnected: true,
        canSpeak: false,
        isUserSpeaking: false,
        isAiSpeaking: true,
        canBargeIn: false,
      }),
    ).not.toContain('แทรกได้ทันที')

    expect(
      getMicLockLabel({
        isConnected: true,
        canSpeak: false,
        isUserSpeaking: false,
        isAiSpeaking: false,
        activeSpeakerName: 'บอส',
      }),
    ).toContain('บอส')
  })
})
