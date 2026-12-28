"""Spoken excuses must reach the judges as words, or be reported as unheard."""

import json

import httpx
import pytest
from pydantic import ValidationError

from worker.config import WorkerSettings
from worker.contracts import TurnRequestContract
from worker.llm.adapters import MockLLMClient
from worker.llm.schema import CastPromptInput, CastReply
from worker.pipeline import TurnPipeline
from worker.spend import DailySpendReached
from worker.stt import SonioxClipTranscriber

FILE_ID = "file-1"
JOB_ID = "job-1"


def _voice_turn(transcript: str = "", **extra: object) -> TurnRequestContract:
    return TurnRequestContract.model_validate(
        {
            "turnId": "rec-1-s1",
            "roomCode": "R327",
            "stageId": "classroom-r301",
            "situationId": "s1",
            "locale": "th",
            "seat": 1,
            "playerId": "p1",
            "displayName": "บีม",
            "inputMethod": "voice",
            "transcript": transcript,
            "audioClipKey": "clip-1",
            "durationSeconds": 9.0,
            "mustWords": [],
            "bannedWords": [],
            "bannedCards": [],
            "previousTurnsSummary": [],
            "challengeId": None,
            **extra,
        }
    )


class FakeSoniox:
    def __init__(self, statuses: list[str], text: str = "หมากินการบ้านครับ") -> None:
        self.statuses = statuses
        self.text = text
        self.calls: list[str] = []
        self.created: dict[str, object] = {}

    def __call__(self, request: httpx.Request) -> httpx.Response:
        call = f"{request.method} {request.url.path}"
        self.calls.append(call)
        assert request.headers["authorization"] == "Bearer sk-test"
        if call == "POST /v1/files":
            return httpx.Response(201, json={"id": FILE_ID})
        if call == "POST /v1/transcriptions":
            self.created = json.loads(request.content)
            return httpx.Response(201, json={"id": JOB_ID, "status": "queued"})
        if call == f"GET /v1/transcriptions/{JOB_ID}":
            status = self.statuses.pop(0) if len(self.statuses) > 1 else self.statuses[0]
            return httpx.Response(200, json={"id": JOB_ID, "status": status})
        if call == f"GET /v1/transcriptions/{JOB_ID}/transcript":
            return httpx.Response(200, json={"id": JOB_ID, "text": self.text, "tokens": []})
        return httpx.Response(204)


def _transcriber(
    api: FakeSoniox, clip: bytes | None = b"webm", timeout_s: float = 1.0
) -> SonioxClipTranscriber:
    return SonioxClipTranscriber(
        api_key="sk-test",
        load_clip=lambda _room, _key: clip,
        http_client=httpx.Client(transport=httpx.MockTransport(api)),
        timeout_s=timeout_s,
        poll_interval_s=0.01,
    )


def test_transcribes_a_stored_clip_and_removes_the_provider_copies() -> None:
    api = FakeSoniox(["processing", "completed"])
    assert _transcriber(api).transcribe(_voice_turn()) == "หมากินการบ้านครับ"
    assert api.created["file_id"] == FILE_ID
    assert api.created["language_hints"] == ["th", "en"]
    assert api.calls[-2:] == [
        f"DELETE /v1/transcriptions/{JOB_ID}",
        f"DELETE /v1/files/{FILE_ID}",
    ]


def test_uses_the_signed_link_when_the_clip_lives_in_cloud_storage() -> None:
    api = FakeSoniox(["completed"])
    url = "https://storage.googleapis.com/bucket/rooms/R327/s1-clip-1.webm?sig=x"
    turn = _voice_turn(audioClipUrl=url)
    assert _transcriber(api, clip=None).transcribe(turn) == "หมากินการบ้านครับ"
    assert api.created["audio_url"] == url
    assert "POST /v1/files" not in api.calls


@pytest.mark.parametrize("status", ["error", "processing"])
def test_failed_or_slow_jobs_return_none_and_still_clean_up(status: str) -> None:
    api = FakeSoniox([status])
    assert _transcriber(api, timeout_s=0.05).transcribe(_voice_turn()) is None
    assert f"DELETE /v1/files/{FILE_ID}" in api.calls


def test_missing_clip_returns_none_without_calling_the_provider() -> None:
    api = FakeSoniox(["completed"])
    assert _transcriber(api, clip=None).transcribe(_voice_turn()) is None
    assert api.calls == []


def test_clip_links_outside_our_storage_are_rejected() -> None:
    with pytest.raises(ValidationError):
        _voice_turn(audioClipUrl="https://evil.example/clip.webm")


class RecordingLLM(MockLLMClient):
    def __init__(self) -> None:
        self.heard: list[str] = []

    def generate_cast_reply(self, prompt: CastPromptInput) -> CastReply:
        self.heard.append(prompt.transcript)
        return super().generate_cast_reply(prompt)


class StubTranscriber:
    def __init__(self, text: str | None) -> None:
        self.text = text
        self.calls = 0

    def transcribe(self, _req: TurnRequestContract) -> str | None:
        self.calls += 1
        return self.text

    def close(self) -> None: ...


def _judge(turn: TurnRequestContract, stt: StubTranscriber | None):
    llm = RecordingLLM()
    settings = WorkerSettings(_env_file=None)
    with TurnPipeline(
        settings, llm_client=llm, transcriber=stt, use_process_pool=False
    ) as pipeline:
        return pipeline.process_turn(turn), llm.heard


def test_judges_hear_the_transcribed_words() -> None:
    result, heard = _judge(_voice_turn(), StubTranscriber("หมากินการบ้านครับ"))
    assert result.transcript == "หมากินการบ้านครับ"
    assert set(heard) == {"หมากินการบ้านครับ"}


def test_live_transcript_is_not_transcribed_twice() -> None:
    stt = StubTranscriber("ไม่ควรถูกใช้")
    result, _ = _judge(_voice_turn("รถติดครับ"), stt)
    assert result.transcript == "รถติดครับ"
    assert stt.calls == 0


@pytest.mark.parametrize("stt", [None, StubTranscriber(None)])
def test_unheard_recording_is_reported_not_judged_as_silence(stt: StubTranscriber | None) -> None:
    result, heard = _judge(_voice_turn(), stt)
    assert heard == []
    assert all(r.fallback and r.provider == "unheard-fallback" for r in result.replies)
    assert len({r.line for r in result.replies}) == len(result.replies)
    assert "ไม่ได้ยิน" in result.replies[0].line


def test_a_player_who_never_recorded_is_still_judged() -> None:
    _, heard = _judge(_voice_turn(audioClipKey=None), StubTranscriber("x"))
    assert heard and set(heard) == {""}


def test_a_clip_is_left_unheard_when_the_money_for_today_is_gone() -> None:
    def refuse(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/transcriptions"):
            raise DailySpendReached
        return httpx.Response(201, json={"id": FILE_ID})

    transcriber = SonioxClipTranscriber(
        api_key="sk-test",
        load_clip=lambda _room, _key: b"webm",
        http_client=httpx.Client(transport=httpx.MockTransport(refuse)),
    )
    assert transcriber.transcribe(_voice_turn()) is None
