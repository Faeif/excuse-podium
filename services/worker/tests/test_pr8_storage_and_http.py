"""Unit tests for PR 8: GCS uploader, heartbeat, Redis Streams reclaim, and HTTP worker."""

from __future__ import annotations

import base64
import json
import threading
from http.server import ThreadingHTTPServer

import httpx

from worker.consumer import claim_stale_stream_turns, enqueue_turn_stream
from worker.contracts import TurnRequestContract
from worker.http_server import decode_pubsub_push_body, make_worker_http_handler
from worker.storage import (
    WORKER_HEARTBEAT_LATEST_KEY,
    GcsAudioUploader,
    WorkerHeartbeat,
    normalize_tts_gcs_key,
)


def _sample_turn() -> TurnRequestContract:
    return TurnRequestContract(
        turnId="turn-pr8-1",
        roomCode="R327",
        stageId="classroom-r301",
        situationId="s1",
        locale="th",
        seat=1,
        playerId="p1",
        displayName="บีม",
        inputMethod="voice",
        transcript="รถติดมากครับอาจารย์",
        audioClipKey=None,
        durationSeconds=8.5,
        mustWords=[],
        bannedWords=[],
        bannedCards=[],
        previousTurnsSummary=[],
        challengeId=None,
    )


def test_normalize_tts_gcs_key():
    assert normalize_tts_gcs_key("rooms/R327/s1-t1-tts.mp3") == "rooms/R327/tts/s1-t1-tts.mp3"
    assert normalize_tts_gcs_key("rooms/R327/tts/s1-t1-tts.mp3") == "rooms/R327/tts/s1-t1-tts.mp3"
    assert normalize_tts_gcs_key("rooms/../secret") is None
    assert normalize_tts_gcs_key("/etc/passwd") is None
    assert normalize_tts_gcs_key("bad") is None


def test_gcs_audio_uploader_caches_token_and_uploads_to_tts_prefix():
    calls: list[tuple[str, str]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((request.method, str(request.url)))
        if "metadata.google.internal" in str(request.url):
            assert request.headers.get("Metadata-Flavor") == "Google"
            return httpx.Response(200, json={"access_token": "tok-123", "expires_in": 300})
        assert request.headers.get("Authorization") == "Bearer tok-123"
        assert request.headers.get("Content-Type") == "audio/mpeg"
        assert "rooms%2FR327%2Ftts%2Fs1-t1-tts.mp3" in str(request.url)
        assert request.content == b"MP3DATA"
        return httpx.Response(200, json={"name": "rooms/R327/tts/s1-t1-tts.mp3"})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    uploader = GcsAudioUploader("test-bucket", http_client=client)
    assert uploader.upload("rooms/R327/s1-t1-tts.mp3", b"MP3DATA", "audio/mpeg") is True
    assert uploader.upload("rooms/R327/s1-t1-tts.mp3", b"MP3DATA", "audio/mpeg") is True
    # Metadata token fetched once and reused on second upload
    metadata_calls = [c for c in calls if "metadata.google.internal" in c[1]]
    assert len(metadata_calls) == 1
    assert len(calls) == 3


def test_gcs_audio_uploader_falls_back_when_gcs_fails():
    fallback_calls: list[tuple[str, bytes]] = []

    class FakeFallback:
        def upload(self, object_key: str, data: bytes, content_type: str) -> bool:
            fallback_calls.append((object_key, data))
            return True

    def failing_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503)

    client = httpx.Client(transport=httpx.MockTransport(failing_handler))
    uploader = GcsAudioUploader("test-bucket", fallback=FakeFallback(), http_client=client)
    assert uploader.upload("rooms/R327/s1-t1-tts.mp3", b"BYTES", "audio/mpeg") is True
    assert fallback_calls == [("rooms/R327/s1-t1-tts.mp3", b"BYTES")]


def test_worker_heartbeat_sets_latest_and_deletes_per_worker_on_stop():
    store: dict[str, str] = {}

    class FakeRedis:
        def set(self, name: str, value: str, *, ex: int | None = None) -> bool:
            store[name] = value
            return True

        def delete(self, *names: str) -> int:
            for n in names:
                store.pop(n, None)
            return len(names)

    hb = WorkerHeartbeat(FakeRedis(), worker_id="pod-1")
    hb.beat_once(now_ms=1_700_000_000_000)
    assert WORKER_HEARTBEAT_LATEST_KEY in store
    parsed = json.loads(store[WORKER_HEARTBEAT_LATEST_KEY])
    assert parsed == {"workerId": "pod-1", "tsMs": 1_700_000_000_000}
    assert store["ep:worker:hb:pod-1"] == "1700000000000"
    hb.stop()
    assert "ep:worker:hb:pod-1" not in store


def test_redis_stream_enqueue_and_claim_helpers():
    added: list[tuple[str, dict[str, str]]] = []

    class FakeStreamRedis:
        def xadd(
            self,
            name: str,
            fields: dict[str, str],
            *,
            maxlen: int | None = None,
            approximate: bool = True,
        ) -> str:
            added.append((name, fields))
            return "1700000-0"

        def xautoclaim(
            self,
            name: str,
            groupname: str,
            consumername: str,
            *,
            min_idle_time: int,
            start_id: str,
            count: int,
        ) -> tuple[str, list[tuple[str, dict[str, str]]], list[str]]:
            return ("0-0", [("1700000-0", {"payload": added[0][1]["payload"]})], [])

    fake = FakeStreamRedis()
    eid = enqueue_turn_stream(fake, _sample_turn())  # type: ignore[arg-type]
    assert eid == "1700000-0"
    claimed = claim_stale_stream_turns(fake, "worker-2")  # type: ignore[arg-type]
    assert len(claimed) == 1
    assert claimed[0][0] == "1700000-0"
    assert "turn-pr8-1" in claimed[0][1]


def test_http_worker_pubsub_push_and_tasks_tick():
    received: list[str] = []
    ticks: list[int] = []

    class FakeConsumer:
        def process_raw_payload(self, raw_payload: str | bytes) -> object:
            received.append(raw_payload.decode() if isinstance(raw_payload, bytes) else raw_payload)
            return None

    class FakeTicker:
        def tick_once(self) -> list[object]:
            ticks.append(1)
            return ["ev1"]

    handler_cls = make_worker_http_handler(
        consumer=FakeConsumer(),
        ticker=FakeTicker(),
        push_secret="super-secret-token",  # noqa: S106
    )
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{port}"
        res_health = httpx.get(f"{base}/healthz")
        assert res_health.status_code == 200
        assert res_health.json() == {"ok": True}

        res_ready = httpx.get(f"{base}/readyz")
        assert res_ready.status_code == 200
        assert res_ready.json() == {"ok": True}

        # Unauthorized without secret
        assert httpx.post(f"{base}/tasks/tick").status_code == 401

        # Authorized tick
        res_tick = httpx.post(
            f"{base}/tasks/tick", headers={"X-Worker-Push-Secret": "super-secret-token"}
        )
        assert res_tick.status_code == 200
        assert res_tick.json() == {"ok": True, "emitted": 1}
        assert len(ticks) == 1

        # Authorized Pub/Sub push envelope
        raw_turn = _sample_turn().model_dump_json()
        encoded = base64.b64encode(raw_turn.encode("utf-8")).decode("ascii")
        decoded = decode_pubsub_push_body(json.dumps({"message": {"data": encoded}}).encode())
        assert decoded == raw_turn
        res_push = httpx.post(
            f"{base}/pubsub/turn",
            headers={"X-Worker-Push-Secret": "super-secret-token"},
            json={"message": {"data": encoded}},
        )
        assert res_push.status_code == 204
        assert received == [raw_turn]
    finally:
        server.shutdown()
        server.server_close()


def test_http_worker_nacks_on_retryable_failure_and_lock_contention():
    from worker.consumer import TurnLockContentionError, TurnProcessingError

    mode = {"error": "processing"}

    class FailingConsumer:
        def process_raw_payload(self, raw_payload: str | bytes) -> object:
            return self.process_push_payload(raw_payload)

        def process_push_payload(self, raw_payload: str | bytes) -> object:
            if mode["error"] == "lock":
                raise TurnLockContentionError("locked")
            raise TurnProcessingError("transient llm outage")

    class DummyTicker:
        def tick_once(self) -> list[object]:
            return []

    handler_cls = make_worker_http_handler(consumer=FailingConsumer(), ticker=DummyTicker())
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{port}"
        encoded = base64.b64encode(_sample_turn().model_dump_json().encode("utf-8")).decode("ascii")

        res_err = httpx.post(f"{base}/pubsub/turn", json={"message": {"data": encoded}})
        assert res_err.status_code == 500

        mode["error"] = "lock"
        res_lock = httpx.post(f"{base}/pubsub/turn", json={"message": {"data": encoded}})
        assert res_lock.status_code == 409

        # Permanently malformed envelope still returns 204 to prevent infinite poison-envelope loop
        res_bad = httpx.post(f"{base}/pubsub/turn", json={"bad": True})
        assert res_bad.status_code == 204
    finally:
        server.shutdown()
        server.server_close()
