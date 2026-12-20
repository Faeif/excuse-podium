import { describe, expect, test } from 'vitest'
import {
  COIN_METER_FULL,
  countFilledSegments,
  getCoinMeterState,
} from '../../src/components/CoinEnergyBar.tsx'
import { checkinRewardForDay } from '../../src/components/CoinShopModal.tsx'
import {
  CatalogResponse,
  claimedCheckinDays,
  formatPackPrice,
  WalletEnvelope,
} from '../../src/lib/billing.ts'
import { buildFakeLiveDemoPayload } from '../../src/lib/fakeRoom.ts'
import {
  canSendToThread,
  countTotalUnreadDms,
  isChattyRisk,
  sanitizeDmMessage,
  sliceByCodePoints,
} from '../../src/voice/InGamePhoneDrawer.tsx'
import { getLiveInputMultiplier, getMicLockLabel } from '../../src/voice/LiveTalkStage.tsx'
import { buildCheckoutReturnPath } from '../../src/voice/useCoinWallet.ts'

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

describe('Coin wallet HUD, unlocked DM and on-demand voice note', () => {
  test('CoinEnergyBar maps balance to healthy / low / critical and caps the tank at 100', () => {
    expect(getCoinMeterState(100)).toBe('healthy')
    expect(getCoinMeterState(30)).toBe('healthy')
    expect(getCoinMeterState(29)).toBe('low')
    expect(getCoinMeterState(10)).toBe('low')
    expect(getCoinMeterState(9)).toBe('critical')
    expect(getCoinMeterState(0)).toBe('critical')

    expect(countFilledSegments(0)).toBe(0)
    expect(countFilledSegments(1)).toBe(1)
    expect(countFilledSegments(55)).toBe(6)
    expect(countFilledSegments(COIN_METER_FULL)).toBe(10)
    expect(countFilledSegments(1200)).toBe(10)
    expect(countFilledSegments(-5)).toBe(0)
  })

  test('DM text chat is unlocked well past the old 2-turn cap, with suspicion as the risk', () => {
    const thread = buildFakeLiveDemoPayload().dmThreads[0]
    expect(thread?.maxTurns).toBe(30)
    expect(canSendToThread({ turnsUsed: 2, maxTurns: 30 }, 0)).toBe(true)
    expect(canSendToThread({ turnsUsed: 29, maxTurns: 30 }, 0)).toBe(true)
    expect(canSendToThread({ turnsUsed: 30, maxTurns: 30 }, 5)).toBe(false)

    expect(isChattyRisk({ turnsUsed: 0, isGossipRisk: true })).toBe(false)
    expect(isChattyRisk({ turnsUsed: 1, isGossipRisk: true })).toBe(true)
    expect(isChattyRisk({ turnsUsed: 2, isGossipRisk: false })).toBe(false)
    expect(isChattyRisk({ turnsUsed: 3, isGossipRisk: false })).toBe(true)
  })

  test('daily check-in strip counts claimed days and pays the day-7 gift', () => {
    const checkin = { dailyCoins: 20, day7BonusCoins: 50 }
    expect(checkinRewardForDay(1, checkin)).toBe(20)
    expect(checkinRewardForDay(6, checkin)).toBe(20)
    expect(checkinRewardForDay(7, checkin)).toBe(70)

    expect(claimedCheckinDays({ checkinStreak: 0, canClaimDaily: true })).toBe(0)
    expect(claimedCheckinDays({ checkinStreak: 3, canClaimDaily: true })).toBe(3)
    expect(claimedCheckinDays({ checkinStreak: 3, canClaimDaily: false })).toBe(3)
    expect(claimedCheckinDays({ checkinStreak: 7, canClaimDaily: false })).toBe(7)
    // After a full week the next claim restarts at day 1
    expect(claimedCheckinDays({ checkinStreak: 7, canClaimDaily: true })).toBe(0)
  })

  test('checkout returns to the same room URL with secret token and Stripe params stripped', () => {
    expect(
      buildCheckoutReturnPath('/j/R327', '?phase=LIVE&token=abc.def&topup=success&pack=party_89'),
    ).toBe('/j/R327?phase=LIVE')
    expect(buildCheckoutReturnPath('/j/R327', '?topup=cancel')).toBe('/j/R327')
  })

  test('parses wallet / 402 bodies and catalog at the boundary; rejects malformed data', () => {
    const wallet = buildFakeLiveDemoPayload().wallet
    expect(
      WalletEnvelope.parse({ error: 'QUOTA_EXCEEDED', requiredCoins: 2, wallet }).wallet,
    ).toEqual(wallet)
    expect(WalletEnvelope.safeParse({ wallet: { ...wallet, totalBalance: '100' } }).success).toBe(
      false,
    )
    expect(
      CatalogResponse.safeParse({
        currency: 'thb',
        costs: { voiceNote: 2, liveVoiceTick12s: 2 },
        checkin: { dailyCoins: 20, day7BonusCoins: 50 },
        packs: [{ id: 'hacker_pack' }],
      }).success,
    ).toBe(false)

    expect(formatPackPrice(89, 'thb', 'en')).toContain('89')
    expect(formatPackPrice(2.99, 'usd', 'en')).toBe('$2.99')
  })
})
