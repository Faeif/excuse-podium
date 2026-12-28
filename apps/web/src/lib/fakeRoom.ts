import {
  GameRules,
  type RoomPhase,
  type RoomSnapshot,
  type SSEEvent,
  type TurnResponse,
} from '@ep/contracts'
import rulesJson from '../../../../packages/scenarios/rules.json' with { type: 'json' }
import { stagesIn } from '../content.ts'
import type { WalletView } from './billing.ts'

/** The pretend room is a Thai one. */
const FAKE_STAGES = stagesIn('th')

export type FakeDisplayPhase = RoomPhase | 'RECORD' | 'LIVE'

export const FAKE_PHASE_ORDER: readonly FakeDisplayPhase[] = [
  'LOBBY',
  'EYECATCH',
  'SABOTAGE',
  'CHALLENGE',
  'PREP',
  'TWIST',
  'RECORD',
  'SHOWTIME',
  'LIVE',
  'RUNOFF',
  'RESULTS',
  'CLOSED',
]

export function isFakeRoomEnabled(search: string): boolean {
  const params = new URLSearchParams(search)
  return import.meta.env.DEV && params.get('fake') === '1'
}

function fakePhaseDeadline(phase: RoomPhase, rules: GameRules, now: number): number | null {
  const seconds: Partial<Record<RoomPhase, number>> = {
    EYECATCH: rules.seconds.eyecatch,
    SABOTAGE: rules.seconds.sabotage,
    PREP: rules.seconds.prep,
    TWIST: rules.seconds.twist,
    CHALLENGE: rules.seconds.challengePick,
    SHOWTIME: rules.seconds.record,
    RUNOFF: rules.seconds.sabotage,
  }
  const duration = seconds[phase]
  return duration === undefined ? null : now + duration * 1000
}

export function buildFakeRoomSnapshot(
  code = 'R327',
  stageId = 'classroom-r301',
  phase: RoomPhase = 'LOBBY',
): RoomSnapshot {
  const rules = GameRules.parse(rulesJson)
  const now = Date.now()
  return {
    code: /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/.test(code.toUpperCase())
      ? code.toUpperCase()
      : 'R327',
    mode: 'party',
    locale: 'th',
    stageId,
    situationId: 's1',
    twistId: 't01',
    phase,
    seq: 1,
    serverNow: now,
    phaseEndsAt: fakePhaseDeadline(phase, rules, now),
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บอส', connected: true },
      { id: 'def-2', seat: 2, role: 'defendant', displayName: 'มายด์', connected: true },
      { id: 'def-3', seat: 3, role: 'bot', displayName: 'Bot Nova', connected: true },
      { id: 'jury-1', seat: 4, role: 'jury', displayName: 'ปาล์ม', connected: true },
    ],
    activeDefendantSeat: phase === 'SHOWTIME' ? 1 : null,
    readyPlayerIds: [],
    sabotageRound: 1,
    challengeRound: 1,
    challengeSelections: [],
    recordingSeats: phase === 'SHOWTIME' ? [{ seat: 1, status: 'recording' as const }] : [],
    recordingWindow:
      phase === 'SHOWTIME'
        ? { id: 1, stage: 'capturing', captureEndsAt: now + rules.seconds.record * 1000 }
        : null,
    believabilityPole: 24,
    sabotageCards: [
      {
        id: 'card-1',
        kind: 'must',
        word: 'แฟลชไดรฟ์',
        targetSeat: 1,
        thrownByPlayerId: 'jury-1',
      },
      {
        id: 'card-2',
        kind: 'banned',
        word: 'ลืม',
        targetSeat: 1,
        thrownByPlayerId: 'jury-1',
      },
    ],
    scores: [
      {
        playerId: 'def-1',
        aiScore: 65,
        crowdScore: 11,
        totalScore: 76,
        mysteryHidden: false,
        titles: ['เทพข้ออ้าง'],
      },
      {
        playerId: 'def-2',
        aiScore: 46,
        crowdScore: 9,
        totalScore: 55,
        mysteryHidden: true,
        titles: [],
      },
    ],
    episodeRun: null,
    rules,
  }
}

export function buildFakePhaseEvent(code: string, seq: number, phase: RoomPhase): SSEEvent {
  const now = Date.now()
  const rules = GameRules.parse(rulesJson)
  return {
    type: 'phase.changed',
    roomCode: code,
    seq,
    serverNow: now,
    phase,
    phaseEndsAt: fakePhaseDeadline(phase, rules, now),
    activeDefendantSeat: phase === 'SHOWTIME' ? 1 : null,
  }
}

export function buildFakeTurnResult(roomCode = 'R327', stageId = 'classroom-r301'): TurnResponse {
  const view = FAKE_STAGES.find((s) => s.spec.id === stageId) ?? FAKE_STAGES[0]
  const cast = view?.spec.cast ?? []
  const leadId = cast[0]?.id ?? 'ajarn-pae'
  const sideAId = cast[1]?.id ?? 'captain-joke'
  const sideBId = cast[2]?.id ?? 'gossip-queen'

  return {
    turnId: 'fake_turn_01',
    roomCode,
    seat: 1,
    transcript: 'อาจารย์ครับ แฟลชไดรฟ์มันกระเด็นเข้าพุ่มไม้ตอนผมช่วยแมวข้ามถนนจริงๆ นะครับ!',
    replies: [
      {
        castId: leadId,
        line: 'เดี๋ยวนะครับ... แฟลชไดรฟ์กระเด็นเข้าพุ่มไม้ แต่เมื่อคืนยังเห็นโพสต์สตอรี่อยู่เลย!',
        score: 7.5,
        scoreDelta: 12,
        pose: 'roast-laugh',
        provider: 'mock',
        fallback: false,
      },
      {
        castId: sideAId,
        line: 'โอ้โหหห สกิลแถระดับพระเอกอนิเมะมาแล้วเว้ยเพื่อน!',
        score: 8.5,
        scoreDelta: 15,
        pose: 'roast-laugh',
        provider: 'mock',
        fallback: false,
      },
      {
        castId: sideBId,
        line: 'ว้ายยย คุณขาาา ละครหลังข่าวยังอายเลยนะแม่!',
        score: 6.5,
        scoreDelta: 5,
        pose: 'shocked-rage',
        provider: 'mock',
        fallback: false,
      },
    ],
    leadTtsAudioKey: null,
    detScore: 10,
    inputMultiplier: 1.0,
    aiScore: 65,
    stamp: 'saved',
    injectionDetected: false,
    matchedMustWords: ['แฟลชไดรฟ์'],
    hitBannedWords: [],
    snipedHits: [],
    challengeBonus: 10,
    scoreBreakdown: {
      judgePoints: [15, 17, 13],
      judgeMax: 20,
      judgesTotal: 45,
      durationBonus: 5,
      mustBonus: 5,
      bannedPenalty: 0,
      challengeBonus: 10,
      aiMax: 85,
      crowdMax: 15,
      maxTotal: 100,
    },
  }
}

/** Two-defendant sequence used in preview mode so reviewers can watch PASS -> next defendant -> CAP -> RESULTS. */
export function buildFakeTurnResults(
  roomCode = 'R327',
  stageId = 'classroom-r301',
): TurnResponse[] {
  const view = FAKE_STAGES.find((s) => s.spec.id === stageId) ?? FAKE_STAGES[0]
  const cast = view?.spec.cast ?? []
  const leadId = cast[0]?.id ?? 'ajarn-pae'
  const sideAId = cast[1]?.id ?? 'captain-joke'
  const sideBId = cast[2]?.id ?? 'gossip-queen'

  const second: TurnResponse = {
    turnId: 'fake_turn_02',
    roomCode,
    seat: 2,
    transcript: 'หนูไม่ได้ลืมส่งนะคะ แค่แฟลชไดรฟ์มันงอนเลยเดินไปพักผ่อนในกระเป๋าเพื่อนค่ะ!',
    replies: [
      {
        castId: leadId,
        line: 'หลุดคำว่าลืมตั้งแต่ประโยคแรกเลยนะครับคุณมายด์!',
        score: 5.5,
        scoreDelta: -10,
        pose: 'facepalm-done',
        provider: 'mock',
        fallback: false,
      },
      {
        castId: sideAId,
        line: 'แฟลชไดรฟ์มีสิทธิ์งอนด้วยเหรอครับเนี่ย ขำจนท้องแข็งแล้ว!',
        score: 7.0,
        scoreDelta: 4,
        pose: 'roast-laugh',
        provider: 'mock',
        fallback: false,
      },
      {
        castId: sideBId,
        line: 'พล็อตเรื่องดีแต่หลักฐานพังยับ เอาไปเลยป้าย CAP! จ้าแม่!',
        score: 8.0,
        scoreDelta: 8,
        pose: 'shocked-rage',
        provider: 'mock',
        fallback: false,
      },
    ],
    leadTtsAudioKey: null,
    detScore: 5,
    inputMultiplier: 1.0,
    aiScore: 46,
    stamp: 'cap',
    injectionDetected: false,
    matchedMustWords: ['แฟลชไดรฟ์'],
    hitBannedWords: ['ลืม'],
    snipedHits: [
      {
        word: 'ลืม',
        thrownByPlayerId: 'jury-1',
        bonusPoints: 20,
      },
    ],
    challengeBonus: 0,
    scoreBreakdown: {
      judgePoints: [11, 14, 16],
      judgeMax: 20,
      judgesTotal: 41,
      durationBonus: 5,
      mustBonus: 5,
      bannedPenalty: -5,
      challengeBonus: 0,
      aiMax: 85,
      crowdMax: 15,
      maxTotal: 100,
    },
  }

  return [buildFakeTurnResult(roomCode, stageId), second]
}

export function buildFakeLiveDemoPayload(stageId = 'rooftop-mookata') {
  const stageView = FAKE_STAGES.find((s) => s.spec.id === stageId) ?? FAKE_STAGES[0]
  const lead = stageView?.spec.cast[0]
  const sideA = stageView?.spec.cast[1]
  const sideB = stageView?.spec.cast[2]
  return {
    sceneTitle: stageView?.text.title ?? 'ดาดฟ้าหมูกระทะ',
    beatLabel: 'ฉาก 1/4',
    leadCharacterName: lead ? (stageView?.text.cast[lead.id]?.name ?? lead.id) : 'พิธีกร',
    characterLine: 'อ้าว... ไหนบอกไปติวหนังสือไง ทำไมกลิ่นหมูกระทะลอยมาขนาดนี้ล่ะ?!',
    meters: [
      { id: 'trust', label: 'ความเชื่อใจ', value: 62, max: 100, tone: 'saved' as const },
      { id: 'drama', label: 'ความงอน', value: 28, max: 100, tone: 'drama' as const },
    ],
    choices: [
      { id: 'c1', label: 'มาซื้อให้เธอนั่นแหละ!', tone: 'sweet' as const },
      { id: 'c2', label: 'เพื่อนลากมาจริงๆ สาบาน!', tone: 'playful' as const },
      { id: 'c3', label: 'จมูกเธอเพี้ยนแล้ว นี่กลิ่นเทียนหอม!', tone: 'risky' as const },
    ],
    dmThreads: [
      ...(sideA
        ? [
            {
              characterId: sideA.id,
              characterName: stageView?.text.cast[sideA.id]?.name ?? sideA.id,
              roleLabel: 'เพื่อนร่วมแก๊ง · ช่วยเตี๊ยมได้',
              unreadCount: 1,
              turnsUsed: 0,
              maxTurns: 30,
              quickReplies: ['ช่วยยืนยันให้หน่อย!', 'เดี๋ยวเลี้ยงน้ำปั่น!'],
              messages: [],
            },
          ]
        : []),
      ...(sideB
        ? [
            {
              characterId: sideB.id,
              characterName: stageView?.text.cast[sideB.id]?.name ?? sideB.id,
              roleLabel: 'สายเม้าท์ · เสี่ยงหลุดความลับ',
              unreadCount: 0,
              isGossipRisk: true,
              turnsUsed: 0,
              maxTurns: 30,
              quickReplies: ['อย่าเพิ่งบอกนะ!', 'เรื่องนี้ความลับสุดยอด'],
              messages: [],
            },
          ]
        : []),
    ],
    wallet: {
      paidBalance: 0,
      promoBalance: 100,
      totalBalance: 100,
      aiTrialBalance: 0,
      liveMinutesRemaining: 10,
      promoExpiresAt: null,
      canClaimDaily: true,
      checkinStreak: 2,
      firstTopupAvailable: true,
      passActiveUntil: null,
    } satisfies WalletView,
    recorderDefendantName: 'บอส',
    recorderMustWords: ['แฟลชไดรฟ์'],
    recorderBannedWords: ['ลืม'],
  }
}
