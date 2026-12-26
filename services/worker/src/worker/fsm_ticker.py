"""Distributed FSM deadline ticker backed by Redis ZSET + SET NX PX locks."""

from __future__ import annotations

import json
import logging
import secrets
import threading
import time
from collections.abc import Callable
from typing import Protocol

from pydantic import ValidationError

from .challenges import auto_pick_missing_challenges
from .contracts import (
    BannedCardRefContract,
    ChallengePickedEvent,
    FlowStep,
    GameRulesContract,
    PhaseChangedEvent,
    PlayerContract,
    RecordingSeatContract,
    RecordingWindowContract,
    RoomPhase,
    RoomSnapshotContract,
    TurnRequestContract,
)
from .scenarios import ScenarioLoader

logger = logging.getLogger("worker.fsm_ticker")

DEADLINES_ZSET_KEY = "room:deadlines"
BASE_ROOM_TTL_SECONDS = 3 * 60 * 60
LOCK_TTL_MS = 5_000
_SEQ_SENTINEL = -999999

# Atomic 1-RTT state commit + monotonic seq INCR + deadline ZSET update + Pub/Sub fan-out.
# Patches top-level seq sentinel without cjson.encode (which turns empty JSON arrays [] into {}).
# Returns: > 0 (committed seq), 0 (CAS conflict), -1 (room not found).
_COMMIT_TRANSITION_LUA = """
local stateKey = KEYS[1]
local zsetKey = KEYS[2]
local channel = KEYS[3]
local seqKey = KEYS[4]
local expectedSeq = tonumber(ARGV[1])
local nextJson = ARGV[2]
local eventJson = ARGV[3]
local ttlSec = tonumber(ARGV[4])
local roomCode = ARGV[5]
local deadlineMs = ARGV[6]
local extraEvents = cjson.decode(ARGV[7])

local currentRaw = redis.call('GET', stateKey)
if not currentRaw then
  return -1
end
local ok, current = pcall(cjson.decode, currentRaw)
if not ok or type(current) ~= 'table' or tonumber(current['seq']) ~= expectedSeq then
  return 0
end

if not string.find(nextJson, '"seq":%-999999') or not string.find(eventJson, '"seq":%-999999') then
  return 0
end
for _, extraEventJson in ipairs(extraEvents) do
  if not string.find(extraEventJson, '"seq":%-999999') then return 0 end
end

local incremented = redis.call('INCR', seqKey)
local nextSeq = incremented
if nextSeq <= expectedSeq then
  nextSeq = expectedSeq + 1
  redis.call('SET', seqKey, tostring(nextSeq))
end
redis.call('EXPIRE', seqKey, ttlSec)

local finalSeq = nextSeq + #extraEvents
local finalNextJson, n1 = string.gsub(nextJson, '"seq":%-999999', '"seq":' .. tostring(finalSeq), 1)
local finalEventJson, n2 = string.gsub(
  eventJson, '"seq":%-999999', '"seq":' .. tostring(nextSeq), 1
)
if n1 ~= 1 or n2 ~= 1 then
  return 0
end

redis.call('SET', stateKey, finalNextJson, 'EX', ttlSec)
redis.call('SET', seqKey, tostring(finalSeq), 'EX', ttlSec)
if deadlineMs ~= '' then
  redis.call('ZADD', zsetKey, tonumber(deadlineMs), roomCode)
else
  redis.call('ZREM', zsetKey, roomCode)
end
redis.call('PUBLISH', channel, finalEventJson)
for index, extraEventJson in ipairs(extraEvents) do
  local extraSeq = nextSeq + index
  local finalExtraEventJson = string.gsub(
    extraEventJson, '"seq":%-999999', '"seq":' .. tostring(extraSeq), 1
  )
  redis.call('PUBLISH', channel, finalExtraEventJson)
end
return finalSeq
"""

# Conditional ZREM: only remove roomCode if its ZSET score is still <= observed now_ms,
# preventing a race that would delete a newly scheduled future deadline.
_CONDITIONAL_ZREM_LUA = """
local score = tonumber(redis.call('ZSCORE', KEYS[1], ARGV[1]))
if score and score <= tonumber(ARGV[2]) then
  return redis.call('ZREM', KEYS[1], ARGV[1])
end
return 0
"""

# Repair stale ZSET deadline when snapshot.phaseEndsAt > now_ms to stop 250ms poll churn.
_REPAIR_DEADLINE_LUA = """
local score = tonumber(redis.call('ZSCORE', KEYS[1], ARGV[1]))
local target = tonumber(ARGV[3])
if score and score <= tonumber(ARGV[2]) and target > score then
  redis.call('ZADD', KEYS[1], target, ARGV[1])
  return 1
end
return 0
"""

# Owner-checked lock release used ONLY if commit eval raises a transient Redis error.
_RELEASE_LOCK_LUA = """
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
"""


class RedisTickerClient(Protocol):
    def zrange(
        self, name: str, start: int, end: int, *, withscores: bool = False
    ) -> list[tuple[str, float]]: ...
    def blpop(self, keys: list[str], timeout: int = 0) -> object: ...

    def zrangebyscore(self, name: str, min: float | str, max: float | str) -> list[str]: ...
    def zrem(self, name: str, *values: str) -> int: ...
    def get(self, name: str) -> str | bytes | None: ...
    def set(self, name: str, value: str, *, nx: bool = False, px: int | None = None) -> object: ...
    def eval(self, script: str, numkeys: int, *keys_and_args: str | int) -> object: ...


DEFAULT_TURNS_QUEUE_KEY = "ep:turns:queue"
# The API puts something here whenever it changes a deadline.
DEADLINES_WAKE_KEY = f"{DEADLINES_ZSET_KEY}:wake"


def room_state_key(code: str) -> str:
    return f"ep:room:{code}:state"


def room_events_channel(code: str) -> str:
    return f"ep:room:{code}:events"


def room_seq_key(code: str) -> str:
    return f"ep:room:{code}:seq"


def fsm_lock_key(code: str, phase: RoomPhase, seq: int) -> str:
    return f"ep:lock:fsm:{code}:{phase}:{seq}"


def _ttl_with_jitter(base_seconds: int = BASE_ROOM_TTL_SECONDS) -> int:
    span = round(base_seconds * 0.1)
    return base_seconds + (secrets.randbelow(2 * span + 1) - span)


def phase_duration_ms(phase: RoomPhase, rules: GameRulesContract) -> int | None:
    mapping: dict[RoomPhase, int | None] = {
        "EYECATCH": rules.seconds.eyecatch * 1000,
        "SABOTAGE": rules.seconds.sabotage * 1000,
        "PREP": rules.seconds.prep * 1000,
        "TWIST": rules.seconds.twist * 1000,
        "CHALLENGE": rules.seconds.challengePick * 1000,
        "SHOWTIME": rules.seconds.record * 1000,
        "RUNOFF": rules.seconds.sabotage * 1000,
        "LOBBY": None,
        "RESULTS": None,
        "CLOSED": None,
    }
    return mapping[phase]


def _can_record(player: PlayerContract) -> bool:
    return player.role == "defendant" and player.connected and 1 <= player.seat <= 16


def _defendant_seats(snapshot: RoomSnapshotContract) -> list[int]:
    """One by one, a seat nobody can speak from would only stall the show."""
    if snapshot.rules.turnOrder == "oneByOne":
        return sorted(p.seat for p in snapshot.players if _can_record(p))
    return sorted(
        p.seat for p in snapshot.players if p.role in ("defendant", "bot") and 1 <= p.seat <= 16
    )


def _has_connected_jury(snapshot: RoomSnapshotContract) -> bool:
    return any(p.role == "jury" and p.connected for p in snapshot.players)


def _can_anyone_sabotage(snapshot: RoomSnapshotContract) -> bool:
    """Without an audience the speakers sabotage each other, which takes two of them."""
    return _has_connected_jury(snapshot) or sum(map(_can_record, snapshot.players)) > 1


def _should_trigger_runoff(snapshot: RoomSnapshotContract) -> bool:
    if snapshot.mode == "solo" or len(snapshot.scores) < 2 or not _has_connected_jury(snapshot):
        return False
    ordered = sorted(snapshot.scores, key=lambda s: s.totalScore, reverse=True)
    return ordered[0].totalScore - ordered[1].totalScore < snapshot.rules.scoring.runoffGap


def _next_flow_step(snapshot: RoomSnapshotContract) -> FlowStep | None:
    flow = snapshot.rules.flow
    remaining = flow[flow.index(snapshot.phase) + 1 :] if snapshot.phase in flow else flow
    for step in remaining:
        if step == "SABOTAGE" and (snapshot.mode == "solo" or not _can_anyone_sabotage(snapshot)):
            continue
        if step == "TWIST" and snapshot.rules.limits.twistsPerRound == 0:
            continue
        return step
    return None


def resolve_next_step(snapshot: RoomSnapshotContract) -> tuple[RoomPhase, int | None] | None:
    seats = _defendant_seats(snapshot)
    first_seat = seats[0] if seats else 1

    match snapshot.phase:
        case "LOBBY":
            return ("EYECATCH", None)
        case "EYECATCH" | "SABOTAGE" | "CHALLENGE" | "PREP" | "TWIST":
            step = _next_flow_step(snapshot)
            return (step, None) if step else ("SHOWTIME", first_seat)
        case "SHOWTIME":
            current = snapshot.activeDefendantSeat or 0
            remaining = [s for s in seats if s > current]
            if remaining:
                return ("SHOWTIME", remaining[0])
            return ("RUNOFF" if _should_trigger_runoff(snapshot) else "RESULTS", None)
        case "RUNOFF":
            return ("RESULTS", None)
        case "RESULTS":
            return ("LOBBY", None)
        case "CLOSED":
            return None


def compute_timeout_transition(
    snapshot: RoomSnapshotContract,
    now_ms: int,
    scenarios: ScenarioLoader | None = None,
) -> tuple[RoomSnapshotContract, PhaseChangedEvent, int | None, list[ChallengePickedEvent]] | None:
    if snapshot.phase == "CLOSED" or snapshot.phaseEndsAt is None or now_ms < snapshot.phaseEndsAt:
        return None
    if snapshot.phase == "SHOWTIME" and snapshot.recordingWindow is not None:
        window = snapshot.recordingWindow
        next_window = (
            window.model_copy(update={"stage": "finalizing"})
            if window.stage == "capturing"
            else None
        )
        seconds = (
            snapshot.rules.seconds.recordUpload or snapshot.rules.seconds.reconnect
            if next_window is not None
            else snapshot.rules.seconds.verdict or snapshot.rules.seconds.record
        )
        complete = all(item.status != "recording" for item in snapshot.recordingSeats)
        deadline = now_ms if next_window is not None and complete else now_ms + seconds * 1000
        seats = [
            item
            if next_window is not None or item.status != "recording"
            else RecordingSeatContract(seat=item.seat, status="failed")
            for item in snapshot.recordingSeats
        ]
        next_snapshot = snapshot.model_copy(
            update={
                "seq": snapshot.seq + 1,
                "serverNow": now_ms,
                "phaseEndsAt": deadline,
                "recordingWindow": next_window,
                "recordingSeats": seats,
            }
        )
        event = PhaseChangedEvent(
            type="phase.changed",
            roomCode=snapshot.code,
            seq=next_snapshot.seq,
            serverNow=now_ms,
            phase="SHOWTIME",
            phaseEndsAt=deadline,
            activeDefendantSeat=snapshot.activeDefendantSeat,
            recordingWindow=next_window,
            recordingSeats=seats,
        )
        return next_snapshot, event, deadline, []
    step = resolve_next_step(snapshot)
    if step is None:
        return None

    target_phase, next_seat = step
    duration = phase_duration_ms(target_phase, snapshot.rules)
    deadline_ms = None if duration is None else now_ms + duration
    next_seq = snapshot.seq + 1

    updates: dict[str, object] = {
        "phase": target_phase,
        "seq": next_seq,
        "serverNow": now_ms,
        "phaseEndsAt": deadline_ms,
        "activeDefendantSeat": next_seat,
    }
    if target_phase == "SABOTAGE" and snapshot.phase != "SABOTAGE":
        updates["sabotageRound"] = snapshot.sabotageRound + 1
        updates["sabotageCards"] = []
    if target_phase == "CHALLENGE":
        updates["challengeRound"] = snapshot.challengeRound + 1
        updates["challengeSelections"] = []
    elif target_phase == "LOBBY":
        updates["challengeSelections"] = []
        updates["recordingSeats"] = []
    one_by_one = snapshot.rules.turnOrder == "oneByOne"
    if target_phase == "SHOWTIME" and (one_by_one or snapshot.phase != "SHOWTIME"):
        if deadline_ms is None:
            raise ValueError("SHOWTIME requires a capture deadline")
        updates["recordingWindow"] = RecordingWindowContract(
            id=next_seq, stage="capturing", captureEndsAt=deadline_ms
        )
        updates["recordingSeats"] = [
            RecordingSeatContract(seat=player.seat, status="recording")
            for player in snapshot.players
            if _can_record(player) and (not one_by_one or player.seat == next_seat)
        ]
    else:
        updates["recordingWindow"] = None
    if target_phase in ("PREP", "LOBBY"):
        updates["readyPlayerIds"] = []

    auto_events: list[ChallengePickedEvent] = []
    if snapshot.phase == "CHALLENGE":
        selections, auto_picks = auto_pick_missing_challenges(
            snapshot.model_copy(update=updates), (scenarios or ScenarioLoader()).load_deck()
        )
        updates["challengeSelections"] = selections
        auto_events = [
            ChallengePickedEvent(
                type="challenge.picked",
                roomCode=snapshot.code,
                seq=next_seq,
                serverNow=now_ms,
                seat=selection.seat,
                challengeId=selection.challengeId,
                autoPicked=True,
            )
            for selection in auto_picks
        ]

    next_snapshot = snapshot.model_copy(update=updates)
    event_data: dict[str, object] = {
        "type": "phase.changed",
        "roomCode": snapshot.code,
        "seq": next_seq,
        "serverNow": now_ms,
        "phase": target_phase,
        "phaseEndsAt": deadline_ms,
        "activeDefendantSeat": next_seat,
        "sabotageRound": updates.get("sabotageRound"),
        "recordingWindow": updates["recordingWindow"],
        "recordingSeats": updates.get("recordingSeats"),
    }
    event = PhaseChangedEvent.model_validate(event_data)
    return next_snapshot, event, deadline_ms, auto_events


def _serialize_with_seq_sentinel(json_str: str, draft_seq: int) -> str:
    """Replace top-level `"seq":<draft_seq>` with sentinel so Lua patches the final seq cleanly."""
    needle = f'"seq":{draft_seq}'
    replacement = f'"seq":{_SEQ_SENTINEL}'
    if needle not in json_str:
        raise ValueError(f"Expected top-level {needle} in serialized payload")
    return json_str.replace(needle, replacement, 1)


class FsmDeadlineTicker:
    def __init__(
        self,
        redis_client: RedisTickerClient,
        *,
        clock_ms: Callable[[], int] | None = None,
        lock_ttl_ms: int = LOCK_TTL_MS,
        scenarios: ScenarioLoader | None = None,
        waiting_client: RedisTickerClient | None = None,
        stop_key: str | None = None,
    ) -> None:
        self._redis = redis_client
        self._waiting = waiting_client or redis_client
        self._sleep_keys = [DEADLINES_WAKE_KEY, *([stop_key] if stop_key else [])]
        self._clock_ms = clock_ms or (lambda: int(time.time() * 1000))
        self._lock_ttl_ms = lock_ttl_ms
        self._scenarios = scenarios or ScenarioLoader()

    def _conditional_zrem(self, code: str, now_ms: int) -> None:
        self._redis.eval(_CONDITIONAL_ZREM_LUA, 1, DEADLINES_ZSET_KEY, code, str(now_ms))

    def _repair_deadline(self, code: str, now_ms: int, target_ms: int) -> None:
        self._redis.eval(
            _REPAIR_DEADLINE_LUA,
            1,
            DEADLINES_ZSET_KEY,
            code,
            str(now_ms),
            str(target_ms),
        )

    def seconds_to_next_deadline(self) -> float | None:
        first = self._redis.zrange(DEADLINES_ZSET_KEY, 0, 0, withscores=True)
        return (first[0][1] - self._clock_ms()) / 1000 if first else None

    def sleep_until_woken(self, seconds: int) -> None:
        self._waiting.blpop(self._sleep_keys, timeout=seconds)

    def tick_once(self) -> list[PhaseChangedEvent]:
        now_ms = self._clock_ms()
        due_codes = self._redis.zrangebyscore(DEADLINES_ZSET_KEY, "-inf", now_ms)
        emitted: list[PhaseChangedEvent] = []

        for raw_code in due_codes:
            try:
                code = raw_code.decode("utf-8") if isinstance(raw_code, bytes) else str(raw_code)
            except UnicodeDecodeError:
                logger.warning("skipping non-utf8 room code in deadlines ZSET")
                continue
            try:
                event = self._process_room(code, now_ms)
            except Exception:
                logger.exception("fsm ticker failed processing room", extra={"roomCode": code})
                continue
            if event is not None:
                emitted.append(event)
        return emitted

    def _enqueue_failed_recording_turns(
        self,
        prev_snapshot: RoomSnapshotContract,
        next_snapshot: RoomSnapshotContract,
    ) -> None:
        if (
            prev_snapshot.phase != "SHOWTIME"
            or prev_snapshot.recordingWindow is None
            or next_snapshot.recordingWindow is not None
            or not hasattr(self._redis, "rpush")
        ):
            return
        recording_id = prev_snapshot.recordingWindow.id
        prev_status = {item.seat: item.status for item in prev_snapshot.recordingSeats}
        situation_id = prev_snapshot.situationId
        if situation_id is None:
            try:
                stage = self._scenarios.load_stage(prev_snapshot.stageId, prev_snapshot.locale)
                situation_id = next(iter(stage.situations.keys()), "s1")
            except Exception:
                situation_id = "s1"

        for seat_entry in next_snapshot.recordingSeats:
            if seat_entry.status != "failed" or prev_status.get(seat_entry.seat) == "failed":
                continue
            player = next(
                (
                    p
                    for p in next_snapshot.players
                    if p.seat == seat_entry.seat and p.role in ("defendant", "bot")
                ),
                None,
            )
            if player is None:
                continue
            seat_cards = [c for c in next_snapshot.sabotageCards if c.targetSeat == player.seat]
            must_words = [c.word for c in seat_cards if c.kind == "must"][:6]
            banned_entries = [c for c in seat_cards if c.kind == "banned"][:6]
            challenge_id = next(
                (
                    sel.challengeId
                    for sel in next_snapshot.challengeSelections
                    if sel.seat == player.seat
                ),
                None,
            )
            req = TurnRequestContract(
                turnId=f"rec-{recording_id}-s{player.seat}",
                roomCode=next_snapshot.code,
                stageId=next_snapshot.stageId,
                situationId=situation_id,
                twistId=next_snapshot.twistId,
                locale=next_snapshot.locale,
                seat=player.seat,
                playerId=player.id,
                displayName=player.displayName,
                inputMethod="voice",
                transcript="",
                audioClipKey=None,
                durationSeconds=0.0,
                mustWords=must_words,
                bannedWords=[c.word for c in banned_entries],
                bannedCards=[
                    BannedCardRefContract(word=c.word, thrownByPlayerId=c.thrownByPlayerId)
                    for c in banned_entries
                ],
                previousTurnsSummary=[],
                challengeId=challenge_id,
            )
            self._redis.rpush(DEFAULT_TURNS_QUEUE_KEY, req.model_dump_json())  # type: ignore[attr-defined]

    def _process_room(self, code: str, now_ms: int) -> PhaseChangedEvent | None:
        raw_state = self._redis.get(room_state_key(code))
        if not raw_state:
            self._conditional_zrem(code, now_ms)
            return None

        try:
            text = raw_state.decode("utf-8") if isinstance(raw_state, bytes) else raw_state
            snapshot = RoomSnapshotContract.model_validate(json.loads(text))
        except (UnicodeDecodeError, ValueError, ValidationError):
            logger.warning(
                "removing corrupt room snapshot from deadlines", extra={"roomCode": code}
            )
            self._conditional_zrem(code, now_ms)
            return None

        if snapshot.phase == "CLOSED" or snapshot.phaseEndsAt is None:
            self._conditional_zrem(code, now_ms)
            return None

        if now_ms < snapshot.phaseEndsAt:
            self._repair_deadline(code, now_ms, snapshot.phaseEndsAt)
            return None

        try:
            transition = compute_timeout_transition(snapshot, now_ms, self._scenarios)
        except ValidationError:
            logger.warning(
                "invalid timeout transition; removing deadline", extra={"roomCode": code}
            )
            self._conditional_zrem(code, now_ms)
            return None

        if transition is None:
            return None

        lock_key = fsm_lock_key(code, snapshot.phase, snapshot.seq)
        lock_token = secrets.token_hex(8)
        if not self._redis.set(lock_key, lock_token, nx=True, px=self._lock_ttl_ms):
            return None

        next_snap, event, deadline_ms, auto_events = transition
        # exclude_unset keeps explicit nulls (phaseEndsAt) and omits unset avatarId
        next_json = _serialize_with_seq_sentinel(
            next_snap.model_dump_json(exclude_unset=True),
            next_snap.seq,
        )
        event_json = _serialize_with_seq_sentinel(
            event.model_dump_json(exclude_unset=True), event.seq
        )
        extra_events_json = json.dumps(
            [
                _serialize_with_seq_sentinel(auto_event.model_dump_json(), auto_event.seq)
                for auto_event in auto_events
            ],
            separators=(",", ":"),
        )

        try:
            raw_committed = self._redis.eval(
                _COMMIT_TRANSITION_LUA,
                4,
                room_state_key(code),
                DEADLINES_ZSET_KEY,
                room_events_channel(code),
                room_seq_key(code),
                str(snapshot.seq),
                next_json,
                event_json,
                str(_ttl_with_jitter()),
                code,
                "" if deadline_ms is None else str(deadline_ms),
                extra_events_json,
            )
        except Exception:
            try:
                self._redis.eval(_RELEASE_LOCK_LUA, 1, lock_key, lock_token)
            except Exception:
                logger.debug("failed to release lock after eval error", extra={"roomCode": code})
            raise

        committed_seq = int(raw_committed) if isinstance(raw_committed, (int, str)) else 0
        if committed_seq > 0:
            self._enqueue_failed_recording_turns(snapshot, next_snap)
            return event.model_copy(update={"seq": committed_seq - len(auto_events)})
        logger.debug(
            "fsm transition skipped due to CAS conflict or missing room",
            extra={"roomCode": code, "result": committed_seq},
        )
        return None


# Shorter than the time after which networks drop a silent connection.
LONGEST_SLEEP_S = 240


def run_ticker_loop(
    ticker: FsmDeadlineTicker,
    stop_event: threading.Event,
    *,
    poll_interval_seconds: float = 0.25,
    longest_sleep_seconds: int = LONGEST_SLEEP_S,
    max_backoff_seconds: float = 5.0,
) -> None:
    # Redis is billed per command, so the clock sleeps until the next deadline instead of asking
    # again and again. Whoever changes a deadline wakes it.
    backoff = poll_interval_seconds
    while not stop_event.is_set():
        try:
            ticker.tick_once()
            backoff = poll_interval_seconds
            left = ticker.seconds_to_next_deadline()
            if left is None or left >= 1:
                whole = longest_sleep_seconds if left is None else int(left)
                ticker.sleep_until_woken(min(whole, longest_sleep_seconds))
            else:
                stop_event.wait(left if left > 0 else poll_interval_seconds)
        except Exception:
            if stop_event.is_set():
                break
            logger.exception("fsm ticker loop iteration failed; backing off")
            stop_event.wait(backoff)
            backoff = min(max_backoff_seconds, max(0.5, backoff * 2.0))
