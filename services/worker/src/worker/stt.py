"""Turns a stored voice clip into words when the phone could not transcribe it live."""

import logging
import time
from collections.abc import Callable
from typing import Protocol

import httpx
from pydantic import BaseModel, SecretStr

from worker.contracts import TurnRequestContract
from worker.spend import DailySpendReached

logger = logging.getLogger("worker.stt")

SONIOX_API_URL = "https://api.soniox.com/v1"
SONIOX_ASYNC_MODEL = "stt-async-v6"
STT_TIMEOUT_S = 10.0
STT_POLL_INTERVAL_S = 0.3
STT_REQUEST_TIMEOUT_S = 5.0
_LANGUAGE_HINTS = {"th": ["th", "en"], "en": ["en", "th"]}

ClipLoader = Callable[[str, str], bytes | None]


class _Created(BaseModel):
    id: str


class _Job(BaseModel):
    status: str


class _Transcript(BaseModel):
    text: str


class ClipTranscriber(Protocol):
    def transcribe(self, req: TurnRequestContract) -> str | None: ...
    def close(self) -> None: ...


class SonioxClipTranscriber:
    def __init__(
        self,
        api_key: str,
        load_clip: ClipLoader,
        *,
        http_client: httpx.Client | None = None,
        timeout_s: float = STT_TIMEOUT_S,
        poll_interval_s: float = STT_POLL_INTERVAL_S,
    ) -> None:
        self._auth = SecretStr(f"Bearer {api_key}")
        self._load_clip = load_clip
        self._client = http_client or httpx.Client(timeout=STT_REQUEST_TIMEOUT_S)
        self._timeout_s = timeout_s
        self._poll_interval_s = poll_interval_s

    def close(self) -> None:
        self._client.close()

    def transcribe(self, req: TurnRequestContract) -> str | None:
        """Return the spoken words, or None when the clip could not be heard."""
        file_id: str | None = None
        job_id: str | None = None
        try:
            if req.audioClipUrl:
                source = {"audio_url": req.audioClipUrl}
            else:
                clip = self._load_clip(req.roomCode, req.audioClipKey or "")
                if not clip:
                    logger.warning("voice clip missing", extra={"turn_id": req.turnId})
                    return None
                file_id = self._create("/files", files={"file": ("clip", clip)})
                source = {"file_id": file_id}
            job_id = self._create(
                "/transcriptions",
                json={
                    "model": SONIOX_ASYNC_MODEL,
                    "language_hints": _LANGUAGE_HINTS[req.locale],
                    **source,
                },
            )
            return self._wait_for_text(job_id)
        except (httpx.HTTPError, ValueError, DailySpendReached) as err:
            logger.warning(
                "clip transcription failed",
                extra={"turn_id": req.turnId, "error_type": type(err).__name__},
            )
            return None
        finally:
            self._delete(f"/transcriptions/{job_id}" if job_id else None)
            self._delete(f"/files/{file_id}" if file_id else None)

    def _request(self, method: str, path: str, **kwargs: object) -> httpx.Response:
        response = self._client.request(
            method,
            f"{SONIOX_API_URL}{path}",
            headers={"Authorization": self._auth.get_secret_value()},
            **kwargs,  # type: ignore[arg-type]
        )
        response.raise_for_status()
        return response

    def _create(self, path: str, **kwargs: object) -> str:
        return _Created.model_validate_json(self._request("POST", path, **kwargs).content).id

    def _wait_for_text(self, job_id: str) -> str | None:
        deadline = time.monotonic() + self._timeout_s
        path = f"/transcriptions/{job_id}"
        while time.monotonic() < deadline:
            status = _Job.model_validate_json(self._request("GET", path).content).status
            if status == "completed":
                transcript = self._request("GET", f"{path}/transcript").content
                return _Transcript.model_validate_json(transcript).text
            if status == "error":
                break
            time.sleep(self._poll_interval_s)
        logger.warning("clip transcription unfinished", extra={"job_id": job_id})
        return None

    def _delete(self, path: str | None) -> None:
        if path is None:
            return
        try:
            self._request("DELETE", path)
        except httpx.HTTPError as err:
            logger.warning(
                "provider copy not deleted", extra={"path": path, "error_type": type(err).__name__}
            )
