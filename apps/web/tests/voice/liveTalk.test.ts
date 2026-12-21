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
  extractSpokenDialogueOnly,
  normalizePromoCode,
  parseDualToneMessage,
  RedeemCodeResponse,
  RedeemConflictResponse,
  renderPlayerTemplate,
  StageLoreResponse,
} from '../../src/lib/storyFormat.ts'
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

const WALLET = {
  paidBalance: 0,
  promoBalance: 150,
  totalBalance: 150,
  liveMinutesRemaining: 10,
  promoExpiresAt: null,
  canClaimDaily: true,
  checkinStreak: 0,
  firstTopupAvailable: true,
  passActiveUntil: null,
}

describe('storyFormat browser mirror (dual-tone, {{player}}, promo, lore)', () => {
  test('renderPlayerTemplate fills every placeholder, strips invisible chars, and falls back', () => {
    expect(renderPlayerTemplate('{{player}} vs {{ user }} vs {{PLAYER}}', 'Tonkla')).toBe(
      'Tonkla vs Tonkla vs Tonkla',
    )
    expect(renderPlayerTemplate('Hi {{player}}', ' Ton\u200bkla\u0007 ')).toBe('Hi Tonkla')
    expect(renderPlayerTemplate('Hi {{player}}', '   ', 'Player')).toBe('Hi Player')
    expect(renderPlayerTemplate('Hi {{player}}', 'x'.repeat(50))).toBe(`Hi ${'x'.repeat(32)}`)
  })

  test('parseDualToneMessage splits scene header, narration, speaker quote, and inline mix', () => {
    const raw = [
      '\u0E2A\u0E16\u0E32\u0E19\u0E17\u0E35\u0E48: R301 · 09:05',
      '*sets the mug down* "Where is the repo?" he sighs',
      'Ajarn Pae: "Explain, now!"',
    ].join('\n')
    expect(parseDualToneMessage(raw)).toEqual([
      { kind: 'scene_header', text: '\u0E2A\u0E16\u0E32\u0E19\u0E17\u0E35\u0E48: R301 · 09:05' },
      { kind: 'narration', text: 'sets the mug down' },
      { kind: 'dialogue', speaker: null, text: 'Where is the repo?' },
      { kind: 'narration', text: 'he sighs' },
      { kind: 'dialogue', speaker: 'Ajarn Pae', text: 'Explain, now!' },
    ])
    expect(parseDualToneMessage('— Part 1 —')).toEqual([{ kind: 'scene_header', text: 'Part 1' }])
    expect(parseDualToneMessage('plain fast DM')).toEqual([
      { kind: 'dialogue', speaker: null, text: 'plain fast DM' },
    ])
    expect(parseDualToneMessage('line one\nline two').map((s) => s.kind)).toEqual([
      'narration',
      'narration',
    ])
    expect(parseDualToneMessage('   ')).toEqual([])
  })

  test('extractSpokenDialogueOnly never sends narration or headers to TTS', () => {
    expect(
      extractSpokenDialogueOnly(
        'Location: Rooftop\n*whispers* "I saw you." *smirks*\nMind: "Explain!"',
      ),
    ).toBe('I saw you. Explain!')
    expect(extractSpokenDialogueOnly('just talking')).toBe('just talking')
    expect(extractSpokenDialogueOnly('*smiles*\n*leaves*')).toBe('')
  })

  test('normalizePromoCode uppercases and strips unsafe characters', () => {
    expect(normalizePromoCode(' r301-demo!<script> ')).toBe('R301-DEMOSCRIPT')
    expect(normalizePromoCode('a'.repeat(40))).toHaveLength(24)
  })

  test('RedeemCodeResponse / RedeemConflictResponse parse server bodies and reject junk', () => {
    const ok = RedeemCodeResponse.parse({
      redeemed: true,
      code: 'R301DEMO',
      coinsAwarded: 50,
      wallet: WALLET,
    })
    expect(ok.coinsAwarded).toBe(50)
    expect(
      RedeemCodeResponse.safeParse({ redeemed: false, code: 'X', coinsAwarded: 1, wallet: null })
        .success,
    ).toBe(false)
    expect(
      RedeemCodeResponse.safeParse({ redeemed: true, code: 'X', coinsAwarded: -5, wallet: null })
        .success,
    ).toBe(false)
    expect(
      RedeemConflictResponse.parse({ error: 'QUOTA_EXCEEDED', status: 'exhausted', wallet: null })
        .status,
    ).toBe('exhausted')
  })

  test('StageLoreResponse accepts public lore and rejects out-of-range meters', () => {
    const scene = {
      id: 'late-demo',
      labelTh: 'a',
      labelEn: 'Late',
      locationHeaderTh: 'a',
      locationHeaderEn: 'Location: R301',
      introTh: 'a',
      introEn: 'Ajarn: "{{player}}?"',
    }
    const lore = {
      stageId: 'classroom-r301',
      bgmTitleTh: 'a',
      bgmTitleEn: 'Tension',
      bgmDefaultVolume: 35,
      relationship: {
        primaryLabelTh: 'a',
        primaryLabelEn: 'Trust',
        primaryValue: 45,
        secondaryLabelTh: 'a',
        secondaryLabelEn: 'Survival',
        secondaryValue: 30,
        statusTh: 'a',
        statusEn: 'Under Scrutiny',
      },
      openingScenes: [scene],
      supportingCast: [
        {
          characterId: 'gossip-queen',
          roleTh: 'a',
          roleEn: 'Gossip',
          bioTh: 'a',
          bioEn: 'b',
          secretTipTh: 'a',
          secretTipEn: 'c',
          isGossipRisk: true,
        },
      ],
    }
    expect(StageLoreResponse.parse({ lore }).lore.openingScenes[0]?.id).toBe('late-demo')
    const bad = { ...lore, relationship: { ...lore.relationship, primaryValue: 140 } }
    expect(StageLoreResponse.safeParse({ lore: bad }).success).toBe(false)
  })
})
