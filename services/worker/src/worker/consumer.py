"""Redis turn queue consumer with owner-safe Lua lock and room-scoped idempotency."""

import json
import logging
import secrets
import signal
import socket
import threading
import time
import uuid
from typing import Any

import redis
from pydantic import ValidationError

from worker.config import WorkerSettings
from worker.contracts import (
    GameRulesContract,
    ScoreEntryContract,
    TurnRequestContract,
    TurnResponseContract,
    TurnScoredEvent,
)
from worker.created_episode import load_created_stage
from worker.fsm_ticker import LONGEST_SLEEP_S, FsmDeadlineTicker, run_ticker_loop
from worker.llm.adapters import create_llm_client
from worker.pipeline import TurnPipeline
from worker.room_memory import RoomMemory
from worker.spend import BeforeRequest, cap_daily_spend, load_spend_limits, paid_client
from worker.storage import GcsAudioUploader, WorkerHeartbeat
from worker.stt import STT_REQUEST_TIMEOUT_S, SonioxClipTranscriber
from worker.tts import create_tts_client

logger = logging.getLogger("worker.consumer")


class TurnLockContentionError(RuntimeError):
    """Raised in HTTP push mode when another worker currently holds the turn lock."""


class TurnProcessingError(RuntimeError):
    """Raised in HTTP push mode when turn execution fails transiently so Pub/Sub retries/DLQs."""


DEFAULT_QUEUE_KEY = "ep:turns:queue"
DEFAULT_STREAM_KEY = "ep:turns:stream"
DEFAULT_STREAM_GROUP = "ep-workers"
DEFAULT_DLQ_KEY = "ep:turns:dlq"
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

_UPSERT_SCORE_LUA = """
-- Lua writes an empty list as {}, which the contracts reject.
local function encodeScores(value)
  return (string.gsub(cjson.encode(value), '"titles":{}', '"titles":[]'))
end
local stateKey = KEYS[1]
local seatNum = tonumber(ARGV[1])
local aiScore = tonumber(ARGV[2])
local ttlSec = tonumber(ARGV[3])
local raw = redis.call('GET', stateKey)
if not raw then return nil end
local ok, snap = pcall(cjson.decode, raw)
if not ok or type(snap) ~= 'table' or type(snap.players) ~= 'table' then return nil end
local playerId
local hasJury = false
for _, p in ipairs(snap.players) do
  if p.role == 'jury' then hasJury = true end
  if p.seat == seatNum and (p.role == 'defendant' or p.role == 'bot') then playerId = p.id end
end
if not playerId then return nil end
if type(snap.scores) ~= 'table' then return nil end
local score
for _, s in ipairs(snap.scores) do
  if s.playerId == playerId then score = s end
end
if not score then
  score = { playerId = playerId, mysteryHidden = false, titles = {} }
  table.insert(snap.scores, score)
end
score.aiScore = aiScore
score.crowdScore = 0
score.totalScore = aiScore
if hasJury then
  local scoring = snap.rules.scoring
  local prior = scoring.crowdPriorVotes
  local tallyKey = 'ep:room:' .. snap.code .. ':vote:SHOWTIME:' .. snap.sabotageRound
    .. ':' .. seatNum .. ':tally'
  local saved = tonumber(redis.call('HGET', tallyKey, 'saved')) or 0
  local cap = tonumber(redis.call('HGET', tallyKey, 'cap')) or 0
  -- Without a single vote there is no crowd to ask, so the judges' points stand alone.
  if saved + cap > 0 then
    local crowdMax = math.floor(scoring.crowdWeight * 100 + 0.5)
    score.crowdScore = math.floor((saved + prior / 2) / (saved + cap + prior) * crowdMax + 0.5)
    score.totalScore = math.min(100, aiScore + score.crowdScore)
  end
end
-- Hosted Redis turns {} into [] and drops nulls when it re-encodes JSON, so only the scores are
-- rewritten and the rest of the room stays as it was.
local nextJson = string.gsub(raw, '"scores":%s*%b[]', function()
  return '"scores":' .. encodeScores(snap.scores)
end, 1)
redis.call('SET', stateKey, nextJson, 'EX', ttlSec)
return encodeScores(score)
"""

MEDIA_TTL_SECONDS = 3 * 60 * 60
TURNS_AT_ONCE = 4
STOP_NOTE_TTL_S = 60
# Notices within a minute that a silent connection is dead; macOS names these differently.
KEEPALIVE_OPTIONS = {
    getattr(socket, name): value
    for name, value in (("TCP_KEEPIDLE", 30), ("TCP_KEEPINTVL", 10), ("TCP_KEEPCNT", 3))
    if hasattr(socket, name)
}


class RedisAudioUploader:
    """Stores synthesized Lead TTS bytes in Redis for local/Proxmox playback."""

    def __init__(self, redis_binary_client: redis.Redis, *, ttl_s: int = MEDIA_TTL_SECONDS) -> None:
        self._redis = redis_binary_client
        self._ttl_s = ttl_s

    def upload(self, object_key: str, data: bytes, content_type: str) -> bool:
        if not data or not object_key or ".." in object_key:
            return False
        parts = object_key.split("/")
        if len(parts) != 3 or parts[0] != "rooms":
            return False
        room_code, filename = parts[1], parts[2]
        if not room_code or not filename:
            return False
        self._redis.set(f"ep:room:{room_code}:media:tts:{filename}", data, ex=self._ttl_s)
        return True


def _create_transcriber(
    settings: WorkerSettings, redis_binary: redis.Redis, count_cost: BeforeRequest
) -> SonioxClipTranscriber | None:
    if settings.voice_mode == "mock" or settings.soniox_api_key is None:
        return None

    def load_clip(room_code: str, clip_key: str) -> bytes | None:
        clip = redis_binary.get(f"ep:room:{room_code}:recording-upload:object:{clip_key}")
        return clip if isinstance(clip, bytes) else None

    return SonioxClipTranscriber(
        settings.soniox_api_key.get_secret_value(),
        load_clip,
        http_client=paid_client(STT_REQUEST_TIMEOUT_S, count_cost),
    )


class RedisTurnConsumer:
    def __init__(
        self,
        redis_client: redis.Redis,
        pipeline: TurnPipeline,
        *,
        queue_key: str = DEFAULT_QUEUE_KEY,
        dlq_key: str = DEFAULT_DLQ_KEY,
        waiting_client: redis.Redis | None = None,
    ) -> None:
        self._redis = redis_client
        self._waiting = waiting_client or redis_client
        self._pipeline = pipeline
        self._queue_key = queue_key
        self._dlq_key = dlq_key
        self._watch = threading.Lock()
        self.stop_key = f"ep:worker:stop:{uuid.uuid4().hex}"
        self._running = True
        self._memory = RoomMemory(redis_client)
        self._credit_snipes = redis_client.register_script(_CREDIT_SNIPES)

    def stop(self) -> None:
        self._running = False
        # Whoever sleeps would only notice minutes later: one note for the queue, one for the clock.
        self._redis.rpush(self.stop_key, "1", "1")
        self._redis.expire(self.stop_key, STOP_NOTE_TTL_S)

    def _result_key(self, room_code: str, turn_id: str) -> str:
        return f"ep:turn:result:{room_code}:{turn_id}"

    def _room_rules(self, room_code: str) -> GameRulesContract | None:
        """The rules this room was opened with; the standard ones when it is already gone."""
        raw: Any = self._redis.get(f"ep:room:{room_code}:state")
        if not raw:
            return None
        try:
            return GameRulesContract.model_validate(json.loads(raw)["rules"])
        except (ValueError, KeyError, TypeError):
            logger.warning("unreadable room rules", extra={"room_code": room_code})
            return None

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

    def _upsert_room_score(self, result: TurnResponseContract) -> ScoreEntryContract | None:
        try:
            raw: Any = self._redis.eval(
                _UPSERT_SCORE_LUA,
                1,
                f"ep:room:{result.roomCode}:state",
                str(result.seat),
                str(result.aiScore),
                str(MEDIA_TTL_SECONDS),
            )
        except redis.RedisError:
            logger.warning(
                "failed to upsert room score",
                extra={"room_code": result.roomCode, "seat": result.seat},
            )
            return None
        return ScoreEntryContract.model_validate_json(raw) if raw else None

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
            ttl = MEDIA_TTL_SECONDS
            jitter = ttl // 10
            try:
                self._credit_snipes(
                    keys=keys, args=[ttl + secrets.randbelow(2 * jitter + 1) - jitter, *entries]
                )
            except redis.RedisError:
                logger.warning(
                    "failed to credit snipe hits",
                    extra={"room_code": result.roomCode, "turn_id": result.turnId},
                )
        score = self._upsert_room_score(result)
        seq = int(self._redis.incr(f"ep:room:{result.roomCode}:seq"))
        now_ms = int(time.time() * 1000)
        event = TurnScoredEvent(
            type="turn.scored",
            roomCode=result.roomCode,
            seq=seq,
            serverNow=now_ms,
            result=result,
            score=score,
        )
        self._redis.publish(f"ep:room:{result.roomCode}:events", event.model_dump_json())
        return event

    def process_push_payload(self, raw_payload: str | bytes) -> TurnResponseContract | None:
        """Process a Pub/Sub Push turn, raising on retryable failures so Pub/Sub NACKs/DLQs."""
        return self.process_raw_payload(raw_payload, raise_on_failure=True)

    def process_raw_payload(
        self, raw_payload: str | bytes, *, raise_on_failure: bool = False
    ) -> TurnResponseContract | None:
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
            if raise_on_failure:
                raise TurnLockContentionError(f"turn {req.roomCode}:{req.turnId} currently locked")
            return None

        result: TurnResponseContract | None = None
        try:
            result = self._pipeline.process_turn(
                req.model_copy(update={"previousTurnsSummary": self._memory.recall(req)}),
                custom_stage=load_created_stage(self._redis, req.roomCode),
                rules=self._room_rules(req.roomCode),
            )
            self._redis.set(
                self._result_key(req.roomCode, req.turnId),
                result.model_dump_json(),
                ex=RESULT_TTL_SECONDS,
            )
            self._memory.remember(req, result.transcript)
        except Exception as err:
            if raise_on_failure:
                logger.exception(
                    "turn processing failed in push mode; NACKing to Pub/Sub retry/DLQ",
                    extra={"room_code": req.roomCode, "turn_id": req.turnId},
                )
                raise TurnProcessingError(f"turn {req.roomCode}:{req.turnId} failed") from err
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

    def process_next_once(self, block_timeout_s: int = 5) -> TurnResponseContract | None:
        # One thread waits for the next turn; the others take over the watch when it gets one.
        with self._watch:
            if not self._running:
                return None
            popped: Any = self._waiting.blpop(
                [self.stop_key, self._queue_key], timeout=block_timeout_s
            )
        if not popped or popped[0] == self.stop_key:
            return None
        _, raw_payload = popped
        return self.process_raw_payload(raw_payload)

    def run_forever(
        self,
        block_timeout_s: int = 5,
        max_backoff_s: float = 5.0,
        *,
        concurrency: int = TURNS_AT_ONCE,
    ) -> None:
        """Judges several rooms side by side, so one room never waits for another's verdict."""
        workers = max(1, concurrency)
        helpers = [
            threading.Thread(target=self._take_turns, args=(block_timeout_s, max_backoff_s))
            for _ in range(workers - 1)
        ]
        for helper in helpers:
            helper.start()
        try:
            self._take_turns(block_timeout_s, max_backoff_s)
        finally:
            for helper in helpers:
                helper.join()

    def _take_turns(self, block_timeout_s: int, max_backoff_s: float) -> None:
        logger.info("worker consumer started", extra={"queue": self._queue_key})
        backoff = 0.5
        try:
            while self._running:
                try:
                    self.process_next_once(block_timeout_s=block_timeout_s)
                    backoff = 0.5
                except redis.RedisError:
                    if not self._running:
                        break
                    logger.warning(
                        "redis transient error; backing off", extra={"backoff_s": backoff}
                    )
                    deadline = time.monotonic() + backoff
                    while self._running and time.monotonic() < deadline:
                        time.sleep(0.1)
                    backoff = min(max_backoff_s, backoff * 2.0)
        finally:
            # One dead helper would go unnoticed, so all of them stop and the worker is restarted.
            self.stop()
        logger.info("worker consumer stopped cleanly")


def _connect(url: str, *, decode_responses: bool, timeout_s: float = 10) -> redis.Redis:
    return redis.Redis.from_url(
        url,
        decode_responses=decode_responses,
        socket_connect_timeout=5,
        socket_timeout=timeout_s,
        socket_keepalive=True,
        socket_keepalive_options=KEEPALIVE_OPTIONS,
        health_check_interval=60,
        retry_on_timeout=True,
    )


def run_worker() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    settings = WorkerSettings()
    redis_url = settings.redis_url.get_secret_value()
    redis_client = _connect(redis_url, decode_responses=True)
    redis_binary = _connect(redis_url, decode_responses=False)
    # Apart, so that a command in the middle of a game never waits as long as an idle worker does.
    waiting_client = _connect(redis_url, decode_responses=True, timeout_s=LONGEST_SLEEP_S + 5)
    redis_uploader = RedisAudioUploader(redis_binary)
    uploader = (
        GcsAudioUploader(settings.gcs_audio_bucket, fallback=redis_uploader)
        if settings.gcs_audio_bucket
        else redis_uploader
    )
    heartbeat = WorkerHeartbeat(redis_client, worker_id=settings.worker_id)
    count_cost = cap_daily_spend(redis_client, load_spend_limits())
    with TurnPipeline(
        settings=settings,
        llm_client=create_llm_client(settings, count_cost),
        tts_client=create_tts_client(settings, count_cost),
        audio_uploader=uploader,
        transcriber=_create_transcriber(settings, redis_binary, count_cost),
        use_process_pool=True,
    ) as pipeline:
        consumer = RedisTurnConsumer(
            redis_client=redis_client, pipeline=pipeline, waiting_client=waiting_client
        )

        clock_stop = threading.Event()

        def _handle_signal(_signum: int, _frame: Any) -> None:
            clock_stop.set()
            # The main thread may be in the middle of a command on the same client.
            threading.Thread(target=consumer.stop).start()

        signal.signal(signal.SIGTERM, _handle_signal)
        signal.signal(signal.SIGINT, _handle_signal)
        ticker = FsmDeadlineTicker(
            redis_client, waiting_client=waiting_client, stop_key=consumer.stop_key
        )
        clock = threading.Thread(
            target=run_ticker_loop,
            args=(ticker, clock_stop),
            name="game-clock",
        )
        heartbeat.start()
        clock.start()
        try:
            consumer.run_forever(
                block_timeout_s=LONGEST_SLEEP_S,
                concurrency=settings.worker_max_concurrency,
            )
        finally:
            clock_stop.set()
            heartbeat.stop()
            consumer.stop()
            clock.join()
            if isinstance(uploader, GcsAudioUploader):
                uploader.close()
            redis_client.close()
            redis_binary.close()
            waiting_client.close()


def enqueue_turn_request(
    redis_client: redis.Redis,
    req: TurnRequestContract,
    *,
    queue_key: str = DEFAULT_QUEUE_KEY,
) -> int:
    """Helper used by API/tests to push a validated TurnRequest onto the Redis queue."""
    return int(redis_client.rpush(queue_key, json.dumps(req.model_dump(), ensure_ascii=False)))


def enqueue_turn_stream(
    redis_client: redis.Redis,
    req: TurnRequestContract,
    *,
    stream_key: str = DEFAULT_STREAM_KEY,
    maxlen: int = 10_000,
) -> str:
    """Append a validated TurnRequest to a durable Redis Stream for at-least-once consumption."""
    entry_id = redis_client.xadd(
        stream_key,
        {"payload": json.dumps(req.model_dump(), ensure_ascii=False)},
        maxlen=maxlen,
        approximate=True,
    )
    return entry_id.decode("utf-8") if isinstance(entry_id, bytes) else str(entry_id)


def claim_stale_stream_turns(
    redis_client: redis.Redis,
    consumer_name: str,
    *,
    stream_key: str = DEFAULT_STREAM_KEY,
    group_name: str = DEFAULT_STREAM_GROUP,
    min_idle_ms: int = 30_000,
    count: int = 10,
) -> list[tuple[str, str]]:
    """Reclaim unacknowledged turns left behind by a crashed worker via XAUTOCLAIM."""
    result: Any = redis_client.xautoclaim(
        stream_key,
        group_name,
        consumer_name,
        min_idle_time=min_idle_ms,
        start_id="0-0",
        count=count,
    )
    messages = result[1] if isinstance(result, (list, tuple)) and len(result) >= 2 else []
    reclaimed: list[tuple[str, str]] = []
    for entry_id, fields in messages:
        if not isinstance(fields, dict):
            continue
        raw = fields.get("payload") or fields.get(b"payload")
        if raw is None:
            continue
        eid = entry_id.decode("utf-8") if isinstance(entry_id, bytes) else str(entry_id)
        payload = raw.decode("utf-8") if isinstance(raw, bytes) else str(raw)
        reclaimed.append((eid, payload))
    return reclaimed
