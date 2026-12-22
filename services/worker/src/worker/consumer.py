"""Redis turn queue consumer with owner-safe Lua lock, room-scoped idempotency, and heartbeat."""

import json
import logging
import secrets
import signal
import time
import uuid
from typing import Any

import redis
from pydantic import ValidationError

from worker.config import WorkerSettings
from worker.contracts import TurnRequestContract, TurnResponseContract, TurnScoredEvent
from worker.pipeline import TurnPipeline

logger = logging.getLogger("worker.consumer")

DEFAULT_QUEUE_KEY = "ep:turns:queue"
DEFAULT_DLQ_KEY = "ep:turns:dlq"
DEFAULT_HEARTBEAT_KEY = "ep:worker:heartbeat"
RESULT_TTL_SECONDS = 3600
LOCK_TTL_SECONDS = 30

_CREDIT_SNIPES = """
if not redis.call('SET', KEYS[1], '1', 'NX', 'EX', ARGV[1]) then return 0 end
for i = 2, #KEYS do
  redis.call('RPUSH', KEYS[i], ARGV[i])
  redis.call('EXPIRE', KEYS[i], ARGV[1])
end
return #KEYS - 1
"""

_RELEASE_LOCK_LUA = """
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
else
  return 0
end
"""


class RedisTurnConsumer:
    def __init__(
        self,
        redis_client: redis.Redis,
        pipeline: TurnPipeline,
        *,
        queue_key: str = DEFAULT_QUEUE_KEY,
        dlq_key: str = DEFAULT_DLQ_KEY,
        heartbeat_key: str = DEFAULT_HEARTBEAT_KEY,
    ) -> None:
        self._redis = redis_client
        self._pipeline = pipeline
        self._queue_key = queue_key
        self._dlq_key = dlq_key
        self._heartbeat_key = heartbeat_key
        self._running = True
        self._credit_snipes = redis_client.register_script(_CREDIT_SNIPES)

    def stop(self) -> None:
        self._running = False

    def write_heartbeat(self) -> int:
        now_ms = int(time.time() * 1000)
        self._redis.set(self._heartbeat_key, str(now_ms), ex=15)
        return now_ms

    def _result_key(self, room_code: str, turn_id: str) -> str:
        return f"ep:turn:result:{room_code}:{turn_id}"

    def _lock_key(self, room_code: str, turn_id: str) -> str:
        return f"ep:turn:lock:{room_code}:{turn_id}"

    def _read_cached_result(self, room_code: str, turn_id: str) -> TurnResponseContract | None:
        cached = self._redis.get(self._result_key(room_code, turn_id))
        if not cached:
            return None
        cached_text = cached.decode("utf-8") if isinstance(cached, bytes) else str(cached)
        result = TurnResponseContract.model_validate_json(cached_text)
        if result.roomCode != room_code:
            return None
        return result

    def _release_lock(self, lock_key: str, owner_token: str) -> None:
        try:
            self._redis.eval(_RELEASE_LOCK_LUA, 1, lock_key, owner_token)
        except redis.RedisError:
            logger.warning("failed to release turn lock", extra={"lock_key": lock_key})

    def _publish_scored_event(self, result: TurnResponseContract) -> TurnScoredEvent:
        if result.snipedHits:
            prefix = f"ep:room:{result.roomCode}"
            keys = [f"{prefix}:credited:{result.turnId}"]
            entries = []
            for hit in result.snipedHits:
                keys.append(f"{prefix}:snipes:{hit.thrownByPlayerId}")
                entries.append(
                    json.dumps(
                        {
                            "word": hit.word,
                            "targetSeat": result.seat,
                            "bonusPoints": hit.bonusPoints,
                        }
                    )
                )
            ttl = RESULT_TTL_SECONDS * 2
            jitter = ttl // 10
            self._credit_snipes(
                keys=keys, args=[ttl + secrets.randbelow(2 * jitter + 1) - jitter, *entries]
            )
        seq = int(self._redis.incr(f"ep:room:{result.roomCode}:seq"))
        now_ms = int(time.time() * 1000)
        event = TurnScoredEvent(
            type="turn.scored",
            roomCode=result.roomCode,
            seq=seq,
            serverNow=now_ms,
            result=result,
        )
        self._redis.publish(f"ep:room:{result.roomCode}:events", event.model_dump_json())
        return event

    def process_raw_payload(self, raw_payload: str | bytes) -> TurnResponseContract | None:
        try:
            text = raw_payload.decode("utf-8") if isinstance(raw_payload, bytes) else raw_payload
        except UnicodeDecodeError:
            logger.warning("malformed UTF-8 payload routed to DLQ")
            self._redis.rpush(self._dlq_key, repr(raw_payload))
            return None

        try:
            req = TurnRequestContract.model_validate_json(text)
        except ValidationError as err:
            logger.warning("invalid turn payload sent to DLQ", extra={"errors": len(err.errors())})
            self._redis.rpush(self._dlq_key, text)
            return None

        cached = self._read_cached_result(req.roomCode, req.turnId)
        if cached is not None:
            self._publish_scored_event(cached)
            return cached

        lock_key = self._lock_key(req.roomCode, req.turnId)
        owner_token = uuid.uuid4().hex
        acquired = self._redis.set(lock_key, owner_token, nx=True, ex=LOCK_TTL_SECONDS)
        if not acquired:
            rechecked = self._read_cached_result(req.roomCode, req.turnId)
            if rechecked is not None:
                self._publish_scored_event(rechecked)
                return rechecked
            logger.info(
                "turn already locked by another worker",
                extra={"room_code": req.roomCode, "turn_id": req.turnId},
            )
            return None

        result: TurnResponseContract | None = None
        try:
            result = self._pipeline.process_turn(req)
            self._redis.set(
                self._result_key(req.roomCode, req.turnId),
                result.model_dump_json(),
                ex=RESULT_TTL_SECONDS,
            )
        except Exception:
            self._redis.rpush(self._dlq_key, text)
            logger.exception(
                "turn processing failed; routed to DLQ",
                extra={"room_code": req.roomCode, "turn_id": req.turnId},
            )
            return None
        finally:
            self._release_lock(lock_key, owner_token)

        try:
            self._publish_scored_event(result)
        except redis.RedisError:
            logger.exception(
                "turn persisted but SSE publish failed",
                extra={"room_code": req.roomCode, "turn_id": req.turnId},
            )
        return result

    def process_next_once(self, block_timeout_s: int = 2) -> TurnResponseContract | None:
        self.write_heartbeat()
        popped: Any = self._redis.blpop([self._queue_key], timeout=block_timeout_s)
        if not popped:
            return None
        _, raw_payload = popped
        return self.process_raw_payload(raw_payload)

    def run_forever(self, block_timeout_s: int = 2, max_backoff_s: float = 5.0) -> None:
        logger.info("worker consumer started", extra={"queue": self._queue_key})
        backoff = 0.5
        while self._running:
            try:
                self.process_next_once(block_timeout_s=block_timeout_s)
                backoff = 0.5
            except redis.RedisError:
                logger.warning("redis transient error; backing off", extra={"backoff_s": backoff})
                deadline = time.monotonic() + backoff
                while self._running and time.monotonic() < deadline:
                    time.sleep(0.1)
                backoff = min(max_backoff_s, backoff * 2.0)
        logger.info("worker consumer stopped cleanly")


def run_worker() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    settings = WorkerSettings()
    block_timeout_s = 2
    redis_client = redis.Redis.from_url(
        settings.redis_url.get_secret_value(),
        decode_responses=True,
        socket_connect_timeout=5,
        socket_timeout=block_timeout_s + 5,
        health_check_interval=15,
        retry_on_timeout=True,
    )
    with TurnPipeline(settings=settings, use_process_pool=True) as pipeline:
        consumer = RedisTurnConsumer(redis_client=redis_client, pipeline=pipeline)

        def _handle_signal(_signum: int, _frame: Any) -> None:
            consumer.stop()

        signal.signal(signal.SIGTERM, _handle_signal)
        signal.signal(signal.SIGINT, _handle_signal)
        try:
            consumer.run_forever(block_timeout_s=block_timeout_s)
        finally:
            redis_client.close()


def enqueue_turn_request(
    redis_client: redis.Redis,
    req: TurnRequestContract,
    *,
    queue_key: str = DEFAULT_QUEUE_KEY,
) -> int:
    """Helper used by API/tests to push a validated TurnRequest onto the Redis queue."""
    return int(redis_client.rpush(queue_key, json.dumps(req.model_dump(), ensure_ascii=False)))
