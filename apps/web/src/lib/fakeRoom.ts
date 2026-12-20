import {
  GameRules,
  type RoomPhase,
  type RoomSnapshot,
  type SSEEvent,
  type TurnResponse,
} from '@ep/contracts'
import rulesJson from '../../../../packages/scenarios/rules.json' with { type: 'json' }
import { stages } from '../content.ts'

export type FakeDisplayPhase = RoomPhase | 'RECORD' | 'LIVE'

export const FAKE_PHASE_ORDER: readonly FakeDisplayPhase[] = [
  'LOBBY',
  'EYECATCH',
  'SABOTAGE',
  'PREP',
  'RECORD',
  'SHOWTIME',
  'LIVE',
  'RUNOFF',
  'RESULTS',
]

export function isFakeRoomEnabled(search: string): boolean {
  const params = new URLSearchParams(search)
  return params.get('fake') === '1'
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
    phase,
    seq: 1,
    serverNow: now,
    phaseEndsAt: phase === 'LOBBY' || phase === 'RESULTS' ? null : now + 30_000,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บอส', connected: true },
      { id: 'def-2', seat: 2, role: 'defendant', displayName: 'มายด์', connected: true },
      { id: 'def-3', seat: 3, role: 'bot', displayName: 'Bot Nova', connected: true },
      { id: 'jury-1', seat: 4, role: 'jury', displayName: 'ปาล์ม', connected: true },
    ],
    activeDefendantSeat: phase === 'SHOWTIME' ? 1 : null,
    readyPlayerIds: [],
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
        aiScore: 680,
        crowdScore: 720,
        totalScore: 686,
        mysteryHidden: false,
        titles: ['เทพข้ออ้าง'],
      },
      {
        playerId: 'def-2',
        aiScore: 640,
        crowdScore: 610,
        totalScore: 636,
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
  return {
    type: 'phase.changed',
    roomCode: code,
    seq,
    serverNow: now,
    phase,
    phaseEndsAt: phase === 'LOBBY' || phase === 'RESULTS' ? null : now + 30_000,
    activeDefendantSeat: phase === 'SHOWTIME' ? 1 : null,
  }
}

export function buildFakeTurnResult(roomCode = 'R327', stageId = 'classroom-r301'): TurnResponse {
  const view = stages.find((s) => s.spec.id === stageId) ?? stages[0]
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
        score: 7.4,
        scoreDelta: 12,
        pose: 'roast-laugh',
        provider: 'mock',
        fallback: false,
      },
      {
        castId: sideAId,
        line: 'โอ้โหหห สกิลแถระดับพระเอกอนิเมะมาแล้วเว้ยเพื่อน!',
        score: 8.1,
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
    detScore: 3,
    inputMultiplier: 1.0,
    aiScore: 742,
    stamp: 'saved',
    injectionDetected: false,
    matchedMustWords: ['แฟลชไดรฟ์'],
    hitBannedWords: [],
    snipedHits: [],
  }
}
