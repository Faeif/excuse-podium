import os
import uuid

import httpx
import pytest
import redis
from test_ai01_pipeline import _sample_turn

from worker.config import WorkerSettings
from worker.llm.adapters import FallbackLLMClient, GeminiDirectClient, OpenRouterClient
from worker.pipeline import TurnPipeline
from worker.spend import DailySpendReached, SpendLimits, cap_daily_spend, load_spend_limits
from worker.stt import SONIOX_API_URL
from worker.tts import SONIOX_TTS_URL, SonioxTTSClient


def _refuse(_request: httpx.Request) -> None:
    raise DailySpendReached


def test_calls_are_refused_once_the_day_is_spent() -> None:
    client = redis.Redis.from_url(os.environ.get("REDIS_URL", "redis://127.0.0.1:6379"))
    try:
        client.ping()
    except redis.RedisError:
        if os.environ.get("REQUIRE_REDIS") == "1":
            raise
        pytest.skip("local Redis not running")
    day = f"test-{uuid.uuid4().hex}"
    limits = SpendLimits(
        dailyUsd=0.005, usdPerCall={"paid.example": 0.002, "mixed.example/make": 0.002}
    )
    count = cap_daily_spend(client, limits, lambda: day)
    try:
        for _ in range(2):
            count(httpx.Request("POST", "https://paid.example/speak"))
        with pytest.raises(DailySpendReached):
            count(httpx.Request("POST", "https://paid.example/speak"))
        count(httpx.Request("GET", "https://free.example/file"))
        count(httpx.Request("GET", "https://mixed.example/make/7"))
        with pytest.raises(DailySpendReached):
            count(httpx.Request("POST", "https://mixed.example/make"))
        assert client.ttl(f"ep:spend:{day}") > 24 * 60 * 60
    finally:
        client.delete(f"ep:spend:{day}")
        client.close()


def test_every_provider_the_worker_pays_has_a_price() -> None:
    priced = load_spend_limits().usdPerCall
    for url in (
        SONIOX_TTS_URL,
        WorkerSettings(_env_file=None).openrouter_base_url,
        "https://generativelanguage.googleapis.com",
    ):
        assert httpx.URL(url).host in priced
    clips = httpx.URL(f"{SONIOX_API_URL}/transcriptions")
    assert clips.host + clips.path in priced


def test_a_game_is_still_judged_when_the_money_for_today_is_gone() -> None:
    limits = {"timeout_s": 1.0, "max_output_tokens": 64, "before_request": _refuse}
    llm = FallbackLLMClient(
        OpenRouterClient("key", "some/model", **limits),
        fallbacks=(GeminiDirectClient("key", "gemini", **limits),),
    )
    with TurnPipeline(
        settings=WorkerSettings(_env_file=None, llm_mode="mock"),
        llm_client=llm,
        tts_client=SonioxTTSClient("key", before_request=_refuse),
        use_process_pool=False,
    ) as pipeline:
        result = pipeline.process_turn(_sample_turn())
    assert result.aiScore > 0
    assert result.leadTtsAudioKey is None
    assert {reply.provider for reply in result.replies} == {"stock-fallback"}
    assert all(reply.line for reply in result.replies)
