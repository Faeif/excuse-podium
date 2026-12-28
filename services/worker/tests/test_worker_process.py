"""Runs the real worker command: a deployed worker is the only process that can move a room on."""

import os
import signal
import subprocess
import sys
import threading
import time

import pytest
import redis as redis_lib
from test_ai01_pipeline import _sample_turn
from test_fsm_ticker import _load_room

from worker.config import WorkerSettings
from worker.consumer import RedisTurnConsumer, enqueue_turn_request
from worker.contracts import RoomSnapshotContract
from worker.fsm_ticker import DEADLINES_WAKE_KEY, DEADLINES_ZSET_KEY, room_seq_key, room_state_key
from worker.pipeline import TurnPipeline

ISOLATED_DB = 15
CODE = "CLCK"


def test_a_sleeping_worker_wakes_up_for_a_room_and_stops_when_told():
    base_url = os.environ.get("REDIS_URL", "redis://127.0.0.1:6379").rstrip("/")
    client = redis_lib.Redis.from_url(base_url, db=ISOLATED_DB, decode_responses=True)
    try:
        client.ping()
    except redis_lib.RedisError as exc:
        if os.environ.get("REQUIRE_REDIS") == "1":
            pytest.fail(f"REQUIRE_REDIS=1 but Redis at {base_url} is unreachable: {exc}")
        pytest.skip("local Redis not running")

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
        give_up_at = time.monotonic() + 15
        while time.monotonic() < give_up_at:
            if sum(c["cmd"] == "blpop" for c in client.client_list()) >= 2:
                break
            time.sleep(0.1)
        due = int(time.time() * 1000)
        room = _load_room(code=CODE, phase="SABOTAGE", seq=3, phaseEndsAt=due, scores=[])
        client.set(room_state_key(CODE), room.model_dump_json(exclude_unset=True), ex=60)
        client.set(room_seq_key(CODE), "3", ex=60)
        client.zadd(DEADLINES_ZSET_KEY, {CODE: due})
        client.rpush(DEADLINES_WAKE_KEY, "1")
        phase = "SABOTAGE"
        give_up_at = time.monotonic() + 5
        while phase == "SABOTAGE" and time.monotonic() < give_up_at:
            time.sleep(0.1)
            phase = RoomSnapshotContract.model_validate_json(client.get(room_state_key(CODE))).phase
        assert phase == "CHALLENGE"
        worker.send_signal(signal.SIGTERM)
        assert worker.wait(timeout=8) == 0
    finally:
        worker.kill()
        worker.wait()
        client.delete(room_state_key(CODE), room_seq_key(CODE))
        client.zrem(DEADLINES_ZSET_KEY, CODE)
        client.delete(DEADLINES_WAKE_KEY)
        client.close()


def test_two_rooms_that_finish_speaking_together_are_judged_side_by_side():
    client = redis_lib.Redis.from_url(
        os.environ.get("REDIS_URL", "redis://127.0.0.1:6379"), decode_responses=True
    )
    try:
        client.ping()
    except redis_lib.RedisError:
        if os.environ.get("REQUIRE_REDIS") == "1":
            raise
        pytest.skip("local Redis not running")

    both_rooms_in_progress = threading.Barrier(2)

    class MeetingPipeline(TurnPipeline):
        def process_turn(self, req, **kwargs):
            both_rooms_in_progress.wait(timeout=3)
            return super().process_turn(req, **kwargs)

    queue, dead = (f"ep:test:side-by-side:{name}" for name in ("queue", "dead"))
    rooms = ("SBSA", "SBSB")
    results = [f"ep:turn:result:{room}:turn_side" for room in rooms]
    client.delete(queue, dead, *results)
    settings = WorkerSettings(_env_file=None, llm_mode="mock")
    with MeetingPipeline(settings=settings, use_process_pool=False) as pipeline:
        consumer = RedisTurnConsumer(client, pipeline, queue_key=queue, dlq_key=dead)
        for room in rooms:
            turn = _sample_turn(turn_id="turn_side", room_code=room)
            enqueue_turn_request(client, turn, queue_key=queue)
        running = threading.Thread(target=consumer.run_forever, kwargs={"block_timeout_s": 1})
        running.start()
        try:
            give_up_at = time.monotonic() + 8
            while client.exists(*results) < 2 and time.monotonic() < give_up_at:
                time.sleep(0.05)
            judged = client.exists(*results)
        finally:
            consumer.stop()
            running.join(timeout=10)
            leftovers = [key for room in rooms for key in client.scan_iter(f"ep:room:{room}:*")]
            client.delete(queue, dead, *results, *leftovers)
            client.close()
    assert judged == 2
    assert not running.is_alive()


def test_a_worker_with_nothing_to_do_hardly_asks_redis_anything():
    url = os.environ.get("REDIS_URL", "redis://127.0.0.1:6379")
    watcher = redis_lib.Redis.from_url(url, decode_responses=True)
    try:
        watcher.ping()
    except redis_lib.RedisError:
        if os.environ.get("REQUIRE_REDIS") == "1":
            raise
        pytest.skip("local Redis not running")
    client = redis_lib.Redis.from_url(url, decode_responses=True, client_name="idle-worker")
    settings = WorkerSettings(_env_file=None, llm_mode="mock")
    with TurnPipeline(settings=settings, use_process_pool=False) as pipeline:
        consumer = RedisTurnConsumer(client, pipeline, queue_key="ep:test:idle:queue")
        running = threading.Thread(target=consumer.run_forever, kwargs={"block_timeout_s": 60})
        running.start()
        time.sleep(1)
        names = [c["cmd"] for c in watcher.client_list() if c["name"] == "idle-worker"]
        stopped_at = time.monotonic()
        consumer.stop()
        running.join(timeout=5)
    assert names.count("blpop") == 1
    assert not running.is_alive()
    assert time.monotonic() - stopped_at < 3
    watcher.close()
