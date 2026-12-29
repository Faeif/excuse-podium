import { createHash } from 'node:crypto'
import {
  AssetId,
  CustomCardEntry,
  type CustomCardKind,
  compareScores,
  computeJuryStandings,
  computeRunoffDecision,
  JurySnipeEntry,
  MAX_CUSTOM_CARDS_PER_ROOM,
  RoomCode,
  RoomSnapshot,
  SSEEvent,
  TranscriptText,
  TurnRequest,
  type VoteChoice,
  type VoteStatusResponse,
} from '@ep/contracts'
import type { Redis } from 'ioredis'
import { z } from 'zod'
import type { Logger } from '../lib/logger.ts'
import { RecordingUploadStorage } from './recordingUpload.ts'
import { runLuaScript } from './redisLua.ts'

export const DEADLINES_ZSET_KEY = 'room:deadlines'
/** The game clock sleeps until the next deadline; whatever changes one leaves a note here. */
export const DEADLINES_WAKE_KEY = `${DEADLINES_ZSET_KEY}:wake`
/** One note is enough, however many deadlines changed while the clock was busy. */
const wakeClock = (key: string) => `if redis.call('LLEN', ${key}) == 0 then
    redis.call('RPUSH', ${key}, '1')
  end`
const BASE_ROOM_TTL_SECONDS = 3 * 60 * 60
// Written once while the room's own expiry keeps sliding, so it has to outlast a long party
const DIRECTOR_NOTES_TTL_SECONDS = 12 * 60 * 60
const ROOM_CHANNEL_RE = /^ep:room:([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}):events$/

export const roomStateKey = (code: string) => `ep:room:${code}:state`
export const roomEventsChannel = (code: string) => `ep:room:${code}:events`
export const roomSeqKey = (code: string) => `ep:room:${code}:seq`
export const roomKickedKey = (code: string) => `ep:room:${code}:kicked`
const roomDevicesKey = (code: string) => `ep:room:${code}:devices`
export const roomCommentWaitKey = (code: string, playerId: string) =>
  `ep:room:${code}:commentWait:${playerId}`
export const roomCustomCardsKey = (code: string) => `ep:room:${code}:customCards`
export const roomIdemKey = (code: string, key: string) => `ep:room:${code}:idem:${key}`

const ADD_CUSTOM_CARD_LUA = `
local key = KEYS[1]
local cardId = ARGV[1]
local cardJson = ARGV[2]
local maxCards = tonumber(ARGV[3])
local ttl = tonumber(ARGV[4])
local targetKind = ARGV[5]
local targetWordLower = ARGV[6]

local existing = redis.call('HVALS', key)
for _, raw in ipairs(existing) do
  local ok, item = pcall(cjson.decode, raw)
  if ok and type(item) == 'table' and item.status ~= 'rejected'
     and item.kind == targetKind
     and type(item.word) == 'string'
     and string.lower(item.word) == targetWordLower then
    return cjson.encode({ status = 'duplicate', card = raw })
  end
end

if #existing >= maxCards then
  return cjson.encode({ status = 'quota_exceeded' })
end

redis.call('HSET', key, cardId, cardJson)
redis.call('EXPIRE', key, ttl)
return cjson.encode({ status = 'ok', card = cardJson })
`

const MODERATE_CUSTOM_CARD_LUA = `
local key = KEYS[1]
local cardId = ARGV[1]
local decision = ARGV[2]
local ttl = tonumber(ARGV[3])

local raw = redis.call('HGET', key, cardId)
if not raw then
  return nil
end
local ok, item = pcall(cjson.decode, raw)
if not ok or type(item) ~= 'table' then
  return nil
end
item.status = decision
local updated = cjson.encode(item)
redis.call('HSET', key, cardId, updated)
redis.call('EXPIRE', key, ttl)
return updated
`

const ADD_CUSTOM_CARD_SHA = createHash('sha1').update(ADD_CUSTOM_CARD_LUA).digest('hex')
const MODERATE_CUSTOM_CARD_SHA = createHash('sha1').update(MODERATE_CUSTOM_CARD_LUA).digest('hex')
const CUSTOM_CARDS_CACHE_TTL_MS = 2000
const CUSTOM_CARDS_CACHE_MAX_ROOMS = 256

/**
 * Atomic 1-RTT state commit with:
 * - Idempotency check & claim INSIDE the commit (zero poisoning on 404/409/Redis error)
 * - Strict seq CAS against `state.seq == expectedSeq`
 * - Single monotonic `seq` authority via `ep:room:{code}:seq` (never duplicates/regresses after
 *   `reaction.burst` or `worker/consumer.py` `turn.scored` INCRs!)
 * - Deadline ZSET update + Pub/Sub fan-out
 *
 * Returns:
 *   > 0  : committed monotonic seq
 *     0  : CAS seq conflict
 *    -1  : room not found
 *    -2  : deduplicated via idempotency key
 */
const CREATE_ROOM_LUA = `
local stateKey = KEYS[1]
local seqKey = KEYS[2]
local stateJson = ARGV[1]
local seq = ARGV[2]
local ttlSec = tonumber(ARGV[3])

local ok = redis.call('SET', stateKey, stateJson, 'EX', ttlSec, 'NX')
if not ok then
  return 0
end
if ARGV[4] ~= '' then
  redis.call('SET', KEYS[3], ARGV[4], 'EX', tonumber(ARGV[5]))
else
  redis.call('DEL', KEYS[3])
end
redis.call('SET', seqKey, seq, 'EX', ttlSec)
return 1
`

/**
 * Hosted Redis turns {} into [] and drops nulls when it re-encodes JSON, so only the changed fields
 * are rewritten and the rest of the room stays as it was.
 */
const EDIT_ROOM_LUA = `
local function setField(json, field, pattern, value)
  return (string.gsub(json, '"' .. field .. '":%s*' .. pattern, function()
    return '"' .. field .. '":' .. value
  end, 1))
end
local function stampRoom(json, seq, nowMs)
  return setField(setField(json, 'seq', '%d+', tostring(seq)), 'serverNow', '%d+', string.format('%.0f', nowMs))
end
local function encodeScores(value)
  return (string.gsub(cjson.encode(value), '"titles":{}', '"titles":[]'))
end
`

const THROW_SABOTAGE_LUA = `${EDIT_ROOM_LUA}
local stateKey = KEYS[1]
local seqKey = KEYS[2]
local channel = KEYS[3]
local idemHashKey = KEYS[4]
local kickedKey = KEYS[5]
local zsetKey = KEYS[6]
local playerId = ARGV[1]
local cardId = ARGV[2]
local kind = ARGV[3]
local word = ARGV[4]
local requestedSeat = tonumber(ARGV[5])
local ttlSec = tonumber(ARGV[6])
local requestKey = ARGV[7]
local actorSeat = tonumber(ARGV[8])
local raw = redis.call('GET', stateKey)
if not raw then return cjson.encode({ status = 'not_found' }) end
local ok, snapshot = pcall(cjson.decode, raw)
if not ok or type(snapshot) ~= 'table' then
  return cjson.encode({ status = 'corrupt' })
end
if type(snapshot.players) ~= 'table' or type(snapshot.sabotageCards) ~= 'table'
  or type(snapshot.rules) ~= 'table' or type(snapshot.rules.limits) ~= 'table'
  or not tonumber(snapshot.rules.limits.sabotagePerJuror)
  or not tonumber(snapshot.rules.limits.sabotagePerDefendant) then
  return cjson.encode({ status = 'corrupt' })
end
if redis.call('SISMEMBER', kickedKey, playerId) == 1 then
  return cjson.encode({ status = 'revoked' })
end
local perJuror = tonumber(snapshot.rules.limits.sabotagePerJuror)
local perDefendant = tonumber(snapshot.rules.limits.sabotagePerDefendant)
local actor
local hasJury = false
for _, candidate in ipairs(snapshot.players) do
  if candidate.id == playerId then actor = candidate end
  if candidate.role == 'jury' and candidate.connected then hasJury = true end
end
if not actor or not actor.connected or actor.seat ~= actorSeat then
  return cjson.encode({ status = 'forbidden' })
end
if actor.role ~= 'jury' and (actor.role ~= 'defendant' or hasJury) then
  return cjson.encode({ status = 'forbidden' })
end
local round = tonumber(snapshot.sabotageRound) or 0
local idemField = round .. ':' .. string.len(playerId) .. ':' .. playerId .. ':' .. requestKey
local previous = redis.call('HGET', idemHashKey, idemField)
if previous then
  local parsed, saved = pcall(cjson.decode, previous)
  if not parsed or type(saved) ~= 'table' then return cjson.encode({ status = 'corrupt' }) end
  if saved.kind ~= kind or saved.word ~= word or saved.requestedSeat ~= requestedSeat then
    return cjson.encode({ status = 'idempotency_conflict' })
  end
  return saved.response
end
local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local deadline = tonumber(snapshot.phaseEndsAt)
if snapshot.phase ~= 'SABOTAGE' or not deadline or deadline <= nowMs then
  return cjson.encode({ status = 'invalid_phase' })
end
if #snapshot.sabotageCards >= 32 then
  return cjson.encode({ status = 'quota_exceeded' })
end
local jurorCount = 0
for _, existing in ipairs(snapshot.sabotageCards) do
  if existing.thrownByPlayerId == playerId then jurorCount = jurorCount + 1 end
end
if jurorCount >= perJuror then
  return cjson.encode({ status = 'quota_exceeded' })
end
local targets = {}
for _, candidate in ipairs(snapshot.players) do
  if candidate.role == 'defendant' and candidate.connected and candidate.id ~= playerId then
    targets[candidate.seat] = 0
  end
end
for _, existing in ipairs(snapshot.sabotageCards) do
  if targets[existing.targetSeat] ~= nil then
    targets[existing.targetSeat] = targets[existing.targetSeat] + 1
  end
end
if targets[requestedSeat] == nil then
  return cjson.encode({ status = 'bad_request' })
end
local targetSeat = requestedSeat
if targets[targetSeat] >= perDefendant then
  targetSeat = nil
  for seat, count in pairs(targets) do
    if count < perDefendant and (not targetSeat or seat < targetSeat) then targetSeat = seat end
  end
end
if not targetSeat then
  return cjson.encode({ status = 'quota_exceeded' })
end
local card = {
  id = cardId,
  kind = kind,
  word = word,
  targetSeat = targetSeat,
  thrownByPlayerId = playerId,
}
table.insert(snapshot.sabotageCards, card)
targets[targetSeat] = targets[targetSeat] + 1
local thrown = {}
for _, existing in ipairs(snapshot.sabotageCards) do
  thrown[existing.thrownByPlayerId] = (thrown[existing.thrownByPlayerId] or 0) + 1
end
local canThrowMore = false
for _, thrower in ipairs(snapshot.players) do
  local mayThrow = thrower.connected and thrower.role == (hasJury and 'jury' or 'defendant')
  if mayThrow and (thrown[thrower.id] or 0) < perJuror then
    for _, target in ipairs(snapshot.players) do
      if target.id ~= thrower.id and targets[target.seat] and targets[target.seat] < perDefendant then
        canThrowMore = true
      end
    end
  end
end
local seq = math.max(tonumber(snapshot.seq) or 0, tonumber(redis.call('GET', seqKey)) or 0) + 1
local event = {
  type = 'card.thrown', roomCode = snapshot.code, seq = seq,
  serverNow = nowMs, card = card, reassigned = targetSeat ~= requestedSeat,
}
local stateJson = setField(stampRoom(raw, seq, nowMs), 'sabotageCards', '%b[]', cjson.encode(snapshot.sabotageCards))
if not canThrowMore then
  stateJson = setField(stateJson, 'phaseEndsAt', '%d+', string.format('%.0f', nowMs))
  redis.call('ZADD', zsetKey, nowMs, snapshot.code)
  ${wakeClock('KEYS[7]')}
end
redis.call('SET', stateKey, stateJson, 'EX', ttlSec)
redis.call('SET', seqKey, tostring(seq), 'EX', ttlSec)
local eventJson = cjson.encode(event)
local responseJson = '{"status":"ok","snapshot":' .. stateJson .. ',"event":' .. eventJson .. '}'
redis.call('HSET', idemHashKey, idemField, cjson.encode({kind = kind, word = word, requestedSeat = requestedSeat, response = responseJson}))
redis.call('EXPIRE', idemHashKey, ttlSec)
redis.call('PUBLISH', channel, eventJson)
return responseJson
`

const RECORDING_LEVEL_LUA = `
local stateKey = KEYS[1]
local kickedKey = KEYS[2]
local seqKey = KEYS[3]
local channel = KEYS[4]
local cdKey = KEYS[5]
local ringKey = KEYS[6]
local playerId = ARGV[1]
local seatNum = tonumber(ARGV[2])
local recordingId = tonumber(ARGV[3])
local level = tonumber(ARGV[4])
local intervalMs = tonumber(ARGV[5])
local maxHistory = tonumber(ARGV[6])
local ttlSec = tonumber(ARGV[7])

if redis.call('SISMEMBER', kickedKey, playerId) == 1 then
  return 'revoked'
end
local raw = redis.call('GET', stateKey)
if not raw then return 'not_found' end
local ok, current = pcall(cjson.decode, raw)
if not ok or type(current) ~= 'table' then return 'invalid_phase' end
local actor
for _, candidate in ipairs(current.players or {}) do
  if candidate.id == playerId then actor = candidate break end
end
if not actor or actor.role ~= 'defendant' or not actor.connected or actor.seat ~= seatNum then
  return 'forbidden'
end
local window = current.recordingWindow
if current.phase ~= 'SHOWTIME' or type(window) ~= 'table' or window.id ~= recordingId or window.stage ~= 'capturing' then
  return 'invalid_phase'
end
local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local captureEndsAt = tonumber(window.captureEndsAt)
if not captureEndsAt or nowMs >= captureEndsAt then
  return 'invalid_phase'
end
local seatEntry
for _, entry in ipairs(current.recordingSeats or {}) do
  if entry.seat == seatNum then seatEntry = entry break end
end
if not seatEntry or seatEntry.status ~= 'recording' then
  return 'invalid_phase'
end
local acquired = redis.call('SET', cdKey, '1', 'PX', intervalMs, 'NX')
if not acquired then
  return 'throttled'
end
local ringRaw = redis.call('GET', ringKey)
local levels = {}
if ringRaw then
  local okRing, parsedRing = pcall(cjson.decode, ringRaw)
  if okRing and type(parsedRing) == 'table' then levels = parsedRing end
end
table.insert(levels, level)
while #levels > maxHistory do
  table.remove(levels, 1)
end
redis.call('SET', ringKey, cjson.encode(levels), 'EX', 90)
local seq = redis.call('INCR', seqKey)
redis.call('EXPIRE', seqKey, ttlSec)
local eventJson = cjson.encode({
  type = 'recording.level',
  roomCode = current.code,
  recordingId = recordingId,
  seat = seatNum,
  levels = levels,
  seq = seq,
  serverNow = nowMs,
})
redis.call('PUBLISH', channel, eventJson)
return 'ok'
`

const COMMIT_TRANSITION_LUA = `
local stateKey = KEYS[1]
local zsetKey = KEYS[2]
local channel = KEYS[3]
local seqKey = KEYS[4]
local idemKey = KEYS[5]
local privateKey = KEYS[6]
local kickedKey = KEYS[7]
local uploadIntentKey = KEYS[8]
local uploadObjectKey = KEYS[9]
local expectedSeq = tonumber(ARGV[1])
local nextJson = ARGV[2]
local eventJson = ARGV[3]
local ttlSec = tonumber(ARGV[4])
local roomCode = ARGV[5]
local deadlineMs = ARGV[6]
local hasIdem = ARGV[7] == '1'
local privatePayload = ARGV[8]
local playerId = ARGV[9]
local guardedPhase = ARGV[10]
local guardedPlayerId = ARGV[11]
local guardedSeat = tonumber(ARGV[12])
local okExtra, extraEvents = pcall(cjson.decode, ARGV[13])
if not okExtra or type(extraEvents) ~= 'table' then return 0 end
local uploadId = ARGV[14]
local guardedRecordingId = tonumber(ARGV[15])

local checkedPlayerId = guardedPlayerId ~= '' and guardedPlayerId or playerId
if checkedPlayerId ~= '' and redis.call('SISMEMBER', kickedKey, checkedPlayerId) == 1 then
  return -6
end

if hasIdem and redis.call('EXISTS', idemKey) == 1 then
  return -2
end

local currentRaw = redis.call('GET', stateKey)
if not currentRaw then
  return -1
end
local ok, current = pcall(cjson.decode, currentRaw)
if not ok or type(current) ~= 'table' or tonumber(current['seq']) ~= expectedSeq then
  return 0
end
if guardedPhase ~= '' then
  local clock = redis.call('TIME')
  local nowMs = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
  if current.phase ~= guardedPhase then return -4 end
  local actor
  for _, candidate in ipairs(current.players or {}) do
    if candidate.id == guardedPlayerId then actor = candidate break end
  end
  if not actor or actor.role ~= 'defendant' or not actor.connected or actor.seat ~= guardedSeat then return -3 end
  if guardedRecordingId then
    local win = current.recordingWindow
    if type(win) ~= 'table' or win.id ~= guardedRecordingId then return -4 end
    local recSeat
    for _, entry in ipairs(current.recordingSeats or {}) do
      if entry.seat == guardedSeat then recSeat = entry break end
    end
    if not recSeat or recSeat.status ~= 'recording' then return -4 end
    local deadline = tonumber(current.phaseEndsAt)
    if win.stage == 'capturing' then
      deadline = tonumber(win.captureEndsAt) + (tonumber(current.rules.seconds.recordUpload) or tonumber(current.rules.seconds.reconnect)) * 1000
    end
    if not deadline or nowMs >= deadline then return -4 end
  else
    local deadline = tonumber(current.phaseEndsAt)
    if not deadline or nowMs >= deadline then return -4 end
  end
end
if uploadId ~= '' then
  local intentRaw = redis.call('GET', uploadIntentKey)
  if not intentRaw or redis.call('EXISTS', uploadObjectKey) ~= 1 then return -5 end
  local okIntent, intent = pcall(cjson.decode, intentRaw)
  local okPriv, private = pcall(cjson.decode, privatePayload)
  if not okIntent or type(intent) ~= 'table' or not okPriv or type(private) ~= 'table' then return -5 end
  if intent.id ~= uploadId or intent.roomCode ~= roomCode or intent.playerId ~= playerId or intent.seat ~= private.seat or intent.recordingId ~= private.recordingId then return -5 end
  if intent.provider == 'gcs' then
    local proofRaw = redis.call('GET', uploadObjectKey)
    local okProof, proof = pcall(cjson.decode, proofRaw or '')
    if not okProof or type(proof) ~= 'table' or proof.id ~= uploadId or not proof.objectKey or not proof.generation then return -5 end
    privatePayload = cjson.encode({ uploadId = uploadId, objectKey = proof.objectKey, generation = proof.generation, recordingId = private.recordingId, seat = private.seat, provider = 'gcs' })
  elseif intent.provider == 'local' then
    if redis.call('STRLEN', uploadObjectKey) ~= intent.sizeBytes then return -5 end
  else return -5 end
  if current.phase ~= 'SHOWTIME' or type(current.recordingWindow) ~= 'table' or current.recordingWindow.id ~= intent.recordingId then return -4 end
  local deadline = tonumber(current.phaseEndsAt)
  if current.recordingWindow.stage == 'capturing' then deadline = tonumber(current.recordingWindow.captureEndsAt) + (tonumber(current.rules.seconds.recordUpload) or tonumber(current.rules.seconds.reconnect)) * 1000 end
  local clock = redis.call('TIME')
  if not deadline or tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000) >= deadline then return -4 end
end
for _, extra in ipairs(extraEvents) do
  if not string.find(extra, '"seq":%-999999') then return 0 end
end

local incremented = redis.call('INCR', seqKey)
local nextSeq = incremented
if nextSeq <= expectedSeq then
  nextSeq = expectedSeq + 1
  redis.call('SET', seqKey, tostring(nextSeq))
end
redis.call('EXPIRE', seqKey, ttlSec)

-- Patch top-level seq sentinel without cjson.encode (which turns empty JSON arrays [] into {})
local finalSeq = nextSeq + #extraEvents
local finalNextJson, n1 = string.gsub(nextJson, '"seq":%-999999', '"seq":' .. tostring(finalSeq), 1)
local finalEventJson, n2 = string.gsub(eventJson, '"seq":%-999999', '"seq":' .. tostring(nextSeq), 1)
if n1 ~= 1 or n2 ~= 1 then
  return 0
end
redis.call('SET', seqKey, tostring(finalSeq), 'EX', ttlSec)

redis.call('SET', stateKey, finalNextJson, 'EX', ttlSec)
if privatePayload ~= '' then
  redis.call('SET', privateKey, privatePayload, 'EX', ttlSec)
end
if uploadId ~= '' then redis.call('EXPIRE', uploadObjectKey, ttlSec) end
if deadlineMs ~= '' then
  redis.call('ZADD', zsetKey, tonumber(deadlineMs), roomCode)
  ${wakeClock('KEYS[10]')}
else
  redis.call('ZREM', zsetKey, roomCode)
end
if hasIdem then
  redis.call('SET', idemKey, '1', 'EX', 60)
end
redis.call('PUBLISH', channel, finalEventJson)
for index, extra in ipairs(extraEvents) do
  local finalExtra = string.gsub(extra, '"seq":%-999999', '"seq":' .. tostring(nextSeq + index), 1)
  redis.call('PUBLISH', channel, finalExtra)
end
return finalSeq
`

const SUBMIT_PREDICTION_LUA = `
local stateKey = KEYS[1]
local kickedKey = KEYS[2]
local votersKey = KEYS[3]
local choicesKey = KEYS[4]
local playerId = ARGV[1]
local actorSeat = tonumber(ARGV[2])
local targetSeat = tonumber(ARGV[3])
local ttlSec = tonumber(ARGV[4])
local expectedRound = tonumber(ARGV[5])

local raw = redis.call('GET', stateKey)
if not raw then return cjson.encode({ status = 'not_found' }) end
local ok, snapshot = pcall(cjson.decode, raw)
if not ok or type(snapshot) ~= 'table' or type(snapshot.players) ~= 'table' then
  return cjson.encode({ status = 'corrupt' })
end
if redis.call('SISMEMBER', kickedKey, playerId) == 1 then
  return cjson.encode({ status = 'revoked' })
end
local actor
local targetValid = false
for _, candidate in ipairs(snapshot.players) do
  if candidate.id == playerId then actor = candidate end
  if candidate.seat == targetSeat and (candidate.role == 'defendant' or candidate.role == 'bot') then
    targetValid = true
  end
end
if not actor or actor.role ~= 'jury' or not actor.connected or actor.seat ~= actorSeat then
  return cjson.encode({ status = 'forbidden' })
end
local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local deadline = tonumber(snapshot.phaseEndsAt)
local currentRound = tonumber(snapshot.sabotageRound) or 0
if snapshot.phase ~= 'PREP' or currentRound ~= expectedRound or not deadline or deadline <= nowMs then
  return cjson.encode({ status = 'invalid_phase' })
end
if not targetValid then
  return cjson.encode({ status = 'bad_request' })
end
local added = redis.call('SADD', votersKey, playerId)
if added == 0 then
  return cjson.encode({ status = 'already_voted' })
end
redis.call('HSET', choicesKey, playerId, tostring(targetSeat))
redis.call('EXPIRE', votersKey, ttlSec)
redis.call('EXPIRE', choicesKey, ttlSec)
local count = redis.call('SCARD', votersKey)
return cjson.encode({ status = 'ok', targetSeat = targetSeat, predictionCount = count })
`

const SUBMIT_VOTE_LUA = `${EDIT_ROOM_LUA}
local stateKey = KEYS[1]
local kickedKey = KEYS[2]
local seqKey = KEYS[3]
local channel = KEYS[4]
local votersKey = KEYS[5]
local tallyKey = KEYS[6]
local choicesKey = KEYS[7]
local playerId = ARGV[1]
local actorSeat = tonumber(ARGV[2])
local targetSeat = tonumber(ARGV[3])
local choice = ARGV[4]
local ttlSec = tonumber(ARGV[5])

local raw = redis.call('GET', stateKey)
if not raw then return cjson.encode({ status = 'not_found' }) end
local ok, snapshot = pcall(cjson.decode, raw)
if not ok or type(snapshot) ~= 'table' or type(snapshot.players) ~= 'table' then
  return cjson.encode({ status = 'corrupt' })
end
if redis.call('SISMEMBER', kickedKey, playerId) == 1 then
  return cjson.encode({ status = 'revoked' })
end
local actor
local targetId
for _, candidate in ipairs(snapshot.players) do
  if candidate.id == playerId then actor = candidate end
  if candidate.seat == targetSeat and (candidate.role == 'defendant' or candidate.role == 'bot') then
    targetId = candidate.id
  end
end
if not actor or actor.role ~= 'jury' or not actor.connected or actor.seat ~= actorSeat then
  return cjson.encode({ status = 'forbidden' })
end
local phase = snapshot.phase
local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local deadline = tonumber(snapshot.phaseEndsAt)
local currentRound = tonumber(snapshot.sabotageRound) or 0
if phase ~= ARGV[6] or currentRound ~= tonumber(ARGV[7]) then
  return cjson.encode({ status = 'invalid_phase' })
end
if (phase ~= 'SHOWTIME' and phase ~= 'RUNOFF') or not deadline or deadline <= nowMs then
  return cjson.encode({ status = 'invalid_phase' })
end
if phase == 'SHOWTIME' and snapshot.recordingWindow ~= nil and snapshot.recordingWindow ~= cjson.null then
  return cjson.encode({ status = 'invalid_phase' })
end
if not targetId then
  return cjson.encode({ status = 'bad_request' })
end
if phase == 'RUNOFF' then
  local seats = {}
  for _, p in ipairs(snapshot.players) do
    if (p.role == 'defendant' or p.role == 'bot') and type(p.seat) == 'number' and p.seat >= 1 and p.seat <= 16 then
      seats[p.id] = p.seat
    end
  end
  local candidates = {}
  if type(snapshot.scores) == 'table' then
    for _, entry in ipairs(snapshot.scores) do
      if type(entry) == 'table' and seats[entry.playerId] ~= nil then
        table.insert(candidates, { seat = seats[entry.playerId], score = tonumber(entry.totalScore) or 0 })
      end
    end
  end
  table.sort(candidates, function(a, b)
    if a.score == b.score then return a.seat < b.seat end
    return a.score > b.score
  end)
  if choice ~= 'saved' or #candidates < 2 or
    (candidates[1].seat ~= targetSeat and candidates[2].seat ~= targetSeat) then
    return cjson.encode({ status = 'bad_request' })
  end
end
if phase == 'SHOWTIME' and tonumber(snapshot.activeDefendantSeat) ~= targetSeat then
  return cjson.encode({ status = 'invalid_phase' })
end
local added = redis.call('SADD', votersKey, playerId)
if added == 0 then
  return cjson.encode({ status = 'already_voted' })
end
redis.call('HINCRBY', tallyKey, choice, 1)
redis.call('HSET', choicesKey, playerId, choice)
redis.call('EXPIRE', votersKey, ttlSec)
redis.call('EXPIRE', tallyKey, ttlSec)
redis.call('EXPIRE', choicesKey, ttlSec)
local capCount = tonumber(redis.call('HGET', tallyKey, 'cap')) or 0
local savedCount = tonumber(redis.call('HGET', tallyKey, 'saved')) or 0
local seq = math.max(tonumber(snapshot.seq) or 0, tonumber(redis.call('GET', seqKey)) or 0) + 1
redis.call('SET', seqKey, tostring(seq), 'EX', ttlSec)
local score
for _, entry in ipairs(type(snapshot.scores) == 'table' and snapshot.scores or {}) do
  if entry.playerId == targetId then score = entry end
end
if score and phase == 'RUNOFF' then
  score.runoffVotes = savedCount
elseif score then
  local scoring = snapshot.rules.scoring
  local prior = scoring.crowdPriorVotes
  local crowdMax = math.floor(scoring.crowdWeight * 100 + 0.5)
  score.crowdScore = math.floor((savedCount + prior / 2) / (savedCount + capCount + prior) * crowdMax + 0.5)
  score.totalScore = math.min(100, score.aiScore + score.crowdScore)
end
local stateJson = stampRoom(raw, seq, nowMs)
if score then stateJson = setField(stateJson, 'scores', '%b[]', encodeScores(snapshot.scores)) end
redis.call('SET', stateKey, stateJson, 'EX', ttlSec)
local eventJson = encodeScores({
  type = 'vote.updated',
  roomCode = snapshot.code,
  seq = seq,
  serverNow = nowMs,
  seat = targetSeat,
  capCount = capCount,
  savedCount = savedCount,
  score = score,
})
redis.call('PUBLISH', channel, eventJson)
return cjson.encode({
  status = 'ok',
  phase = phase,
  capCount = capCount,
  savedCount = savedCount,
})
`

function ttlWithJitter(baseSeconds = BASE_ROOM_TTL_SECONDS): number {
  const jitter = Math.round(baseSeconds * 0.1 * (Math.random() * 2 - 1))
  return baseSeconds + jitter
}

export function formatSseFrame(event: SSEEvent): string {
  return `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
}

export type SseSubscriber = {
  write: (event: SSEEvent, frame: string) => boolean
  close: () => void
  playerId?: string
}

type BurstBucket = {
  roomCode: string
  stickerId: string
  count: number
  poleDelta: number
  timer: ReturnType<typeof setTimeout>
}

type VoteCoalesceBucket = {
  roomCode: string
  event: Extract<SSEEvent, { type: 'vote.updated' }>
  timer: ReturnType<typeof setTimeout>
}

export class RoomPubSubHub {
  private readonly rooms = new Map<string, Set<SseSubscriber>>()
  private readonly roomLocks = new Map<string, Promise<void>>()
  private readonly bursts = new Map<string, BurstBucket>()
  private readonly voteBuckets = new Map<string, VoteCoalesceBucket>()
  private readonly publisher: Redis
  private readonly subscriber: Redis
  private readonly logger?: Logger
  private readonly burstWindowMs: number
  private readonly voteCoalesceMs: number
  private closed = false

  constructor(
    publisher: Redis,
    subscriber: Redis,
    logger?: Logger,
    burstWindowMs = 300,
    voteCoalesceMs = 0,
  ) {
    this.publisher = publisher
    this.subscriber = subscriber
    this.logger = logger
    this.burstWindowMs = burstWindowMs
    this.voteCoalesceMs = voteCoalesceMs
    this.subscriber.on('message', (channel, payload) => this.handleMessage(channel, payload))
  }

  private enqueueRoomOp(roomCode: string, fn: () => Promise<void>): Promise<void> {
    const prev = this.roomLocks.get(roomCode) ?? Promise.resolve()
    const next = prev.catch(() => undefined).then(fn)
    const tracked = next.finally(() => {
      if (this.roomLocks.get(roomCode) === tracked) {
        this.roomLocks.delete(roomCode)
      }
    })
    this.roomLocks.set(roomCode, tracked)
    return next
  }

  private dispatchEvent(code: string, event: SSEEvent): void {
    const listeners = this.rooms.get(code)
    if (!listeners || listeners.size === 0) return

    const frame = formatSseFrame(event)
    const kickedPlayerId =
      event.type === 'player.left' && event.reason === 'kicked' ? event.playerId : null

    for (const sub of [...listeners]) {
      if (kickedPlayerId && sub.playerId === kickedPlayerId) {
        // Told first, so their page can say why it ends.
        sub.write(event, frame)
        sub.close()
        void this.unsubscribe(code, sub)
        continue
      }
      let ok = false
      try {
        ok = sub.write(event, frame)
      } catch {
        ok = false
      }
      if (!ok) {
        void this.unsubscribe(code, sub)
      }
    }
  }

  private flushRoomVoteBuckets(code: string): void {
    const prefix = `${code}:`
    const ready: Array<Extract<SSEEvent, { type: 'vote.updated' }>> = []
    for (const [key, bucket] of [...this.voteBuckets.entries()]) {
      if (!key.startsWith(prefix)) continue
      clearTimeout(bucket.timer)
      this.voteBuckets.delete(key)
      ready.push(bucket.event)
    }
    ready.sort((a, b) => a.seq - b.seq)
    for (const event of ready) {
      this.dispatchEvent(code, event)
    }
  }

  private handleMessage(channel: string, payload: string): void {
    const match = ROOM_CHANNEL_RE.exec(channel)
    if (!match?.[1]) return
    const code = match[1]
    const listeners = this.rooms.get(code)
    if (!listeners || listeners.size === 0) return

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(payload)
    } catch {
      this.logger?.warn({ roomCode: code }, 'dropped non-json redis pubsub message')
      return
    }
    const parsed = SSEEvent.safeParse(parsedJson)
    if (!parsed.success) {
      this.logger?.warn({ roomCode: code }, 'dropped invalid sse event from redis pubsub')
      return
    }

    const event = parsed.data
    if (event.type === 'vote.updated' && this.voteCoalesceMs > 0) {
      const bucketKey = `${code}:${event.seat}`
      const existing = this.voteBuckets.get(bucketKey)
      if (existing) {
        if (event.seq >= existing.event.seq) existing.event = event
        return
      }
      const timer = setTimeout(() => {
        const pending = this.voteBuckets.get(bucketKey)
        if (!pending) return
        this.voteBuckets.delete(bucketKey)
        if (!this.closed) this.dispatchEvent(code, pending.event)
      }, this.voteCoalesceMs)
      this.voteBuckets.set(bucketKey, { roomCode: code, event, timer })
      return
    }

    if (event.type === 'phase.changed' || event.type === 'room.closed') {
      this.flushRoomVoteBuckets(code)
    }
    this.dispatchEvent(code, event)
  }

  async subscribe(roomCode: string, sub: SseSubscriber): Promise<void> {
    if (this.closed) throw new Error('pubsub hub is closed')
    await this.enqueueRoomOp(roomCode, async () => {
      if (this.closed) throw new Error('pubsub hub is closed')
      let listeners = this.rooms.get(roomCode)
      if (!listeners) {
        await this.subscriber.subscribe(roomEventsChannel(roomCode))
        listeners = new Set()
        this.rooms.set(roomCode, listeners)
      }
      listeners.add(sub)
    })
  }

  async unsubscribe(roomCode: string, sub: SseSubscriber): Promise<void> {
    await this.enqueueRoomOp(roomCode, async () => {
      const listeners = this.rooms.get(roomCode)
      if (!listeners) return
      listeners.delete(sub)
      if (listeners.size === 0) {
        this.rooms.delete(roomCode)
        if (!this.closed) {
          await this.subscriber.unsubscribe(roomEventsChannel(roomCode)).catch(() => undefined)
        }
      }
    })
  }

  async publish(event: SSEEvent): Promise<void> {
    const valid = SSEEvent.parse(event)
    await this.publisher.publish(roomEventsChannel(valid.roomCode), JSON.stringify(valid))
  }

  private async nextSeq(roomCode: string): Promise<number> {
    const seqKey = roomSeqKey(roomCode)
    const seq = await this.publisher.incr(seqKey)
    await this.publisher.expire(seqKey, ttlWithJitter())
    return seq
  }

  async postComment(roomCode: string, displayName: string, text: string): Promise<void> {
    await this.publish({
      type: 'comment.posted',
      roomCode,
      seq: await this.nextSeq(roomCode),
      serverNow: Date.now(),
      displayName,
      text,
    })
  }

  enqueueReaction(roomCode: string, stickerId: string, poleDelta = 0): void {
    if (this.closed) return
    if (!RoomCode.safeParse(roomCode).success || !AssetId.safeParse(stickerId).success) return

    const key = `${roomCode}:${stickerId}`
    const existing = this.bursts.get(key)
    if (existing) {
      existing.count = Math.min(50, existing.count + 1)
      existing.poleDelta = Math.max(-50, Math.min(50, existing.poleDelta + poleDelta))
      return
    }
    const bucket: BurstBucket = {
      roomCode,
      stickerId,
      count: 1,
      poleDelta: Math.max(-50, Math.min(50, poleDelta)),
      timer: setTimeout(() => void this.flushBurst(key), this.burstWindowMs),
    }
    this.bursts.set(key, bucket)
  }

  private async flushBurst(key: string): Promise<void> {
    const bucket = this.bursts.get(key)
    if (!bucket) return
    this.bursts.delete(key)
    if (this.closed) return
    try {
      await this.publish({
        type: 'reaction.burst',
        roomCode: bucket.roomCode,
        seq: await this.nextSeq(bucket.roomCode),
        serverNow: Date.now(),
        stickerId: bucket.stickerId,
        count: bucket.count,
        poleDelta: bucket.poleDelta,
      })
    } catch (err) {
      this.logger?.warn({ err, roomCode: bucket.roomCode }, 'failed to publish reaction burst')
    }
  }

  activeRoomCount(): number {
    return this.rooms.size
  }

  activeSubscriberCount(): number {
    let total = 0
    for (const listeners of this.rooms.values()) {
      total += listeners.size
    }
    return total
  }

  async close(): Promise<void> {
    const flushPromises: Promise<void>[] = []
    for (const [key, bucket] of [...this.bursts.entries()]) {
      clearTimeout(bucket.timer)
      flushPromises.push(this.flushBurst(key))
    }
    const voteEvents: Array<{ code: string; event: Extract<SSEEvent, { type: 'vote.updated' }> }> =
      []
    for (const bucket of this.voteBuckets.values()) {
      clearTimeout(bucket.timer)
      voteEvents.push({ code: bucket.roomCode, event: bucket.event })
    }
    this.voteBuckets.clear()
    voteEvents.sort((a, b) => a.event.seq - b.event.seq)
    for (const item of voteEvents) {
      this.dispatchEvent(item.code, item.event)
    }
    if (flushPromises.length > 0) {
      await Promise.allSettled(flushPromises)
    }
    this.closed = true
    for (const listeners of this.rooms.values()) {
      for (const sub of [...listeners]) {
        try {
          sub.close()
        } catch {
          // Ignore already-closed stream
        }
      }
    }
    this.rooms.clear()
    await this.subscriber.quit().catch(() => undefined)
  }
}

export type CommitTransitionResult =
  | { status: 'ok'; snapshot: RoomSnapshot; event: SSEEvent }
  | {
      status:
        | 'conflict'
        | 'not_found'
        | 'deduplicated'
        | 'revoked'
        | 'forbidden'
        | 'deadline_expired'
        | 'upload_invalid'
    }

export class RedisRoomStore {
  private readonly redis: Redis
  private readonly logger?: Logger
  private readonly onDeadlineScheduled?: (roomCode: string, deadlineMs: number) => void
  private sabotageScriptSha: Promise<string> | null = null
  readonly recordingUploads: RecordingUploadStorage

  constructor(
    redis: Redis,
    logger?: Logger,
    opts?: { onDeadlineScheduled?: (roomCode: string, deadlineMs: number) => void },
  ) {
    this.redis = redis
    this.logger = logger
    this.onDeadlineScheduled = opts?.onDeadlineScheduled
    this.recordingUploads = new RecordingUploadStorage(redis)
  }

  /** Director notes stay out of the snapshot, which every phone receives. */
  async createRoom(snapshot: RoomSnapshot, directorNotes = ''): Promise<boolean> {
    const valid = RoomSnapshot.parse(snapshot)
    const rawRes = await runLuaScript(
      this.redis,
      CREATE_ROOM_LUA,
      3,
      roomStateKey(valid.code),
      roomSeqKey(valid.code),
      `ep:room:${valid.code}:director-notes`,
      JSON.stringify(valid),
      String(valid.seq),
      String(ttlWithJitter()),
      directorNotes,
      String(ttlWithJitter(DIRECTOR_NOTES_TTL_SECONDS)),
    )
    return Number(rawRes) === 1
  }

  async getSnapshot(code: string): Promise<RoomSnapshot | null> {
    const raw = await this.redis.get(roomStateKey(code))
    if (!raw) return null
    try {
      const parsed = RoomSnapshot.safeParse(JSON.parse(raw))
      if (!parsed.success) {
        this.logger?.warn({ roomCode: code }, 'corrupt room snapshot in redis')
        return null
      }
      return parsed.data
    } catch {
      this.logger?.warn({ roomCode: code }, 'non-json room snapshot in redis')
      return null
    }
  }

  async getRecordingTranscript(
    code: string,
    recordingId: number,
    seat: number,
  ): Promise<string | null> {
    const raw = await this.redis.get(`ep:room:${code}:recording:${recordingId}:${seat}`)
    if (!raw) return null
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!parsed || typeof parsed !== 'object' || !('transcript' in parsed)) return null
      const transcript = TranscriptText.safeParse(parsed.transcript)
      return transcript.success ? transcript.data : null
    } catch {
      return null
    }
  }

  async getRecordingObjectKey(
    code: string,
    recordingId: number,
    seat: number,
  ): Promise<string | null> {
    const raw = await this.redis.get(`ep:room:${code}:recording:${recordingId}:${seat}`)
    if (!raw) return null
    try {
      const parsed = z
        .union([
          z
            .object({
              objectKey: z.string().uuid(),
              recordingId: z.number().int(),
              seat: z.number().int(),
            })
            .strict(),
          z
            .object({
              uploadId: z.string().uuid(),
              objectKey: z.string(),
              generation: z.string().regex(/^\d{1,30}$/),
              recordingId: z.number().int(),
              seat: z.number().int(),
              provider: z.literal('gcs'),
            })
            .strict(),
        ])
        .safeParse(JSON.parse(raw))
      return parsed.success && parsed.data.recordingId === recordingId && parsed.data.seat === seat
        ? 'uploadId' in parsed.data
          ? parsed.data.uploadId
          : parsed.data.objectKey
        : null
    } catch {
      return null
    }
  }

  async commitTransition(
    expectedSeq: number,
    next: RoomSnapshot,
    event: SSEEvent,
    deadlineMs: number | null,
    idempotencyScopeKey?: string | null,
    privateRecording?: {
      recordingId: number
      seat: number
      playerId: string
      transcript?: string
      objectKey?: string
      provider?: 'local' | 'gcs'
    },
    deadlineGuard?: {
      phase: 'PREP' | 'CHALLENGE' | 'SHOWTIME'
      playerId: string
      seat: number
      recordingId?: number
    },
    extraEvents: SSEEvent[] = [],
  ): Promise<CommitTransitionResult> {
    const validNext = RoomSnapshot.parse(next)
    const validEvent = SSEEvent.parse(event)
    const idemRedisKey = idempotencyScopeKey
      ? roomIdemKey(validNext.code, idempotencyScopeKey)
      : '__unused__'
    const nextWithSentinel = JSON.stringify({ ...validNext, seq: -999999 })
    const eventWithSentinel = JSON.stringify({ ...validEvent, seq: -999999 })
    const extraWithSentinel = extraEvents.map((extra) =>
      JSON.stringify({ ...SSEEvent.parse(extra), seq: -999999 }),
    )
    const rawRes = await runLuaScript(
      this.redis,
      COMMIT_TRANSITION_LUA,
      10,
      roomStateKey(validNext.code),
      DEADLINES_ZSET_KEY,
      roomEventsChannel(validNext.code),
      roomSeqKey(validNext.code),
      idemRedisKey,
      privateRecording
        ? `ep:room:${validNext.code}:recording:${privateRecording.recordingId}:${privateRecording.seat}`
        : '__unused__',
      roomKickedKey(validNext.code),
      privateRecording?.objectKey
        ? `ep:room:${validNext.code}:recording-upload:intent:${privateRecording.objectKey}`
        : '__unused__',
      privateRecording?.objectKey
        ? `ep:room:${validNext.code}:recording-upload:${privateRecording.provider === 'gcs' ? 'proof' : 'object'}:${privateRecording.objectKey}`
        : '__unused__',
      DEADLINES_WAKE_KEY,
      String(expectedSeq),
      nextWithSentinel,
      eventWithSentinel,
      String(ttlWithJitter()),
      validNext.code,
      deadlineMs === null ? '' : String(deadlineMs),
      idempotencyScopeKey ? '1' : '0',
      privateRecording
        ? JSON.stringify(
            privateRecording.objectKey
              ? {
                  objectKey: privateRecording.objectKey,
                  recordingId: privateRecording.recordingId,
                  seat: privateRecording.seat,
                }
              : { transcript: privateRecording.transcript },
          )
        : '',
      privateRecording?.playerId ?? '',
      deadlineGuard?.phase ?? '',
      deadlineGuard?.playerId ?? '',
      deadlineGuard ? String(deadlineGuard.seat) : '',
      JSON.stringify(extraWithSentinel),
      privateRecording?.objectKey ?? '',
      deadlineGuard?.recordingId !== undefined ? String(deadlineGuard.recordingId) : '',
    )
    const res = Number(rawRes)
    if (res > 0) {
      if (deadlineMs !== null && this.onDeadlineScheduled) {
        this.onDeadlineScheduled(validNext.code, deadlineMs)
      }
      return {
        status: 'ok',
        snapshot: { ...validNext, seq: res },
        event: { ...validEvent, seq: res - extraEvents.length },
      }
    }
    if (res === -2) return { status: 'deduplicated' }
    if (res === -6) return { status: 'revoked' }
    if (res === -3) return { status: 'forbidden' }
    if (res === -4) return { status: 'deadline_expired' }
    if (res === -5) return { status: 'upload_invalid' }
    if (res === -1) return { status: 'not_found' }
    return { status: 'conflict' }
  }

  async publishRecordingLevel(input: {
    roomCode: string
    playerId: string
    seat: number
    recordingId: number
    level: number
    intervalMs: number
    maxHistory: number
  }): Promise<'ok' | 'throttled' | 'revoked' | 'forbidden' | 'not_found' | 'invalid_phase'> {
    const res = String(
      await runLuaScript(
        this.redis,
        RECORDING_LEVEL_LUA,
        6,
        roomStateKey(input.roomCode),
        roomKickedKey(input.roomCode),
        roomSeqKey(input.roomCode),
        roomEventsChannel(input.roomCode),
        `ep:room:${input.roomCode}:rec-level-cd:${input.seat}`,
        `ep:room:${input.roomCode}:rec-levels:${input.recordingId}:${input.seat}`,
        input.playerId,
        String(input.seat),
        String(input.recordingId),
        String(input.level),
        String(input.intervalMs),
        String(input.maxHistory),
        String(ttlWithJitter()),
      ),
    )
    if (
      res === 'ok' ||
      res === 'throttled' ||
      res === 'revoked' ||
      res === 'forbidden' ||
      res === 'not_found'
    ) {
      return res
    }
    return 'invalid_phase'
  }

  async throwSabotage(input: {
    roomCode: string
    playerId: string
    actorSeat: number
    idempotencyKey: string
    cardId: string
    kind: 'must' | 'banned'
    word: string
    targetSeat: number
  }): Promise<{
    status:
      | 'ok'
      | 'not_found'
      | 'invalid_phase'
      | 'forbidden'
      | 'revoked'
      | 'idempotency_conflict'
      | 'bad_request'
      | 'quota_exceeded'
      | 'corrupt'
    snapshot?: RoomSnapshot
    event?: SSEEvent
  }> {
    const ttlSeconds = ttlWithJitter()
    const keys = [
      roomStateKey(input.roomCode),
      roomSeqKey(input.roomCode),
      roomEventsChannel(input.roomCode),
      `ep:room:${input.roomCode}:sab:idem`,
      roomKickedKey(input.roomCode),
      DEADLINES_ZSET_KEY,
      DEADLINES_WAKE_KEY,
    ]
    const args = [
      input.playerId,
      input.cardId,
      input.kind,
      input.word,
      String(input.targetSeat),
      String(ttlSeconds),
      input.idempotencyKey,
      String(input.actorSeat),
    ]
    const loadSha = () => {
      if (this.sabotageScriptSha) return this.sabotageScriptSha
      const loading = this.redis.script('LOAD', THROW_SABOTAGE_LUA).then(String)
      this.sabotageScriptSha = loading
      void loading.catch(() => {
        if (this.sabotageScriptSha === loading) this.sabotageScriptSha = null
      })
      return loading
    }
    const evalScript = (sha: string) => this.redis.evalsha(sha, keys.length, ...keys, ...args)
    let rawResult: unknown
    try {
      rawResult = await evalScript(await loadSha())
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes('NOSCRIPT')) throw error
      this.sabotageScriptSha = null
      rawResult = await evalScript(await loadSha())
    }
    const result = z
      .object({
        status: z.enum([
          'ok',
          'not_found',
          'invalid_phase',
          'forbidden',
          'revoked',
          'idempotency_conflict',
          'bad_request',
          'quota_exceeded',
          'corrupt',
        ]),
        snapshot: z.unknown().optional(),
        event: z.unknown().optional(),
      })
      .strict()
      .parse(JSON.parse(String(rawResult)))
    if (result.status === 'ok') {
      return {
        status: result.status,
        snapshot: RoomSnapshot.parse(result.snapshot),
        event: SSEEvent.parse(result.event),
      }
    }
    return { status: result.status }
  }

  async isPlayerKicked(code: string, playerId: string): Promise<boolean> {
    return (await this.redis.sismember(roomKickedKey(code), playerId)) === 1
  }

  /** One comment per player per window, whichever server the phone reaches. */
  async claimCommentTurn(code: string, playerId: string, waitSeconds: number): Promise<boolean> {
    const key = roomCommentWaitKey(code, playerId)
    return (await this.redis.set(key, '1', 'EX', waitSeconds, 'NX')) === 'OK'
  }

  async submitPrediction(input: {
    roomCode: string
    playerId: string
    actorSeat: number
    targetSeat: number
    round?: number
  }): Promise<{
    status:
      | 'ok'
      | 'not_found'
      | 'revoked'
      | 'forbidden'
      | 'invalid_phase'
      | 'bad_request'
      | 'already_voted'
      | 'corrupt'
    targetSeat?: number
    predictionCount?: number
  }> {
    const round = input.round ?? 0
    const raw = await runLuaScript(
      this.redis,
      SUBMIT_PREDICTION_LUA,
      4,
      roomStateKey(input.roomCode),
      roomKickedKey(input.roomCode),
      `ep:room:${input.roomCode}:predict:${round}:voters`,
      `ep:room:${input.roomCode}:predict:${round}:choices`,
      input.playerId,
      String(input.actorSeat),
      String(input.targetSeat),
      String(ttlWithJitter()),
      String(round),
    )
    return z
      .object({
        status: z.enum([
          'ok',
          'not_found',
          'revoked',
          'forbidden',
          'invalid_phase',
          'bad_request',
          'already_voted',
          'corrupt',
        ]),
        targetSeat: z.number().int().optional(),
        predictionCount: z.number().int().nonnegative().optional(),
      })
      .strict()
      .parse(JSON.parse(String(raw)))
  }

  async submitVote(input: {
    roomCode: string
    playerId: string
    actorSeat: number
    seat: number
    choice: VoteChoice
    phase: 'SHOWTIME' | 'RUNOFF'
    round?: number
  }): Promise<{
    status:
      | 'ok'
      | 'not_found'
      | 'revoked'
      | 'forbidden'
      | 'invalid_phase'
      | 'bad_request'
      | 'already_voted'
      | 'corrupt'
    phase?: 'SHOWTIME' | 'RUNOFF'
    capCount?: number
    savedCount?: number
  }> {
    const round = input.round ?? 0
    const prefix = `ep:room:${input.roomCode}:vote:${input.phase}:${round}:${input.seat}`
    const raw = await runLuaScript(
      this.redis,
      SUBMIT_VOTE_LUA,
      7,
      roomStateKey(input.roomCode),
      roomKickedKey(input.roomCode),
      roomSeqKey(input.roomCode),
      roomEventsChannel(input.roomCode),
      `${input.phase === 'RUNOFF' ? `ep:room:${input.roomCode}:vote:RUNOFF:${round}` : prefix}:voters`,
      `${prefix}:tally`,
      `${prefix}:choices`,
      input.playerId,
      String(input.actorSeat),
      String(input.seat),
      input.choice,
      String(ttlWithJitter()),
      input.phase,
      String(round),
    )
    return z
      .object({
        status: z.enum([
          'ok',
          'not_found',
          'revoked',
          'forbidden',
          'invalid_phase',
          'bad_request',
          'already_voted',
          'corrupt',
        ]),
        phase: z.enum(['SHOWTIME', 'RUNOFF']).optional(),
        capCount: z.number().int().nonnegative().optional(),
        savedCount: z.number().int().nonnegative().optional(),
      })
      .strict()
      .parse(JSON.parse(String(raw)))
  }

  async recordSnipeHits(
    roomCode: string,
    hits: ReadonlyArray<{ thrownByPlayerId: string; entry: JurySnipeEntry }>,
  ): Promise<void> {
    if (hits.length === 0) return
    const key = `ep:room:${roomCode}:snipes`
    const ttl = ttlWithJitter()
    for (const hit of hits) {
      await this.redis.rpush(`${key}:${hit.thrownByPlayerId}`, JSON.stringify(hit.entry))
      await this.redis.expire(`${key}:${hit.thrownByPlayerId}`, ttl)
      await this.redis.sadd(`${key}:players`, hit.thrownByPlayerId)
    }
    await this.redis.expire(`${key}:players`, ttl)
  }

  async getVoteStatus(
    roomCode: string,
    viewerPlayerId: string | null,
  ): Promise<VoteStatusResponse | null> {
    const snapshot = await this.getSnapshot(roomCode)
    if (!snapshot) return null
    const round = snapshot.sabotageRound
    const rawPred = await this.redis.hgetall(`ep:room:${roomCode}:predict:${round}:choices`)
    const predictions: Record<string, number> = {}
    for (const [pid, val] of Object.entries(rawPred)) {
      const seat = Number(val)
      if (Number.isInteger(seat) && seat >= 1 && seat <= 16) predictions[pid] = seat
    }
    const myPredictionSeat = viewerPlayerId ? (predictions[viewerPlayerId] ?? null) : null

    const votePhase: 'SHOWTIME' | 'RUNOFF' =
      snapshot.phase === 'RUNOFF' ||
      (['RESULTS', 'CLOSED'].includes(snapshot.phase) &&
        (await this.redis.exists(`ep:room:${roomCode}:vote:RUNOFF:${round}:voters`)))
        ? 'RUNOFF'
        : 'SHOWTIME'
    const contestants = snapshot.players.filter((p) => p.role === 'defendant' || p.role === 'bot')
    const tallies: VoteStatusResponse['tallies'] = {}
    const myVoteBySeat: VoteStatusResponse['myVoteBySeat'] = {}

    await Promise.all(
      contestants.map(async (contestant) => {
        const prefix = `ep:room:${roomCode}:vote:${votePhase}:${round}:${contestant.seat}`
        const [rawTally, myChoice] = await Promise.all([
          this.redis.hgetall(`${prefix}:tally`),
          viewerPlayerId
            ? this.redis.hget(`${prefix}:choices`, viewerPlayerId)
            : Promise.resolve(null),
        ])
        tallies[String(contestant.seat)] = {
          capCount: Number(rawTally.cap ?? 0) || 0,
          savedCount: Number(rawTally.saved ?? 0) || 0,
        }
        if (myChoice === 'cap' || myChoice === 'saved') {
          myVoteBySeat[String(contestant.seat)] = myChoice
        }
      }),
    )

    const ranked = contestants
      .flatMap(({ id, seat }) => {
        const score = snapshot.scores.find(({ playerId }) => playerId === id)
        return score ? [{ seat, score }] : []
      })
      .sort((a, b) => compareScores(a.score, b.score) || a.seat - b.seat)
    const winnerSeat = ranked[0]?.seat ?? null
    const runoff = computeRunoffDecision(
      ranked.map(({ seat, score }) => ({ seat, score: score.totalScore })),
      snapshot.rules.scoring.runoffGap,
    )

    const jurors = snapshot.players
      .filter((p) => p.role === 'jury')
      .map((p) => ({ playerId: p.id, displayName: p.displayName }))
    const snipesByPlayerId: Record<string, JurySnipeEntry[]> = {}
    await Promise.all(
      jurors.map(async (juror) => {
        const items = await this.redis.lrange(
          `ep:room:${roomCode}:snipes:${juror.playerId}`,
          -16,
          -1,
        )
        snipesByPlayerId[juror.playerId] = items.flatMap((raw) => {
          try {
            return [JurySnipeEntry.parse(JSON.parse(raw))]
          } catch {
            return []
          }
        })
      }),
    )

    const revealPredictions = snapshot.phase === 'RESULTS' || snapshot.phase === 'CLOSED'
    const visiblePredictions: Record<string, number> = revealPredictions
      ? predictions
      : viewerPlayerId && predictions[viewerPlayerId] !== undefined
        ? { [viewerPlayerId]: predictions[viewerPlayerId] }
        : {}

    return {
      phase: snapshot.phase,
      myPredictionSeat,
      myVoteBySeat,
      tallies,
      runoff,
      mySnipes: viewerPlayerId ? (snipesByPlayerId[viewerPlayerId] ?? []) : [],
      juryStandings: computeJuryStandings({
        jurors,
        predictions: visiblePredictions,
        winnerSeat: revealPredictions ? winnerSeat : null,
        snipesByPlayerId,
        juryTop: snapshot.rules.points.juryTop,
        predictCorrectBonus: snapshot.rules.points.predictCorrect,
      }),
    }
  }

  /** Remembers which device a player joined from, so that sending them away can keep it out. */
  async rememberDevice(code: string, playerId: string, deviceId: string): Promise<void> {
    const key = roomDevicesKey(code)
    await this.redis.hset(key, playerId, deviceId)
    await this.redis.expire(key, ttlWithJitter())
  }

  async kickPlayer(code: string, playerId: string): Promise<void> {
    const key = roomKickedKey(code)
    const deviceId = await this.redis.hget(roomDevicesKey(code), playerId)
    await this.redis.sadd(key, playerId, ...(deviceId ? [deviceId] : []))
    await this.redis.expire(key, ttlWithJitter())
  }

  async enqueueTurnRequest(request: TurnRequest, queueKey = 'ep:turns:queue'): Promise<number> {
    const valid = TurnRequest.parse(request)
    return this.redis.rpush(queueKey, JSON.stringify(valid))
  }

  async getLocalRecordingClip(
    code: string,
    objectKey: string,
  ): Promise<{ body: Buffer; contentType: string } | null> {
    const intent = await this.recordingUploads.getIntent(code, objectKey)
    if (intent?.provider !== 'local') return null
    const body = await this.redis.getBuffer(`ep:room:${code}:recording-upload:object:${objectKey}`)
    if (!body || body.length === 0) return null
    return { body, contentType: intent.contentType }
  }

  async getLocalTtsAudio(
    code: string,
    turnKey: string,
  ): Promise<{ body: Buffer; contentType: string } | null> {
    const body = await this.redis.getBuffer(`ep:room:${code}:media:tts:${turnKey}`)
    if (!body || body.length === 0) return null
    return { body, contentType: 'audio/mpeg' }
  }

  private readonly customCardsCache = new Map<
    string,
    { cards: CustomCardEntry[]; expiresAt: number }
  >()

  private async evalLua(
    sha: string,
    script: string,
    keys: string[],
    args: (string | number)[],
  ): Promise<unknown> {
    try {
      return await this.redis.evalsha(sha, keys.length, ...keys, ...args)
    } catch (error) {
      if (error instanceof Error && error.message.includes('NOSCRIPT')) {
        return this.redis.eval(script, keys.length, ...keys, ...args)
      }
      throw error
    }
  }

  async listCustomCards(code: string, options?: { fresh?: boolean }): Promise<CustomCardEntry[]> {
    const now = Date.now()
    if (!options?.fresh) {
      const cached = this.customCardsCache.get(code)
      if (cached && cached.expiresAt > now) return cached.cards
    }
    const raw = await this.redis.hgetall(roomCustomCardsKey(code))
    const cards = Object.values(raw)
      .flatMap((value) => {
        try {
          return [CustomCardEntry.parse(JSON.parse(value))]
        } catch {
          return []
        }
      })
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    if (this.customCardsCache.size >= CUSTOM_CARDS_CACHE_MAX_ROOMS) {
      const oldest = this.customCardsCache.keys().next().value
      if (oldest) this.customCardsCache.delete(oldest)
    }
    this.customCardsCache.set(code, { cards, expiresAt: now + CUSTOM_CARDS_CACHE_TTL_MS })
    return cards
  }

  async addCustomCard(
    code: string,
    card: CustomCardEntry,
  ): Promise<
    | { status: 'ok'; card: CustomCardEntry }
    | { status: 'duplicate'; card: CustomCardEntry }
    | { status: 'quota_exceeded' }
  > {
    const valid = CustomCardEntry.parse(card)
    const raw = await this.evalLua(
      ADD_CUSTOM_CARD_SHA,
      ADD_CUSTOM_CARD_LUA,
      [roomCustomCardsKey(code)],
      [
        valid.id,
        JSON.stringify(valid),
        MAX_CUSTOM_CARDS_PER_ROOM,
        ttlWithJitter(),
        valid.kind,
        valid.word.toLowerCase(),
      ],
    )
    const parsed = z
      .object({
        status: z.enum(['ok', 'duplicate', 'quota_exceeded']),
        card: z.string().optional(),
      })
      .parse(JSON.parse(String(raw)))
    this.customCardsCache.delete(code)
    if (parsed.status === 'quota_exceeded') return { status: 'quota_exceeded' }
    return {
      status: parsed.status,
      card: CustomCardEntry.parse(JSON.parse(parsed.card ?? JSON.stringify(valid))),
    }
  }

  async moderateCustomCard(
    code: string,
    cardId: string,
    decision: 'approved' | 'rejected',
  ): Promise<CustomCardEntry | null> {
    const raw = await this.evalLua(
      MODERATE_CUSTOM_CARD_SHA,
      MODERATE_CUSTOM_CARD_LUA,
      [roomCustomCardsKey(code)],
      [cardId, decision, ttlWithJitter()],
    )
    this.customCardsCache.delete(code)
    if (!raw || typeof raw !== 'string') return null
    try {
      return CustomCardEntry.parse(JSON.parse(raw))
    } catch {
      return null
    }
  }

  async hasApprovedCustomCard(code: string, kind: CustomCardKind, word: string): Promise<boolean> {
    const cards = await this.listCustomCards(code, { fresh: true })
    return cards.some((c) => c.status === 'approved' && c.kind === kind && c.word === word)
  }
}
