"""One daily limit on paid calls, counted on a tally shared with the API."""

from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

import httpx
import redis
from pydantic import BaseModel, ConfigDict, PositiveFloat

BeforeRequest = Callable[[httpx.Request], None]

KEPT_SECONDS = 2 * 24 * 60 * 60
MICRO = 1_000_000
_LIMITS_PATH = Path(__file__).resolve().parents[4] / "packages" / "scenarios" / "spend.json"


class SpendLimits(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dailyUsd: PositiveFloat
    usdPerCall: dict[str, PositiveFloat]


class DailySpendReached(RuntimeError):
    pass


def load_spend_limits() -> SpendLimits:
    return SpendLimits.model_validate_json(_LIMITS_PATH.read_text(encoding="utf-8"))


def _utc_day() -> str:
    return datetime.now(UTC).date().isoformat()


def cap_daily_spend(
    redis_client: redis.Redis, limits: SpendLimits, day: Callable[[], str] = _utc_day
) -> BeforeRequest:
    """Returns a hook that counts a paid call before it is made and refuses it past the limit."""

    def count(request: httpx.Request) -> None:
        host = request.url.host
        prices = limits.usdPerCall
        usd = prices.get(host) or prices.get(host + request.url.path)
        if usd is None:
            return
        key = f"ep:spend:{day()}"
        price = round(usd * MICRO)
        spent = int(redis_client.incrby(key, price))  # type: ignore[arg-type]
        if spent == price:
            redis_client.expire(key, KEPT_SECONDS)
        if spent > limits.dailyUsd * MICRO:
            raise DailySpendReached("today's budget for paid calls is used up")

    return count


def paid_client(timeout_s: float, before_request: BeforeRequest | None) -> httpx.Client:
    hooks = [before_request] if before_request else []
    return httpx.Client(timeout=timeout_s, event_hooks={"request": hooks})
