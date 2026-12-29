"""Unit tests for PR 9: Per-provider Circuit Breaker & Dynamic AI Degradation Ladder."""

from __future__ import annotations

from worker.llm.adapters import FallbackLLMClient, LLMProviderError
from worker.llm.circuit_breaker import (
    DegradationController,
    DegradationLevel,
    ProviderCircuitBreaker,
)
from worker.llm.schema import CastPromptInput, CastReply


def _prompt() -> CastPromptInput:
    return CastPromptInput(
        cast_id="ajarn-pae",
        cast_name="อ.เป๊ะ",
        system_prompt="You are a strict professor.",
        situation="Late to class",
        transcript="รถติดมากครับ",
        fallback_line="ขอเวลาตั้งสติแป๊บนะ",
        nonce="abc1234567890123",
    )


def test_circuit_breaker_trips_cools_down_and_recovers():
    now = [100.0]
    cb = ProviderCircuitBreaker(
        "gemini",
        failure_threshold=3,
        cooldown_seconds=60.0,
        clock=lambda: now[0],
    )
    assert cb.state == "closed"
    assert cb.allow_request() is True

    cb.record_failure()
    cb.record_failure()
    assert cb.state == "closed"

    cb.record_failure()
    assert cb.state == "open"
    assert cb.allow_request() is False

    # Still open at +59s
    now[0] += 59.0
    assert cb.allow_request() is False

    # Transitions to half_open at +60s and allows exactly one probe
    now[0] += 2.0
    assert cb.state == "half_open"
    assert cb.allow_request() is True
    assert cb.allow_request() is False

    cb.record_success()
    assert cb.state == "closed"
    assert cb.allow_request() is True


def test_fallback_llm_client_skips_open_primary_circuit():
    primary_calls = 0

    class FailingPrimary:
        def generate_cast_reply(self, prompt: CastPromptInput) -> CastReply:
            nonlocal primary_calls
            primary_calls += 1
            raise LLMProviderError("429 rate limited")

    class HealthySecondary:
        def generate_cast_reply(self, prompt: CastPromptInput) -> CastReply:
            return CastReply(
                cast_id=prompt.cast_id,
                line="สำรองมาแล้ว!",
                score=7.5,
                score_delta=5,
                pose="neutral",
                provider="secondary",
                fallback=False,
            )

    cb = ProviderCircuitBreaker("primary", failure_threshold=2, cooldown_seconds=60.0)
    client = FallbackLLMClient(
        primary=FailingPrimary(),
        secondary=HealthySecondary(),
        primary_breaker=cb,
    )

    for _ in range(4):
        reply = client.generate_cast_reply(_prompt())
        assert reply.provider == "secondary"

    # Tripped after 2 failures; calls 3 and 4 skipped primary immediately
    assert primary_calls == 2
    assert cb.state == "open"


def test_degradation_controller_escalates_and_recovers():
    transitions: list[tuple[DegradationLevel, DegradationLevel, str]] = []
    ctrl = DegradationController(
        l1_queue_lag=15,
        l2_queue_lag=60,
        on_level_change=lambda prev, nxt, reason: transitions.append((prev, nxt, reason)),
    )

    p0 = ctrl.evaluate(queue_lag=3, open_breakers=0, total_breakers=2)
    assert p0.level == DegradationLevel.L0_NORMAL
    assert p0.use_tts is True

    p1 = ctrl.evaluate(queue_lag=20, open_breakers=0, total_breakers=2)
    assert p1.level == DegradationLevel.L1_BATCH_TEXT_ONLY
    assert p1.use_tts is False
    assert p1.batch_cast_single_call is True

    p2 = ctrl.evaluate(queue_lag=5, open_breakers=2, total_breakers=2)
    assert p2.level == DegradationLevel.L2_DETERMINISTIC
    assert p2.skip_llm_use_stock is True

    p_back = ctrl.evaluate(queue_lag=0, open_breakers=0, total_breakers=2)
    assert p_back.level == DegradationLevel.L0_NORMAL
    assert len(transitions) == 3
