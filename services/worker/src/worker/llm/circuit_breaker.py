"""Per-provider Circuit Breaker and Dynamic AI Degradation Ladder (L0 -> L1 -> L2)."""

from __future__ import annotations

import logging
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from enum import IntEnum
from typing import Literal

logger = logging.getLogger("worker.llm.guard")

CircuitState = Literal["closed", "open", "half_open"]


class DegradationLevel(IntEnum):
    """Automatic workload shedding levels when LLM providers degrade or queue lag spikes."""

    L0_NORMAL = 0  # 3x parallel LLM calls + 1x Lead Soniox TTS
    L1_BATCH_TEXT_ONLY = 1  # 1x batched LLM call (or reduced fan-out), skip TTS
    L2_DETERMINISTIC = 2  # Stock catchphrase_bank + deterministic M_det only (0% downtime)


@dataclass(frozen=True)
class DegradationPolicy:
    level: DegradationLevel
    use_tts: bool
    batch_cast_single_call: bool
    skip_llm_use_stock: bool


DEGRADATION_POLICIES: dict[DegradationLevel, DegradationPolicy] = {
    DegradationLevel.L0_NORMAL: DegradationPolicy(
        level=DegradationLevel.L0_NORMAL,
        use_tts=True,
        batch_cast_single_call=False,
        skip_llm_use_stock=False,
    ),
    DegradationLevel.L1_BATCH_TEXT_ONLY: DegradationPolicy(
        level=DegradationLevel.L1_BATCH_TEXT_ONLY,
        use_tts=False,
        batch_cast_single_call=True,
        skip_llm_use_stock=False,
    ),
    DegradationLevel.L2_DETERMINISTIC: DegradationPolicy(
        level=DegradationLevel.L2_DETERMINISTIC,
        use_tts=False,
        batch_cast_single_call=False,
        skip_llm_use_stock=True,
    ),
}


class ProviderCircuitBreaker:
    """Thread-safe sliding-window circuit breaker to stop cascading timeout stalls."""

    def __init__(
        self,
        name: str,
        *,
        failure_threshold: int = 3,
        error_rate_threshold: float = 0.25,
        min_samples: int = 6,
        window_seconds: float = 30.0,
        cooldown_seconds: float = 60.0,
        clock: Callable[[], float] | None = None,
    ) -> None:
        self.name = name
        self._failure_threshold = failure_threshold
        self._error_rate_threshold = error_rate_threshold
        self._min_samples = min_samples
        self._window_s = window_seconds
        self._cooldown_s = cooldown_seconds
        self._clock = clock or time.monotonic
        self._lock = threading.Lock()
        self._state: CircuitState = "closed"
        self._opened_at: float = 0.0
        self._consecutive_failures: int = 0
        self._outcomes: deque[tuple[float, bool]] = deque()
        self._half_open_probe_in_flight = False

    def _prune(self, now: float) -> None:
        cutoff = now - self._window_s
        while self._outcomes and self._outcomes[0][0] < cutoff:
            self._outcomes.popleft()

    @property
    def state(self) -> CircuitState:
        with self._lock:
            if self._state == "open" and (self._clock() - self._opened_at) >= self._cooldown_s:
                return "half_open"
            return self._state

    def allow_request(self) -> bool:
        now = self._clock()
        with self._lock:
            if self._state == "closed":
                return True
            if self._state == "open":
                if (now - self._opened_at) >= self._cooldown_s:
                    self._state = "half_open"
                    self._half_open_probe_in_flight = True
                    return True
                return False
            # half_open: allow a single probe at a time
            if not self._half_open_probe_in_flight:
                self._half_open_probe_in_flight = True
                return True
            return False

    def record_success(self) -> None:
        now = self._clock()
        with self._lock:
            self._prune(now)
            self._outcomes.append((now, True))
            self._consecutive_failures = 0
            if self._state in ("half_open", "open"):
                logger.info("circuit breaker recovered to closed", extra={"provider": self.name})
                self._state = "closed"
                self._half_open_probe_in_flight = False

    def record_failure(self) -> None:
        now = self._clock()
        with self._lock:
            self._prune(now)
            self._outcomes.append((now, False))
            self._consecutive_failures += 1
            if self._state == "half_open":
                self._trip(now, reason="half_open_probe_failed")
                return
            total = len(self._outcomes)
            failures = sum(1 for _, ok in self._outcomes if not ok)
            if self._consecutive_failures >= self._failure_threshold:
                self._trip(now, reason="consecutive_failures")
            elif total >= self._min_samples and (failures / total) >= self._error_rate_threshold:
                self._trip(now, reason="error_rate_threshold")

    def _trip(self, now: float, *, reason: str) -> None:
        self._state = "open"
        self._opened_at = now
        self._half_open_probe_in_flight = False
        logger.warning(
            "circuit breaker tripped OPEN",
            extra={"provider": self.name, "reason": reason, "cooldown_s": self._cooldown_s},
        )


class DegradationController:
    """Computes current L0/L1/L2 degradation level from queue lag and circuit states."""

    def __init__(
        self,
        *,
        l1_queue_lag: int = 15,
        l2_queue_lag: int = 60,
        on_level_change: Callable[[DegradationLevel, DegradationLevel, str], None] | None = None,
    ) -> None:
        self._l1_lag = l1_queue_lag
        self._l2_lag = l2_queue_lag
        self._on_change = on_level_change
        self._lock = threading.Lock()
        self._level = DegradationLevel.L0_NORMAL

    @property
    def level(self) -> DegradationLevel:
        with self._lock:
            return self._level

    def evaluate(
        self,
        *,
        queue_lag: int = 0,
        open_breakers: int = 0,
        total_breakers: int = 0,
    ) -> DegradationPolicy:
        reason = "healthy"
        if total_breakers > 0 and open_breakers >= total_breakers:
            target = DegradationLevel.L2_DETERMINISTIC
            reason = "all_llm_breakers_open"
        elif queue_lag >= self._l2_lag:
            target = DegradationLevel.L2_DETERMINISTIC
            reason = f"queue_lag={queue_lag}>={self._l2_lag}"
        elif queue_lag >= self._l1_lag or open_breakers > 0:
            target = DegradationLevel.L1_BATCH_TEXT_ONLY
            reason = (
                f"open_breakers={open_breakers}"
                if open_breakers > 0
                else f"queue_lag={queue_lag}>={self._l1_lag}"
            )
        else:
            target = DegradationLevel.L0_NORMAL

        prev: DegradationLevel | None = None
        with self._lock:
            if target != self._level:
                prev = self._level
                self._level = target

        if prev is not None and self._on_change is not None:
            try:
                self._on_change(prev, target, reason)
            except Exception:
                logger.exception("degradation level change hook failed")

        return DEGRADATION_POLICIES[target]
