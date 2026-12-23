"""Runs the real worker command: a deployed worker is the only process that can move a room on."""

import os
import signal
import subprocess
import sys
import time

import pytest
import redis as redis_lib
from test_fsm_ticker import _load_room

from worker.contracts import RoomSnapshotContract
from worker.fsm_ticker import DEADLINES_ZSET_KEY, room_seq_key, room_state_key

ISOLATED_DB = 15
CODE = "CLCK"


def test_worker_command_moves_a_room_on_when_its_time_is_up():
    base_url = os.environ.get("REDIS_URL", "redis://127.0.0.1:6379").rstrip("/")
    client = redis_lib.Redis.from_url(base_url, db=ISOLATED_DB, decode_responses=True)
    try:
        client.ping()
    except redis_lib.RedisError as exc:
        if os.environ.get("REQUIRE_REDIS") == "1":
            pytest.fail(f"REQUIRE_REDIS=1 but Redis at {base_url} is unreachable: {exc}")
        pytest.skip("local Redis not running")

    due = int(time.time() * 1000)
    room = _load_room(code=CODE, phase="SABOTAGE", seq=3, phaseEndsAt=due, scores=[])
    client.set(room_state_key(CODE), room.model_dump_json(exclude_unset=True), ex=60)
    client.set(room_seq_key(CODE), "3", ex=60)
    client.zadd(DEADLINES_ZSET_KEY, {CODE: due})
    worker = subprocess.Popen(
        [sys.executable, "-c", "from worker.consumer import run_worker; run_worker()"],
        env={
            **os.environ,
            "REDIS_URL": f"{base_url}/{ISOLATED_DB}",
            "LLM_MODE": "mock",
            "VOICE_MODE": "mock",
        },
    )
    try:
        phase = "SABOTAGE"
        give_up_at = time.monotonic() + 20
        while phase == "SABOTAGE" and time.monotonic() < give_up_at:
            time.sleep(0.1)
            phase = RoomSnapshotContract.model_validate_json(client.get(room_state_key(CODE))).phase
        assert phase == "CHALLENGE"
        worker.send_signal(signal.SIGTERM)
        assert worker.wait(timeout=15) == 0
    finally:
        worker.kill()
        worker.wait()
        client.delete(room_state_key(CODE), room_seq_key(CODE))
        client.zrem(DEADLINES_ZSET_KEY, CODE)
        client.close()
