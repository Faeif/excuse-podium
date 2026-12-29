"""Scale-to-Zero HTTP entrypoint for Cloud Run Push Worker (Pub/Sub Push + Cloud Tasks).

Enables true 24/7 availability at $0 idle cost (min-instances=0) without an always-on VM:
- GET  /healthz      -> 200 {"ok": true}
- POST /pubsub/turn  -> decodes Cloud Pub/Sub Push envelope and runs TurnPipeline
- POST /tasks/tick   -> runs one FsmDeadlineTicker cycle (triggered by Cloud Tasks at phaseEndsAt)
"""

from __future__ import annotations

import base64
import binascii
import hmac
import json
import logging
import os
import signal
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Protocol

from worker.config import WorkerSettings
from worker.consumer import (
    RedisAudioUploader,
    RedisTurnConsumer,
    TurnLockContentionError,
    TurnProcessingError,
    _connect,
    _create_transcriber,
)
from worker.fsm_ticker import FsmDeadlineTicker
from worker.llm.adapters import create_llm_client
from worker.pipeline import TurnPipeline
from worker.spend import cap_daily_spend, load_spend_limits
from worker.storage import GcsAudioUploader, WorkerHeartbeat
from worker.tts import create_tts_client

logger = logging.getLogger("worker.http_server")
MAX_BODY_BYTES = 2 * 1024 * 1024
REQUEST_SOCKET_TIMEOUT_S = 50.0


class HardenedWorkerHttpServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 64


class TurnProcessor(Protocol):
    def process_raw_payload(self, raw_payload: str | bytes) -> object: ...


class DeadlineTicker(Protocol):
    def tick_once(self) -> list[Any]: ...


def decode_pubsub_push_body(raw_body: bytes) -> str:
    parsed = json.loads(raw_body.decode("utf-8"))
    if not isinstance(parsed, dict):
        raise ValueError("Pub/Sub push body must be a JSON object")
    message = parsed.get("message")
    if not isinstance(message, dict) or not isinstance(message.get("data"), str):
        raise ValueError("Pub/Sub push body missing message.data")
    try:
        return base64.b64decode(message["data"], validate=True).decode("utf-8")
    except (binascii.Error, UnicodeDecodeError) as err:
        raise ValueError(f"invalid base64 message.data: {err}") from err


def make_worker_http_handler(
    *,
    consumer: TurnProcessor,
    ticker: DeadlineTicker,
    push_secret: str | None = None,
    heartbeat: WorkerHeartbeat | None = None,
) -> type[BaseHTTPRequestHandler]:
    expected_secret = push_secret.strip() if push_secret else None

    class WorkerHttpHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def setup(self) -> None:
            super().setup()
            self.request.settimeout(REQUEST_SOCKET_TIMEOUT_S)

        def log_message(self, format: str, *args: object) -> None:  # noqa: A002
            logger.info(format, *args)

        def _send_no_content(self) -> None:
            self.send_response(204)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def _send_json(self, status: int, body: dict[str, object]) -> None:
            encoded = json.dumps(body, separators=(",", ":")).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)

        def _check_secret(self) -> bool:
            if not expected_secret:
                return True
            provided = (self.headers.get("X-Worker-Push-Secret") or "").strip()
            return bool(provided) and hmac.compare_digest(expected_secret, provided)

        def _read_body(self) -> bytes | None:
            raw_len = self.headers.get("Content-Length") or "0"
            try:
                length = int(raw_len)
            except ValueError:
                self._send_json(400, {"error": "invalid_content_length"})
                return None
            if length < 0 or length > MAX_BODY_BYTES:
                self._send_json(413, {"error": "payload_too_large"})
                return None
            return self.rfile.read(length) if length > 0 else b""

        def do_GET(self) -> None:  # noqa: N802
            if self.path in ("/healthz", "/readyz"):
                self._send_json(200, {"ok": True})
                return
            self._send_json(404, {"error": "not_found"})

        def do_POST(self) -> None:  # noqa: N802
            if self.path not in ("/pubsub/turn", "/tasks/tick"):
                self._send_json(404, {"error": "not_found"})
                return
            if not self._check_secret():
                self._send_json(401, {"error": "unauthorized"})
                return

            if self.path == "/tasks/tick":
                emitted = ticker.tick_once()
                self._send_json(200, {"ok": True, "emitted": len(emitted)})
                return

            body = self._read_body()
            if body is None:
                return
            try:
                turn_json = decode_pubsub_push_body(body)
            except (UnicodeDecodeError, ValueError) as err:
                logger.warning("rejected malformed pubsub push", extra={"err": str(err)})
                # Return 204 so permanently malformed envelopes do not infinite-retry in Pub/Sub.
                self._send_no_content()
                return

            try:
                push_fn = getattr(consumer, "process_push_payload", None)
                if callable(push_fn):
                    push_fn(turn_json)
                else:
                    consumer.process_raw_payload(turn_json)
            except TurnLockContentionError:
                self._send_json(409, {"error": "turn_locked_retry"})
                return
            except (TurnProcessingError, Exception):
                logger.exception("pubsub push turn processing failed; returning 500 for retry/DLQ")
                self._send_json(500, {"error": "turn_processing_failed"})
                return

            if heartbeat is not None:
                try:
                    heartbeat.beat_once()
                except Exception:
                    logger.debug("ignored http worker heartbeat error")
            self._send_no_content()

    return WorkerHttpHandler


def run_http_worker() -> None:  # pragma: no cover
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    settings = WorkerSettings()
    redis_url = settings.redis_url.get_secret_value()
    redis_client = _connect(redis_url, decode_responses=True)
    redis_binary = _connect(redis_url, decode_responses=False)
    redis_uploader = RedisAudioUploader(redis_binary)
    uploader = (
        GcsAudioUploader(settings.gcs_audio_bucket, fallback=redis_uploader)
        if settings.gcs_audio_bucket
        else redis_uploader
    )
    count_cost = cap_daily_spend(redis_client, load_spend_limits())
    use_process_pool = (os.cpu_count() or 1) > 1
    with TurnPipeline(
        settings=settings,
        llm_client=create_llm_client(settings, count_cost),
        tts_client=create_tts_client(settings, count_cost),
        audio_uploader=uploader,
        transcriber=_create_transcriber(settings, redis_binary, count_cost),
        use_process_pool=use_process_pool,
    ) as pipeline:
        consumer = RedisTurnConsumer(redis_client=redis_client, pipeline=pipeline)
        ticker = FsmDeadlineTicker(redis_client)
        heartbeat = WorkerHeartbeat(redis_client, worker_id=settings.worker_id)
        try:
            heartbeat.beat_once()
        except Exception:
            logger.debug("ignored initial http worker heartbeat error")
        port = int(os.environ.get("PORT", "8080"))
        secret = (
            settings.worker_push_secret.get_secret_value() if settings.worker_push_secret else None
        )
        handler = make_worker_http_handler(
            consumer=consumer, ticker=ticker, push_secret=secret, heartbeat=heartbeat
        )
        server = HardenedWorkerHttpServer(("0.0.0.0", port), handler)  # noqa: S104

        def _request_shutdown(signum: int, _frame: object) -> None:
            logger.info("ep-worker-http draining on signal", extra={"signal": signum})
            threading.Thread(target=server.shutdown, daemon=True).start()

        signal.signal(signal.SIGTERM, _request_shutdown)
        signal.signal(signal.SIGINT, _request_shutdown)
        logger.info(
            "ep-worker-http listening",
            extra={"port": port, "use_process_pool": use_process_pool},
        )
        try:
            server.serve_forever()
        finally:
            server.server_close()
            heartbeat.stop()
            if isinstance(uploader, GcsAudioUploader):
                uploader.close()
            redis_client.close()
            redis_binary.close()
