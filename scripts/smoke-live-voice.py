#!/usr/bin/env python3
"""Manual-only real-key live smoke test (NEVER run in CI).

Verifies real credentials in `.env` against live endpoints:
1. Soniox `tts-rt-v2` (Thai expressive speech with `[laughs]` + speed + silence_reduction)
2. Gemini Direct (or OpenRouter fallback) strict JSON CastReply generation
3. LiveKit Cloud runtime config validation

Usage:
  cd services/worker && uv run python ../../scripts/smoke-live-voice.py
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

from worker.config import WorkerSettings
from worker.contracts import TurnRequestContract
from worker.livekit_agent import build_livekit_config, build_livekit_llm_spec
from worker.llm.adapters import create_llm_client
from worker.scenarios import ScenarioLoader
from worker.tts import SonioxTTSClient


def main() -> int:
    root_env = Path(__file__).resolve().parents[1] / ".env"
    settings = WorkerSettings(
        _env_file=root_env if root_env.exists() else None,
        llm_mode="auto",
        voice_mode="soniox",
    )

    print("1) Checking LiveKit + Soniox + LLM runtime config...")
    lk_cfg = build_livekit_config(settings)
    llm_spec = build_livekit_llm_spec(settings)
    print(f"   OK: livekit_url={lk_cfg.url}, llm={llm_spec.provider}:{llm_spec.model}")

    print("2) Testing real Soniox tts-rt-v2 (Thai + [laughs] + speed=1.12)...")
    if settings.soniox_api_key is None:
        print("   FAIL: SONIOX_API_KEY missing in .env")
        return 1
    t0 = time.perf_counter()
    with SonioxTTSClient(
        api_key=settings.soniox_api_key.get_secret_value(), timeout_s=10.0
    ) as tts:
        tts_res = tts.synthesize(
            text="[laughs] เดี๋ยวนะครับ ข้ออ้างแฟลชไดรฟ์แมวคาบไปนี่จริงเหรอ?!",
            cast_id="captain-joke",
            object_key="smoke/test.mp3",
            language="th",
        )
    tts_ms = int((time.perf_counter() - t0) * 1000)
    if tts_res.fallback or not tts_res.audio_bytes:
        print(f"   FAIL: Soniox TTS fallback ({tts_res.provider})")
        return 1
    print(
        f"   OK: voice={tts_res.voice_id}, bytes={len(tts_res.audio_bytes)}, "
        f"content_type={tts_res.content_type}, latency={tts_ms}ms"
    )

    print("3) Testing real LLM CastReply JSON generation (1 turn)...")
    loader = ScenarioLoader()
    req = TurnRequestContract(
        turnId="smoke_turn_1",
        roomCode="R327",
        stageId="classroom-r301",
        situationId="s1",
        locale="th",
        seat=1,
        playerId="smoke_p1",
        displayName="บีม",
        inputMethod="voice",
        transcript="อาจารย์ครับ แฟลชไดรฟ์มันกระเด็นเข้าพุ่มไม้ตอนผมช่วยแมวข้ามถนนครับ!",
        audioClipKey=None,
        durationSeconds=8.5,
        mustWords=["แฟลชไดรฟ์"],
        bannedWords=["ลืม"],
        bannedCards=[],
        previousTurnsSummary=[],
        challengeId=None,
    )
    lead_prompt = loader.build_cast_prompts(req)[0]
    t1 = time.perf_counter()
    client = create_llm_client(settings)
    try:
        reply = client.generate_cast_reply(lead_prompt)
    finally:
        if hasattr(client, "close"):
            client.close()
    llm_ms = int((time.perf_counter() - t1) * 1000)
    print(
        f"   OK: provider={reply.provider}, pose={reply.pose}, score={reply.score}, "
        f"latency={llm_ms}ms, line={reply.line!r}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
