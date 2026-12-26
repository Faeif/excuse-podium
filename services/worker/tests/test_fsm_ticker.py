import json
import os
import secrets
import threading
import time
from pathlib import Path

import pytest
import redis as redis_lib

from worker.challenges import challenge_options
from worker.contracts import RoomSnapshotContract
from worker.fsm_ticker import (
    DEADLINES_ZSET_KEY,
    FsmDeadlineTicker,
    compute_timeout_transition,
    fsm_lock_key,
    resolve_next_step,
    room_events_channel,
    room_seq_key,
    room_state_key,
    run_ticker_loop,
)
from worker.scenarios import ScenarioLoader

FIXTURE_PATH = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "contracts"
    / "fixtures"
    / "room-snapshot.valid.json"
)


class FakeRedis:
    """In-memory Redis mirroring ZSET, SET NX PX lock, conditional ZREM, and monotonic Lua CAS."""

    def __init__(self) -> None:
        self.kv: dict[str, str | bytes] = {}
        self.locks: dict[str, tuple[str, int]] = {}
        self.zsets: dict[str, dict[str, float]] = {}
        self.published: list[tuple[str, str]] = []
        self.eval_calls = 0
        self.blocks: list[int] = []
        self.now_ms = 1_767_580_000_000

    def seed_room(self, snapshot: RoomSnapshotContract, seq_counter: int | None = None) -> None:
        self.kv[room_state_key(snapshot.code)] = snapshot.model_dump_json(exclude_unset=True)
        self.kv[room_seq_key(snapshot.code)] = str(
            snapshot.seq if seq_counter is None else seq_counter
        )
        zset = self.zsets.setdefault(DEADLINES_ZSET_KEY, {})
        if snapshot.phaseEndsAt is not None:
            zset[snapshot.code] = float(snapshot.phaseEndsAt)
        else:
            zset.pop(snapshot.code, None)

    def zrange(
        self, name: str, start: int, end: int, *, withscores: bool = False
    ) -> list[tuple[str, float]]:
        return sorted(self.zsets.get(name, {}).items(), key=lambda kv: kv[1])[start : end + 1]

    def blpop(self, keys: list[str], timeout: int = 0) -> None:
        self.blocks.append(timeout)

    def zrangebyscore(self, name: str, min: float | str, max: float | str) -> list[str]:
        upper = float("inf") if max == "+inf" else float(max)
        lower = float("-inf") if min == "-inf" else float(min)
        zset = self.zsets.get(name, {})
        return [
            member
            for member, score in sorted(zset.items(), key=lambda kv: kv[1])
            if lower <= score <= upper
        ]

    def zrem(self, name: str, *values: str) -> int:
        zset = self.zsets.get(name, {})
        removed = 0
        for value in values:
            if value in zset:
                del zset[value]
                removed += 1
        return removed

    def get(self, name: str) -> str | bytes | None:
        return self.kv.get(name)

    def set(self, name: str, value: str, *, nx: bool = False, px: int | None = None) -> bool:
        existing = self.locks.get(name)
        if existing is not None and self.now_ms >= existing[1]:
            del self.locks[name]
        if nx and name in self.locks:
            return False
        if px is not None:
            self.locks[name] = (value, self.now_ms + px)
        self.kv[name] = value
        return True

    def eval(self, script: str, _numkeys: int, *keys_and_args: str | int) -> int:
        self.eval_calls += 1

        if "ZSCORE" in script and "ZREM" in script:
            zset_key, member, now_ms = (
                str(keys_and_args[0]),
                str(keys_and_args[1]),
                float(keys_and_args[2]),
            )
            zset = self.zsets.get(zset_key, {})
            score = zset.get(member)
            if score is not None and score <= now_ms:
                del zset[member]
                return 1
            return 0

        if "ZSCORE" in script and "ZADD" in script:
            zset_key, member, now_ms, target = (
                str(keys_and_args[0]),
                str(keys_and_args[1]),
                float(keys_and_args[2]),
                float(keys_and_args[3]),
            )
            zset = self.zsets.setdefault(zset_key, {})
            score = zset.get(member)
            if score is not None and score <= now_ms and target > score:
                zset[member] = target
                return 1
            return 0

        if "DEL" in script:
            lock_key, token = str(keys_and_args[0]), str(keys_and_args[1])
            existing = self.locks.get(lock_key)
            if existing and existing[0] == token:
                del self.locks[lock_key]
                self.kv.pop(lock_key, None)
                return 1
            return 0

        state_key, zset_key, channel, seq_key = (
            str(keys_and_args[0]),
            str(keys_and_args[1]),
            str(keys_and_args[2]),
            str(keys_and_args[3]),
        )
        expected_seq = int(keys_and_args[4])
        next_json = str(keys_and_args[5])
        event_json = str(keys_and_args[6])
        room_code = str(keys_and_args[8])
        deadline_raw = str(keys_and_args[9])
        extra_events_raw = str(keys_and_args[10])

        raw = self.kv.get(state_key)
        if raw is None:
            return -1
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        if json.loads(decoded).get("seq") != expected_seq:
            return 0

        cur_counter = int(str(self.kv.get(seq_key, "0"))) + 1
        next_seq = max(cur_counter, expected_seq + 1)
        self.kv[seq_key] = str(next_seq)

        extra_events = json.loads(extra_events_raw)
        final_seq = next_seq + len(extra_events)
        final_next = next_json.replace('"seq":-999999', f'"seq":{final_seq}', 1)
        final_event = event_json.replace('"seq":-999999', f'"seq":{next_seq}', 1)
        self.kv[state_key] = final_next
        self.kv[seq_key] = str(final_seq)
        zset = self.zsets.setdefault(zset_key, {})
        if deadline_raw != "":
            zset[room_code] = float(deadline_raw)
        else:
            zset.pop(room_code, None)
        self.published.append((channel, final_event))
        for offset, extra_event_json in enumerate(extra_events, start=1):
            event_seq = next_seq + offset
            self.published.append(
                (channel, extra_event_json.replace('"seq":-999999', f'"seq":{event_seq}', 1))
            )
        return final_seq


def _load_room(**overrides: object) -> RoomSnapshotContract:
    data = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    data.update(overrides)
    return RoomSnapshotContract.model_validate(data)


def test_capture_finalizes_then_starts_playback_for_first_seat():
    deadline = 1_767_580_015_000
    redis = FakeRedis()
    rules = _load_room().rules.model_dump(mode="json", exclude_none=True)
    snapshot = _load_room(
        rules={**rules, "seconds": {**rules["seconds"], "record": 15, "verdict": 22}},
        phase="SHOWTIME",
        seq=4,
        phaseEndsAt=deadline,
        activeDefendantSeat=1,
        recordingWindow={"id": 4, "stage": "capturing", "captureEndsAt": deadline},
        recordingSeats=[{"seat": 1, "status": "recording"}],
    )
    redis.seed_room(snapshot)
    redis.now_ms = deadline
    ticker = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms)
    ticker.tick_once()
    current = RoomSnapshotContract.model_validate_json(str(redis.kv[room_state_key("R327")]))
    assert current.recordingWindow is not None and current.recordingWindow.stage == "finalizing"
    assert current.activeDefendantSeat == 1
    assert (
        current.phaseEndsAt
        == deadline + (current.rules.seconds.recordUpload or current.rules.seconds.reconnect) * 1000
    )
    redis.now_ms = current.phaseEndsAt
    ticker.tick_once()
    current = RoomSnapshotContract.model_validate_json(str(redis.kv[room_state_key("R327")]))
    assert current.recordingWindow is None
    assert current.phaseEndsAt == redis.now_ms + 22_000
    assert current.activeDefendantSeat == 1
    assert current.recordingSeats[0].status == "failed"


def test_eyecatch_timeout_starts_a_fresh_sabotage_round():
    deadline = 1_767_580_015_000
    redis = FakeRedis()
    snapshot = _load_room(
        phase="EYECATCH",
        phaseEndsAt=deadline,
        sabotageRound=2,
        sabotageCards=[
            {
                "id": "old",
                "kind": "banned",
                "word": "ลืม",
                "targetSeat": 1,
                "thrownByPlayerId": "jury-1",
            }
        ],
    )
    redis.seed_room(snapshot)
    redis.now_ms = deadline
    ticker = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms)
    events = ticker.tick_once()
    saved = RoomSnapshotContract.model_validate_json(str(redis.kv[room_state_key("R327")]))
    assert saved.sabotageRound == 3
    assert saved.sabotageCards == []
    assert events[0].sabotageRound == 3


def test_ticker_monotonic_seq_after_burst_and_publishes_phase_changed():
    redis = FakeRedis()
    deadline = 1_767_580_015_000
    # Simulate reaction.burst / consumer.py bumping seq_counter to 7 while state.seq is 3
    snap = _load_room(phase="SABOTAGE", seq=3, phaseEndsAt=deadline)
    redis.seed_room(snap, seq_counter=7)
    redis.now_ms = deadline

    ticker = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms)
    emitted = ticker.tick_once()

    assert len(emitted) == 1
    assert emitted[0].phase == "CHALLENGE"
    assert emitted[0].seq == 8  # Strictly > seq_counter (7), never regresses to 4!
    stored = RoomSnapshotContract.model_validate_json(str(redis.kv[room_state_key("R327")]))
    assert stored.seq == 8
    assert stored.readyPlayerIds == []
    assert json.loads(redis.published[0][1])["seq"] == 8


def test_real_lock_contention_and_lua_cas_conflict():
    redis = FakeRedis()
    deadline = 1_767_580_015_000
    snap = _load_room(phase="EYECATCH", seq=2, phaseEndsAt=deadline)
    redis.seed_room(snap)
    redis.now_ms = deadline

    # 1. Pre-acquire lock as worker A -> worker B sees due room, hits SET NX PX=False, skips eval!
    lock = fsm_lock_key("R327", "EYECATCH", 2)
    assert redis.set(lock, "worker-a-token", nx=True, px=5_000) is True
    worker_b = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms)
    assert worker_b.tick_once() == []
    assert redis.eval_calls == 0

    # 2. Release lock, but simulate concurrent host seq bump right before eval -> CAS returns 0!
    redis.locks.clear()
    orig_eval = redis.eval

    def racing_eval(script: str, numkeys: int, *args: str | int) -> int:
        # Bump stored state.seq from 2 -> 3 right before Lua checks expectedSeq=2
        bumped = snap.model_copy(update={"seq": 3})
        redis.kv[room_state_key("R327")] = bumped.model_dump_json(exclude_unset=True)
        return orig_eval(script, numkeys, *args)

    redis.eval = racing_eval  # type: ignore[method-assign]
    assert worker_b.tick_once() == []
    assert len(redis.published) == 0


def test_conditional_zrem_does_not_delete_newly_scheduled_future_deadline():
    redis = FakeRedis()
    now_ms = 1_767_580_050_000
    redis.now_ms = now_ms

    # Race: room due at now_ms, GET returns None, concurrently host sets a future deadline!
    redis.zsets[DEADLINES_ZSET_KEY] = {"R327": float(now_ms)}
    orig_get = redis.get

    def racing_get(key: str) -> str | bytes | None:
        res = orig_get(key)
        # Concurrently host starts new game with future deadline now_ms + 3000
        redis.zsets[DEADLINES_ZSET_KEY]["R327"] = float(now_ms + 3_000)
        return res

    redis.get = racing_get  # type: ignore[method-assign]
    ticker = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms)
    assert ticker.tick_once() == []
    # Future deadline MUST NOT be wiped!
    assert redis.zsets[DEADLINES_ZSET_KEY]["R327"] == float(now_ms + 3_000)


def test_poison_pill_seat17_corrupt_utf8_and_per_room_isolation():
    redis = FakeRedis()
    deadline = 1_767_580_015_000
    redis.now_ms = deadline

    # Room 1: corrupt non-UTF8 bytes
    redis.kv[room_state_key("BAD1")] = b"\xff\xfe"
    redis.zsets.setdefault(DEADLINES_ZSET_KEY, {})["BAD1"] = float(deadline)

    # Room 2: player with seat=17 (>16 cap) -> ignored safely, falls back to valid seat 1!
    valid_snap = _load_room(
        code="AK22",
        phase="TWIST",
        seq=5,
        phaseEndsAt=deadline,
        players=[
            {"id": "h1", "seat": 0, "role": "host", "displayName": "Host", "connected": True},
            {"id": "d1", "seat": 1, "role": "defendant", "displayName": "Beam", "connected": True},
            {
                "id": "d17",
                "seat": 17,
                "role": "defendant",
                "displayName": "Overflow",
                "connected": True,
            },
        ],
    )
    redis.seed_room(valid_snap)

    ticker = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms)
    emitted = ticker.tick_once()

    assert "BAD1" not in redis.zsets[DEADLINES_ZSET_KEY]
    assert len(emitted) == 1
    assert emitted[0].roomCode == "AK22"
    assert emitted[0].phase == "SHOWTIME"
    assert emitted[0].activeDefendantSeat == 1


@pytest.mark.parametrize(
    ("flow", "mode", "phase", "expected"),
    [
        (["PREP", "SABOTAGE"], "party", "EYECATCH", "PREP"),
        (["PREP", "SABOTAGE"], "party", "SABOTAGE", "SHOWTIME"),
        (["SABOTAGE", "TWIST"], "solo", "EYECATCH", "TWIST"),
        (["SABOTAGE", "CHALLENGE", "PREP", "TWIST"], "party", "CHALLENGE", "PREP"),
    ],
)
def test_next_step_follows_the_room_flow(flow: list[str], mode: str, phase: str, expected: str):
    rules = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))["rules"]
    snap = _load_room(phase=phase, mode=mode, rules={**rules, "flow": flow})
    step = resolve_next_step(snap)
    assert step is not None and step[0] == expected


def test_showtime_multi_seat_solo_and_no_twist_paths():
    redis = FakeRedis()
    t0 = 1_767_580_000_000
    redis.now_ms = t0

    # Multi-seat SHOWTIME: seat 1 -> seat 2 -> RESULTS (solo skips RUNOFF)
    snap = _load_room(
        code="S4L2",
        mode="solo",
        phase="SHOWTIME",
        seq=6,
        activeDefendantSeat=1,
        phaseEndsAt=t0,
        players=[
            {"id": "h1", "seat": 0, "role": "host", "displayName": "Host", "connected": True},
            {"id": "d1", "seat": 1, "role": "defendant", "displayName": "Beam", "connected": True},
            {"id": "b2", "seat": 2, "role": "bot", "displayName": "Bot2", "connected": True},
        ],
    )
    redis.seed_room(snap)
    ticker = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms)

    ev1 = ticker.tick_once()
    assert len(ev1) == 1 and ev1[0].phase == "SHOWTIME" and ev1[0].activeDefendantSeat == 2

    redis.now_ms = int(ev1[0].phaseEndsAt or t0)
    ev2 = ticker.tick_once()
    assert len(ev2) == 1 and ev2[0].phase == "RESULTS" and ev2[0].phaseEndsAt is None
    assert "S4L2" not in redis.zsets[DEADLINES_ZSET_KEY]


@pytest.mark.parametrize(
    ("deadline", "asleep_for"),
    [(None, 240), (60_000, 60), (900_000, 240)],
)
def test_the_clock_sleeps_until_the_next_deadline(deadline: int | None, asleep_for: int) -> None:
    stop_event = threading.Event()

    class _StopsWhenAsleep(FakeRedis):
        def blpop(self, keys: list[str], timeout: int = 0) -> None:
            super().blpop(keys, timeout)
            stop_event.set()

    redis = _StopsWhenAsleep()
    redis.seed_room(_load_room(phase="SABOTAGE", seq=3, phaseEndsAt=deadline))
    run_ticker_loop(FsmDeadlineTicker(redis, clock_ms=lambda: 0), stop_event)
    assert redis.blocks == [asleep_for]


def test_a_room_that_cannot_be_moved_on_is_not_tried_without_pause() -> None:
    waits: list[float] = []

    class _StopAfterOneWait(threading.Event):
        def wait(self, timeout: float | None = None) -> bool:
            waits.append(timeout or 0.0)
            self.set()
            return True

    redis = FakeRedis()
    redis.zsets[DEADLINES_ZSET_KEY] = {"S4L2": 1.0}
    redis.get = lambda name: "not json"  # type: ignore[method-assign]
    redis.zrem = lambda name, *values: 0  # type: ignore[method-assign]
    redis.eval = lambda *_: 0  # type: ignore[method-assign]
    run_ticker_loop(FsmDeadlineTicker(redis, clock_ms=lambda: 5_000), _StopAfterOneWait())
    assert waits == [0.25]


def test_run_ticker_loop_survives_transient_error_and_recovers():
    redis = FakeRedis()
    deadline = 1_767_580_015_000
    snap = _load_room(phase="SABOTAGE", seq=3, phaseEndsAt=deadline)
    redis.seed_room(snap)
    redis.now_ms = deadline

    attempts = 0
    orig_zrange = redis.zrangebyscore

    def flaky_zrange(name: str, lo: float | str, hi: float | str) -> list[str]:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise RuntimeError("transient redis outage")
        return orig_zrange(name, lo, hi)

    redis.zrangebyscore = flaky_zrange  # type: ignore[method-assign]
    ticker = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms)
    stop_event = threading.Event()
    thread = threading.Thread(
        target=run_ticker_loop,
        args=(ticker, stop_event),
        kwargs={"poll_interval_seconds": 0.02, "max_backoff_seconds": 0.05},
        daemon=True,
    )
    thread.start()

    wait_deadline = time.monotonic() + 1.5
    while not redis.published and time.monotonic() < wait_deadline:
        time.sleep(0.01)

    stop_event.set()
    thread.join(timeout=1.0)

    assert not thread.is_alive()
    assert attempts >= 2
    assert len(redis.published) == 1


def test_challenge_timeout_commits_deterministic_auto_pick_with_monotonic_event_seq():
    redis = FakeRedis()
    deadline = 1_767_580_015_000
    snap = _load_room(
        phase="CHALLENGE",
        seq=7,
        phaseEndsAt=deadline,
        challengeRound=1,
        challengeSelections=[],
    )
    redis.seed_room(snap, seq_counter=7)
    redis.now_ms = deadline

    emitted = FsmDeadlineTicker(redis, clock_ms=lambda: redis.now_ms).tick_once()

    assert len(emitted) == 1
    assert emitted[0].phase == "PREP"
    saved = RoomSnapshotContract.model_validate_json(str(redis.kv[room_state_key("R327")]))
    assert len(saved.challengeSelections) == 1
    selection = saved.challengeSelections[0]
    expected = challenge_options(
        ScenarioLoader().load_deck(),
        saved.code,
        saved.challengeRound,
        selection.seat,
        saved.rules.limits.challengeChoices,
    )[0]
    assert selection.seat == 1
    assert selection.challengeId == expected.id
    assert selection.autoPicked is True
    assert saved.seq == 9
    published = [json.loads(message) for _, message in redis.published]
    assert [event["type"] for event in published] == ["phase.changed", "challenge.picked"]
    assert [event["seq"] for event in published] == [8, 9]
    assert json.loads(redis.published[0][1])["phase"] == "PREP"


def test_live_redis_lua_preserves_empty_arrays_and_monotonic_seq():
    redis_url = os.environ.get("REDIS_URL", "redis://127.0.0.1:6379")
    client = redis_lib.Redis.from_url(redis_url, decode_responses=True)
    try:
        client.ping()
    except redis_lib.RedisError as exc:
        if os.environ.get("REQUIRE_REDIS") == "1":
            pytest.fail(f"REQUIRE_REDIS=1 but Redis at {redis_url} is unreachable: {exc}")
        pytest.skip("local Redis not running")

    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    code = "".join(secrets.choice(alphabet) for _ in range(4))
    deadline = int(time.time() * 1000)
    snap = _load_room(code=code, phase="SABOTAGE", seq=3, phaseEndsAt=deadline, scores=[])
    try:
        client.set(room_state_key(code), snap.model_dump_json(exclude_unset=True), ex=60)
        client.set(room_seq_key(code), "5", ex=60)
        client.zadd(DEADLINES_ZSET_KEY, {code: deadline})

        pubsub = client.pubsub()
        pubsub.subscribe(room_events_channel(code))
        ticker = FsmDeadlineTicker(client, clock_ms=lambda: deadline)
        emitted = [event for event in ticker.tick_once() if event.roomCode == code]
        assert len(emitted) == 1
        assert emitted[0].seq == 6
        assert emitted[0].phase == "CHALLENGE"

        raw = client.get(room_state_key(code))
        assert raw is not None
        parsed = RoomSnapshotContract.model_validate_json(raw)
        assert parsed.seq == 6
        assert parsed.readyPlayerIds == []
        assert parsed.scores == []
        pubsub.close()
    finally:
        client.delete(
            room_state_key(code),
            room_seq_key(code),
            fsm_lock_key(code, "SABOTAGE", 3),
        )
        client.zrem(DEADLINES_ZSET_KEY, code)
        client.close()


def test_one_at_a_time_opens_the_mic_for_the_next_connected_speaker():
    rules = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))["rules"]
    now = 1_767_580_000_000
    show = _load_room(
        phase="SHOWTIME",
        activeDefendantSeat=1,
        phaseEndsAt=now,
        rules={**rules, "turnOrder": "oneByOne"},
        recordingSeats=[{"seat": 1, "status": "uploaded"}],
        players=[
            {"id": "d1", "seat": 1, "role": "defendant", "displayName": "Beam", "connected": True},
            {"id": "d2", "seat": 2, "role": "defendant", "displayName": "Non", "connected": False},
            {"id": "d3", "seat": 3, "role": "defendant", "displayName": "Fah", "connected": True},
        ],
    )
    result = compute_timeout_transition(show, now)
    assert result is not None
    room, event, _, _ = result
    assert room.activeDefendantSeat == 3
    assert room.recordingWindow is not None and room.recordingWindow.stage == "capturing"
    assert [(s.seat, s.status) for s in room.recordingSeats] == [(3, "recording")]
    assert event.recordingSeats == room.recordingSeats


@pytest.mark.parametrize(
    ("phase", "roles", "expected"),
    [
        ("EYECATCH", ["defendant"], "CHALLENGE"),
        ("EYECATCH", ["defendant", "defendant"], "SABOTAGE"),
        ("EYECATCH", ["defendant", "jury"], "SABOTAGE"),
        ("SHOWTIME", ["defendant", "defendant"], "RESULTS"),
        ("SHOWTIME", ["defendant", "defendant", "jury"], "RUNOFF"),
    ],
)
def test_small_groups_skip_the_steps_nobody_could_take_part_in(phase, roles, expected):
    now = 1_767_580_000_000
    room = _load_room(
        mode="party",
        phase=phase,
        phaseEndsAt=now,
        activeDefendantSeat=2,
        recordingWindow=None,
        players=[
            {
                "id": f"p{seat}",
                "seat": seat,
                "role": role,
                "displayName": f"P{seat}",
                "connected": True,
            }
            for seat, role in enumerate(roles, start=1)
        ],
        scores=[
            {
                "playerId": player_id,
                "aiScore": 600,
                "crowdScore": 0,
                "totalScore": 600,
                "mysteryHidden": False,
                "titles": [],
            }
            for player_id in ("p1", "p2")
        ],
    )
    result = compute_timeout_transition(room, now)
    assert result is not None
    assert result[0].phase == expected
