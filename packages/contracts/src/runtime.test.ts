import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  ApiErrorCode,
  CreateRoomRequest,
  canTransitionPhase,
  DisplayName,
  deduplicateDisplayName,
  JoinRoomRequest,
  JoinRoomResponse,
  Player,
  RoomSnapshot,
  SSEEvent,
  sanitizeDisplayName,
  TurnRequest,
  TurnResponse,
} from './index.ts'

const fixturesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../fixtures')

function loadFixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(resolve(fixturesDir, name), 'utf8')) as T
}

describe('runtime contracts golden fixtures', () => {
  it('parses valid RoomSnapshot, TurnRequest, TurnResponse, and all supported SSEEvent variants', () => {
    const snap = RoomSnapshot.parse(loadFixture('room-snapshot.valid.json'))
    expect(snap.rules.seconds.prep).toBe(30)
    expect(snap.rules.points.snipeBonus).toBe(200)
    expect(() => TurnRequest.parse(loadFixture('turn-request.valid.json'))).not.toThrow()
    expect(() => TurnResponse.parse(loadFixture('turn-response.valid.json'))).not.toThrow()

    const events = loadFixture<unknown[]>('sse-events.valid.json')
    const types = new Set(events.map((e) => SSEEvent.parse(e).type))
    expect(events).toHaveLength(SSEEvent.options.length)
    expect(types.size).toBe(SSEEvent.options.length)

    expect(CreateRoomRequest.parse({ stageId: 'classroom-r301' })).toEqual({
      stageId: 'classroom-r301',
      locale: 'th',
      mode: 'party',
    })
    expect(() =>
      JoinRoomResponse.parse({
        roomCode: snap.code,
        player: snap.players[1],
        playerToken: 'a'.repeat(32),
        snapshot: snap,
      }),
    ).not.toThrow()
  })

  it('rejects all invalid fixture payloads strictly across every runtime schema', () => {
    const invalid = loadFixture<{
      invalidPlayers: unknown[]
      invalidTurnRequests: unknown[]
      invalidTurnResponses: unknown[]
      invalidRoomSnapshots: unknown[]
      invalidSseEvents: unknown[]
    }>('invalid-payloads.json')

    for (const p of invalid.invalidPlayers) {
      expect(Player.safeParse(p).success).toBe(false)
    }
    for (const t of invalid.invalidTurnRequests) {
      expect(TurnRequest.safeParse(t).success).toBe(false)
    }
    for (const r of invalid.invalidTurnResponses) {
      expect(TurnResponse.safeParse(r).success).toBe(false)
    }
    for (const s of invalid.invalidRoomSnapshots) {
      expect(RoomSnapshot.safeParse(s).success).toBe(false)
    }
    for (const e of invalid.invalidSseEvents) {
      expect(SSEEvent.safeParse(e).success).toBe(false)
    }
  })

  it('sanitizes Unicode/newlines and truncates Thai grapheme clusters safely on dedupe', () => {
    expect(sanitizeDisplayName('  \u200bบีม\n\u200cสุดหล่อ  ')).toBe('บีม สุดหล่อ')
    expect(deduplicateDisplayName('บีม', ['บีม'])).toBe('บีม #2')
    expect(deduplicateDisplayName('บีม', ['บีม', 'บีม #2'])).toBe('บีม #3')

    // Preserves Thai grapheme clusters & strips dangling Thai leading vowels on truncation
    const thaiWithLeadingVowel = 'กขคงจฉชซฌญฎฏเป้ก'
    const dedupedThai = deduplicateDisplayName(thaiWithLeadingVowel, [thaiWithLeadingVowel])
    expect(DisplayName.safeParse(dedupedThai).success).toBe(true)
    expect(dedupedThai.endsWith(' #2')).toBe(true)
    expect(dedupedThai).not.toMatch(/[เแโใไ] #2$/)

    // Never splits astral surrogate pairs
    const astral = 'aaaaaaaaaaaa\u{1D400}b'
    const dedupedAstral = deduplicateDisplayName(astral, [astral])
    expect(DisplayName.safeParse(dedupedAstral).success).toBe(true)

    expect(JoinRoomRequest.safeParse({ displayName: 'บีม #2' }).success).toBe(false)
    expect(JoinRoomRequest.safeParse({ displayName: 'บีม' }).success).toBe(true)
  })

  it('enforces valid FSM transitions and includes all runtime API error codes', () => {
    expect(canTransitionPhase('LOBBY', 'EYECATCH')).toBe(true)
    expect(canTransitionPhase('LOBBY', 'RESULTS')).toBe(false)
    expect(canTransitionPhase('CLOSED', 'LOBBY')).toBe(false)
    expect(canTransitionPhase('SHOWTIME', 'RUNOFF')).toBe(true)
    expect(canTransitionPhase('RESULTS', 'LOBBY')).toBe(true)

    for (const code of [
      'ROOM_NOT_FOUND',
      'ROOM_FULL',
      'ROOM_LOCKED',
      'ROOM_KICKED',
      'INVALID_ROOM_TOKEN',
      'QUOTA_EXCEEDED',
      'ALREADY_VOTED',
      'INVALID_PHASE',
      'RATE_LIMITED',
      'MIC_REQUIRED',
    ]) {
      expect(ApiErrorCode.safeParse(code).success).toBe(true)
    }
  })
})

describe('a room playing a player-made episode', () => {
  it('carries the public episode and rejects one that brings its notes along', () => {
    const room = loadFixture('room-snapshot-created.valid.json') as Record<string, object>
    expect(RoomSnapshot.parse(room).customEpisode?.text.title).toBe('ใครกินเค้ก')
    const leaky = { ...room, customEpisode: { ...room.customEpisode, hiddenLore: 'secret' } }
    expect(JSON.stringify(RoomSnapshot.parse(leaky))).not.toContain('secret')
  })
})
