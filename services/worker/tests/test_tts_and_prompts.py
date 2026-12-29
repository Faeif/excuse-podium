import httpx
import pytest

from worker.config import WorkerSettings
from worker.contracts import BannedCardRefContract, TurnRequestContract
from worker.llm.schema import CastPromptInput, CastReply
from worker.pipeline import TurnPipeline
from worker.scenarios import ScenarioLoader
from worker.tts import (
    DEFAULT_VOICE_PROFILES,
    SONIOX_TTS_URL,
    SonioxTTSClient,
    TTSResult,
    create_tts_client,
    get_voice_profile,
    sanitize_expressive_text,
    strip_audio_tags,
)


def test_audio_tag_stripping_nested_unclosed_and_emotes() -> None:
    raw = (
        "[gasp] *ถอนหายใจ* (หัวเราะ) **บีม!** อ้าง `Wi-Fi` 😂🔥 https://example.com "
        "<UNTRUSTED_123> รอบที่สามแล้วนะ #โดนจับได้ [chuckles] [evil_tag] [unclosed"
    )
    spoken = sanitize_expressive_text(raw, allowed_tags=("[gasp]", "[chuckles]", "[sighs]"))
    assert "[gasp]" in spoken and "[chuckles]" in spoken
    assert "[evil_tag]" not in spoken
    assert "[unclosed" not in spoken
    assert "*ถอนหายใจ*" not in spoken
    assert "(หัวเราะ)" not in spoken
    assert "บีม!" in spoken
    assert "**" not in spoken and "`" not in spoken and "#" not in spoken
    assert "😂" not in spoken and "https://" not in spoken and "UNTRUSTED" not in spoken

    # Nested and unclosed brackets cleanly removed from subtitles
    sub = strip_audio_tags("[[laughs]] บีม! [unclosed")
    assert "[" not in sub and "]" not in sub
    assert sub == "บีม!"


def test_a_sound_tag_written_without_brackets_is_acted_not_read_aloud() -> None:
    raw = "laughs หมาคาบรองเท้าวิ่งสามกิโล"
    assert strip_audio_tags(raw) == "หมาคาบรองเท้าวิ่งสามกิโล"
    assert sanitize_expressive_text(raw, allowed_tags=("[laughs]",)).startswith("[laughs] หมา")
    assert strip_audio_tags("Laughs aside, who ate it?") == "Laughs aside, who ate it?"


def test_livekit_llm_spec_prefers_openrouter_and_falls_back_to_google() -> None:
    from worker.livekit_agent import build_livekit_llm_spec

    s_both = WorkerSettings(
        _env_file=None,
        llm_mode="auto",
        gemini_api_key="gm-key",
        openrouter_api_key="or-key",
    )
    spec_both = build_livekit_llm_spec(s_both)
    assert spec_both.provider == "openrouter"
    assert spec_both.model == "google/gemini-3.1-flash-lite"
    assert spec_both.fallback_model == "anthropic/claude-haiku-5.5"

    s_google_only = WorkerSettings(
        _env_file=None,
        llm_mode="auto",
        gemini_api_key="gm-key",
    )
    assert build_livekit_llm_spec(s_google_only).provider == "google"

    s_mock = WorkerSettings(_env_file=None, llm_mode="mock")
    with pytest.raises(ValueError, match="OPENROUTER_API_KEY"):
        build_livekit_llm_spec(s_mock)


EXCLUDED_ACCENT_VOICES = {
    "Aarav",
    "Aman",
    "Arjun",
    "Ashok",
    "Bhavana",
    "Deepa",
    "Dev",
    "Divya",
    "Gurpreet",
    "Ishita",
    "Kabir",
    "Karan",
    "Karthik",
    "Kavya",
    "Lekha",
    "Madhura",
    "Manav",
    "Meena",
    "Mohan",
    "Nikhil",
    "Nisha",
    "Priya",
    "Rajan",
    "Rohan",
    "Shalini",
    "Sneha",
    "Sundar",
    "Surya",
    "Vani",
    "Venkat",
}


def test_voice_profiles_cover_all_stage_cast_with_cadence_samples_and_cloned_override() -> None:
    loader = ScenarioLoader()
    for stage_id in [
        "classroom-r301",
        "dorm-night",
        "rooftop-mookata",
        "office-meeting",
        "fantasy-throne",
        "interrogation-sync",
        "live-talkshow",
        "startup-scam-pitch",
        "wedding-disaster",
        "haunted-temple-3am",
        "parents-curfew-2am",
    ]:
        stage = loader.load_stage(stage_id, "th")
        for member in stage.cast:
            profile = DEFAULT_VOICE_PROFILES[member.id]
            assert len(profile.cadence_sample) >= 10
            assert profile.voice_id not in EXCLUDED_ACCENT_VOICES

    assert all(p.voice_id not in EXCLUDED_ACCENT_VOICES for p in DEFAULT_VOICE_PROFILES.values())

    cloned = get_voice_profile("pawn-uncle", voice_override_id="uuid-southern-clone-1")
    assert cloned.source == "cloned"
    assert cloned.voice_id == "uuid-southern-clone-1"
    assert cloned.dialect_hint == "thai-south"


def test_soniox_tts_client_uses_official_url_validates_audio_content_type_and_handles_timeout() -> (
    None
):
    assert SONIOX_TTS_URL == "https://tts-rt.soniox.com/tts"

    with pytest.raises(ValueError, match="non-empty"):
        SonioxTTSClient(api_key="   ")

    def ok_handler(request: httpx.Request) -> httpx.Response:
        assert str(request.url) == SONIOX_TTS_URL
        body = request.read().decode("utf-8")
        assert "tts-rt-v2" in body
        assert "[sighs]" in body
        assert '"speed":1.0' in body or '"speed": 1.0' in body
        assert "silence_reduction" not in body
        return httpx.Response(
            200, content=b"FAKE_MP3_BYTES", headers={"content-type": "audio/mpeg"}
        )

    ok_client = SonioxTTSClient(
        api_key="sk-soniox-test",
        http_client=httpx.Client(transport=httpx.MockTransport(ok_handler)),
    )
    res = ok_client.synthesize(
        text="[sighs] หลักฐานไม่ผ่านนะบีม!",
        cast_id="ajarn-pae",
        object_key="rooms/R327/s1-t1-tts.mp3",
    )
    assert res.fallback is False
    assert res.audio_bytes == b"FAKE_MP3_BYTES"

    def json_error_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200, content=b'{"error":"bad"}', headers={"content-type": "application/json"}
        )

    bad_ct = SonioxTTSClient(
        api_key="sk-soniox-test",
        http_client=httpx.Client(transport=httpx.MockTransport(json_error_handler)),
    )
    bad_res = bad_ct.synthesize(
        text="hello", cast_id="ajarn-pae", object_key="rooms/R327/s1-t2.mp3"
    )
    assert bad_res.fallback is True
    assert bad_res.provider == "tts-error-fallback"

    def timeout_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out after 4s")

    slow_client = SonioxTTSClient(
        api_key="sk-soniox-test",
        http_client=httpx.Client(transport=httpx.MockTransport(timeout_handler)),
    )
    fb = slow_client.synthesize(
        text="[gasp] ตกใจ!",
        cast_id="gossip-queen",
        object_key="rooms/R327/s1-t3-tts.mp3",
    )
    assert fb.fallback is True
    assert fb.provider == "tts-timeout-fallback"
    assert fb.audio_key is None


def _speak_through(answers: list[int], monkeypatch: pytest.MonkeyPatch) -> tuple[TTSResult, int]:
    """Speaks one line while the provider answers with these statuses, the last one repeating."""
    clock = [0.0]
    monkeypatch.setattr("worker.tts.time.monotonic", lambda: clock[0])
    monkeypatch.setattr("worker.tts.time.sleep", lambda s: clock.__setitem__(0, clock[0] + s))
    asked = 0

    def answer(_request: httpx.Request) -> httpx.Response:
        nonlocal asked
        status = answers[min(asked, len(answers) - 1)]
        asked += 1
        return httpx.Response(status, content=b"MP3", headers={"content-type": "audio/mpeg"})

    client = SonioxTTSClient("key", http_client=httpx.Client(transport=httpx.MockTransport(answer)))
    said = client.synthesize(text="ว่าไงนะ", cast_id="ton", object_key="rooms/R327/s1-t.mp3")
    return said, asked


def test_a_line_waits_for_a_free_voice_instead_of_going_silent(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    said, asked = _speak_through([429, 429, 200], monkeypatch)
    assert said.audio_bytes == b"MP3"
    assert asked == 3


def test_a_line_goes_silent_when_no_voice_frees_up(monkeypatch: pytest.MonkeyPatch) -> None:
    said, asked = _speak_through([429], monkeypatch)
    assert said.fallback is True
    assert said.provider == "tts-busy-fallback"
    assert 1 < asked < 10


def test_a_refused_line_is_not_asked_again(monkeypatch: pytest.MonkeyPatch) -> None:
    said, asked = _speak_through([401], monkeypatch)
    assert said.provider == "tts-error-fallback"
    assert asked == 1


def test_pipeline_gates_tts_key_on_upload_and_handles_tag_only_replies() -> None:
    class TagOnlyLeadLLM:
        def generate_cast_reply(self, prompt: CastPromptInput) -> CastReply:
            line = (
                "[sighs]" if prompt.cast_id == "ajarn-pae" else "[laughs] บีม! อ้าง Proxmox พังอีกแล้วนะ"
            )
            return CastReply(
                cast_id=prompt.cast_id,
                line=line,
                score=7.0,
                score_delta=5,
                pose="roast-laugh",
                provider="mock",
                fallback=False,
            )

    uploaded: list[str] = []

    class MemoryUploader:
        def upload(self, object_key: str, data: bytes, content_type: str) -> bool:
            uploaded.append(f"{object_key}:{content_type}:{len(data)}")
            return True

    req = TurnRequestContract(
        turnId="turn_tts_1",
        roomCode="R327",
        stageId="classroom-r301",
        situationId="s1",
        locale="th",
        seat=1,
        playerId="p_def1",
        displayName="บีม",
        inputMethod="voice",
        transcript="อาจารย์ครับ Proxmox ล่มครับ",
        audioClipKey="rooms/R327/s1-turn_tts_1.webm",
        durationSeconds=9.0,
        mustWords=["Proxmox"],
        bannedWords=[],
        bannedCards=[BannedCardRefContract(word="ลืม", thrownByPlayerId="p_boss")],
        previousTurnsSummary=[],
        challengeId=None,
    )

    settings = WorkerSettings(_env_file=None, llm_mode="mock", voice_mode="mock")
    # Tag-only lead falls back cleanly and produces no broken audio key
    with TurnPipeline(
        settings=settings,
        llm_client=TagOnlyLeadLLM(),
        tts_client=create_tts_client(settings),
        audio_uploader=MemoryUploader(),
        use_process_pool=False,
    ) as pipeline:
        res_tag_only = pipeline.process_turn(req)

    assert res_tag_only.leadTtsAudioKey is None
    assert res_tag_only.replies[0].fallback is True
    assert all("[" not in r.line and "]" not in r.line for r in res_tag_only.replies)

    # Normal turn with uploader persists distinct TTS audio for ALL 3 cast members in parallel
    uploaded.clear()
    with TurnPipeline(
        settings=settings,
        tts_client=create_tts_client(settings),
        audio_uploader=MemoryUploader(),
        use_process_pool=False,
    ) as pipeline:
        res_ok = pipeline.process_turn(req)
    assert res_ok.leadTtsAudioKey == "rooms/R327/s1-turn_tts_1-tts.mp3"
    assert len(uploaded) == len(res_ok.replies) == 3
    assert all(r.ttsAudioKey is not None for r in res_ok.replies)
    assert len({r.ttsAudioKey for r in res_ok.replies}) == 3


def test_ugc_custom_stage_and_bcp47_locale_work_without_hardcoded_packs() -> None:
    from worker.scenarios import CastMemberSpec, LoadedStage
    from worker.tts import VoiceProfile

    loader = ScenarioLoader()
    ja_stage = loader.load_stage("classroom-r301", "ja")
    assert ja_stage.id == "classroom-r301"

    ugc_stage = LoadedStage(
        id="ugc-space-cafe",
        title="Space Cat Cafe",
        tagline="Explain why you drank the captain's zero-gravity latte.",
        cast=(
            CastMemberSpec(
                id="captain-neko",
                role="lead",
                name="Captain Neko",
                criterion="comedy",
                voice_profile=VoiceProfile(
                    cast_id="captain-neko",
                    voice_id="Sakura",
                    style_hint="Playful space-faring cat captain",
                    cadence_sample="Nyaa~ who stole my zero-G latte?!",
                    dialect_hint="anime",
                    allowed_tags=("[playful]", "[gasp]", "[laughs]"),
                    speed=1.15,
                ),
            ),
        ),
        situations={"s1": "You are holding an empty mug floating in zero gravity."},
    )
    req = TurnRequestContract(
        turnId="turn_ugc_1",
        roomCode="R327",
        stageId="ugc-space-cafe",
        situationId="s1",
        locale="en",
        seat=1,
        playerId="p_1",
        displayName="Alex",
        inputMethod="voice",
        transcript="Gravity glitched and pulled the latte straight into my mouth!",
        audioClipKey=None,
        durationSeconds=7.0,
        mustWords=["gravity"],
        bannedWords=[],
        bannedCards=[],
        previousTurnsSummary=[],
        challengeId=None,
    )
    settings = WorkerSettings(_env_file=None, llm_mode="mock", voice_mode="mock")
    with TurnPipeline(settings=settings, use_process_pool=False) as pipeline:
        res = pipeline.process_turn(req, custom_stage=ugc_stage)
    assert res.replies[0].castId == "captain-neko"
    assert res.matchedMustWords == ["gravity"]
