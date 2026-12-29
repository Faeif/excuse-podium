"""GCS TTS audio uploader (Metadata Server auth, zero heavy SDK) and Redis worker heartbeat."""

from __future__ import annotations

import json
import logging
import socket
import threading
import time
from typing import Protocol
from urllib.parse import quote

import httpx

logger = logging.getLogger("worker.storage")

METADATA_AUTH_ENDPOINT = (
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/"
    "default/token?scopes=https://www.googleapis.com/auth/devstorage.read_write"
)
GCS_UPLOAD_BASE = "https://storage.googleapis.com/upload/storage/v1/b"
WORKER_HEARTBEAT_LATEST_KEY = "ep:worker:hb:latest"
HEARTBEAT_TTL_SECONDS = 180
HEARTBEAT_INTERVAL_SECONDS = 60.0


class AudioUploader(Protocol):
    def upload(self, object_key: str, data: bytes, content_type: str) -> bool: ...


def normalize_tts_gcs_key(object_key: str) -> str | None:
    """Map worker `rooms/{code}/{file}` to API `rooms/{code}/tts/{file}` safely."""
    if not object_key or ".." in object_key or object_key.startswith("/"):
        return None
    parts = object_key.split("/")
    if len(parts) == 3 and parts[0] == "rooms" and parts[1] and parts[2]:
        return f"rooms/{parts[1]}/tts/{parts[2]}"
    if len(parts) == 4 and parts[0] == "rooms" and parts[2] == "tts" and parts[1] and parts[3]:
        return object_key
    return None


class GcsAudioUploader:
    """Uploads Lead TTS MP3 directly to GCS so binary media never bloats Redis RAM."""

    def __init__(
        self,
        bucket: str,
        *,
        fallback: AudioUploader | None = None,
        http_client: httpx.Client | None = None,
        timeout_s: float = 5.0,
    ) -> None:
        cleaned = bucket.strip()
        if not cleaned:
            raise ValueError("GCS bucket name must be non-empty")
        self._bucket = cleaned
        self._fallback = fallback
        self._owns_client = http_client is None
        self._client = http_client or httpx.Client(timeout=timeout_s)
        self._token_lock = threading.Lock()
        self._cached_token: str | None = None
        self._token_expires_at: float = 0.0

    def close(self) -> None:
        if self._owns_client:
            self._client.close()

    def _get_access_token(self) -> str:
        now = time.monotonic()
        with self._token_lock:
            if self._cached_token and now < self._token_expires_at:
                return self._cached_token
        res = self._client.get(
            METADATA_AUTH_ENDPOINT,
            headers={"Metadata-Flavor": "Google"},
        )
        res.raise_for_status()
        body = res.json()
        token = body.get("access_token")
        if not isinstance(token, str) or not token.strip():
            raise ValueError("Metadata server returned empty access_token")
        expires_in = body.get("expires_in", 300)
        ttl = max(30.0, float(expires_in) - 60.0) if isinstance(expires_in, (int, float)) else 240.0
        with self._token_lock:
            self._cached_token = token
            self._token_expires_at = time.monotonic() + ttl
        return token

    def upload(self, object_key: str, data: bytes, content_type: str) -> bool:
        if not data:
            return False
        gcs_key = normalize_tts_gcs_key(object_key)
        if not gcs_key:
            return False
        try:
            token = self._get_access_token()
            url = (
                f"{GCS_UPLOAD_BASE}/{quote(self._bucket, safe='')}/o"
                f"?uploadType=media&name={quote(gcs_key, safe='')}"
            )
            res = self._client.post(
                url,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": content_type or "audio/mpeg",
                },
                content=data,
            )
            res.raise_for_status()
            return True
        except Exception as err:
            logger.warning(
                "gcs tts upload failed; falling back to secondary uploader",
                extra={"gcs_key": gcs_key, "error_type": type(err).__name__},
            )
            if self._fallback is not None:
                return self._fallback.upload(object_key, data, content_type)
            return False


class RedisHeartbeatClient(Protocol):
    def set(self, name: str, value: str, *, ex: int | None = None) -> object: ...
    def delete(self, *names: str) -> object: ...


class WorkerHeartbeat:
    """Publishes a lightweight 1-key liveness timestamp in Redis so /readyz detects dead workers."""

    def __init__(
        self,
        redis_client: RedisHeartbeatClient,
        *,
        worker_id: str | None = None,
        interval_s: float = HEARTBEAT_INTERVAL_SECONDS,
        ttl_s: int = HEARTBEAT_TTL_SECONDS,
    ) -> None:
        self._redis = redis_client
        self.worker_id = (worker_id or socket.gethostname() or "worker").strip()[:64]
        self._interval_s = interval_s
        self._ttl_s = ttl_s
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def beat_once(self, now_ms: int | None = None) -> None:
        ts = int(time.time() * 1000) if now_ms is None else now_ms
        payload = json.dumps({"workerId": self.worker_id, "tsMs": ts}, separators=(",", ":"))
        self._redis.set(WORKER_HEARTBEAT_LATEST_KEY, payload, ex=self._ttl_s)
        self._redis.set(f"ep:worker:hb:{self.worker_id}", str(ts), ex=self._ttl_s)

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                self.beat_once()
            except Exception as err:
                logger.warning(
                    "worker heartbeat failed",
                    extra={"worker_id": self.worker_id, "error_type": type(err).__name__},
                )
            self._stop.wait(self._interval_s)

    def start(self) -> None:
        if self._thread is not None and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="worker-heartbeat", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            self._thread = None
        try:
            self._redis.delete(f"ep:worker:hb:{self.worker_id}")
        except Exception:
            logger.debug("ignored heartbeat cleanup error", extra={"worker_id": self.worker_id})
