from __future__ import annotations

import json
import os
from pathlib import Path

import pytest
import redis

from worker.config import WorkerSettings
from worker.consumer import RedisAudioUploader, RedisTurnConsumer
from worker.contracts import (
    PlayerContract,
    RecordingSeatContract,
    RecordingWindowContract,
    RoomSnapshotContract,
    TurnRequestContract,
)
from worker.fsm_ticker import FsmDeadlineTicker
from worker.pipeline import TurnPipeline
from worker.scenarios import ScenarioLoader

RULES_PATH = Path(__file__).resolve().parents[3] / "packages" / "scenarios" / "rules.json"


class _FakeBinaryRedis:
    def __init__(self) -> None:
        self.store: dict[str, tuple[bytes, int | None]] = {}

    def set(self, key: str, value: bytes, *, ex: int | None = None) -> bool:
        self.store[key] = (value, ex)
        return True


def test_redis_audio_uploader_stores_tts_bytes_and_rejects_traversal() -> None:
    fake = _FakeBinaryRedis()
    uploader = RedisAudioUploader(fake)  # type: ignore[arg-type]
    assert uploader.upload("rooms/R327/s1-rec-5-s1-tts.mp3", b"ID3audio", "audio/mpeg") is True
    assert fake.store["ep:room:R327:media:tts:s1-rec-5-s1-tts.mp3"][0] == b"ID3audio"
    assert uploader.upload("rooms/R327/../../etc/passwd", b"bad", "audio/mpeg") is False
    assert uploader.upload("invalid/key.mp3", b"bad", "audio/mpeg") is False


def test_fsm_ticker_enqueues_silent_fallback_turn_when_finalizing_fails() -> None:
    pushed: list[tuple[str, str]] = []
    now_ms = 1_800_000_000_000
    snap = RoomSnapshotContract(
        code="R327",
        mode="party",
        locale="th",
        stageId="classroom-r301",
        phase="SHOWTIME",
        seq=10,
        serverNow=now_ms - 5_000,
        phaseEndsAt=now_ms - 1_000,
        players=[
            PlayerContract(id="h1", seat=0, role="host", displayName="โฮสต์", connected=True),
            PlayerContract(id="p1", seat=1, role="defendant", displayName="บอส", connected=True),
        ],
        activeDefendantSeat=1,
        readyPlayerIds=[],
        sabotageRound=1,
        challengeRound=1,
        challengeSelections=[],
        situationId="s4",
        recordingSeats=[RecordingSeatContract(seat=1, status="recording")],
        recordingWindow=RecordingWindowContract(
            id=10, stage="finalizing", captureEndsAt=now_ms - 6_000
        ),
        believabilityPole=0,
        sabotageCards=[],
        scores=[],
        episodeRun=None,
        rules=ScenarioLoader().load_rules(),
    )

    class _FakeTickerRedis:
        def zrangebyscore(self, name: str, min: float | str, max: float | str) -> list[str]:
            return ["R327"]

        def zrem(self, name: str, *values: str) -> int:
            return 1

        def get(self, name: str) -> str | None:
            return (
                snap.model_dump_json(exclude_unset=True) if name == "ep:room:R327:state" else None
            )

        def set(self, name: str, value: str, *, nx: bool = False, px: int | None = None) -> bool:
            return True

        def eval(self, script: str, numkeys: int, *keys_and_args: str | int) -> int:
            return 11

        def rpush(self, key: str, value: str) -> int:
            pushed.append((key, value))
            return len(pushed)

    ticker = FsmDeadlineTicker(_FakeTickerRedis(), clock_ms=lambda: now_ms)  # type: ignore[arg-type]
    emitted = ticker.tick_once()
    assert len(emitted) == 1
    assert len(pushed) == 1
    queue_key, raw = pushed[0]
    assert queue_key == "ep:turns:queue"
    req = TurnRequestContract.model_validate_json(raw)
    assert req.turnId == "rec-10-s1"
    assert req.situationId == "s4"
    assert req.transcript == ""
    assert req.durationSeconds == 0.0


@pytest.mark.skipif(os.environ.get("REQUIRE_REDIS") != "1", reason="requires local Redis")
@pytest.mark.parametrize(("has_jury", "votes"), [(False, 0), (True, 0), (True, 1)])
def test_consumer_upserts_room_score_in_real_redis(has_jury: bool, votes: int) -> None:
    client = redis.Redis.from_url(
        os.environ.get("REDIS_URL", "redis://127.0.0.1:6379"), decode_responses=True
    )
    code = "X779"
    state_key = f"ep:room:{code}:state"
    seq_key = f"ep:room:{code}:seq"
    result_key = f"ep:turn:result:{code}:rec-1-s1"
    tally_key = f"ep:room:{code}:vote:SHOWTIME:0:1:tally"
    jury = {"id": "j1", "seat": 2, "role": "jury", "displayName": "นัท", "connected": True}
    try:
        if votes:
            client.hset(tally_key, "saved", str(votes))
        rules = json.loads(RULES_PATH.read_text(encoding="utf-8"))
        rules["scoring"]["inputMultipliers"]["text"] = 0.8
        room = {
            "code": code,
            "twistId": None,
            "emptyRecord": {},
            "players": [
                {
                    "id": "p1",
                    "seat": 1,
                    "role": "defendant",
                    "displayName": "บอส",
                    "connected": True,
                },
                *([jury] if has_jury else []),
            ],
            "sabotageRound": 0,
            "rules": rules,
            "scores": [],
        }
        client.set(state_key, json.dumps(room), ex=60)
        settings = WorkerSettings(LLM_MODE="mock", VOICE_MODE="mock")
        with TurnPipeline(settings=settings, use_process_pool=False) as pipeline:
            consumer = RedisTurnConsumer(client, pipeline)
            req = TurnRequestContract(
                turnId="rec-1-s1",
                roomCode=code,
                stageId="classroom-r301",
                situationId="s1",
                locale="th",
                seat=1,
                playerId="p1",
                displayName="บอส",
                inputMethod="text",
                transcript="แฟลชไดรฟ์ผมโดนไวรัสครับอาจารย์",
                audioClipKey=None,
                durationSeconds=8.0,
                mustWords=["แฟลชไดรฟ์"],
                bannedWords=[],
                bannedCards=[],
                previousTurnsSummary=[],
                challengeId=None,
            )
            res = consumer.process_raw_payload(req.model_dump_json())
            assert res is not None
            assert res.inputMultiplier == 0.8, "the room's own rules decide"
            updated = json.loads(str(client.get(state_key)))
            assert {**updated, "scores": []} == room
            assert list(updated) == list(room)
            assert len(updated["scores"]) == 1
            assert updated["scores"][0]["playerId"] == "p1"
            assert updated["scores"][0]["aiScore"] == res.aiScore
            crowd, total = (600, round(res.aiScore * 0.85 + 90)) if votes else (0, res.aiScore)
            assert updated["scores"][0]["crowdScore"] == crowd
            assert updated["scores"][0]["totalScore"] == total
    finally:
        client.delete(state_key, seq_key, result_key, tally_key)
        client.close()
