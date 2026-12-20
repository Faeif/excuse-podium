import base64
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass

import httpx
from pydantic import BaseModel, ConfigDict, Field

logger = logging.getLogger("ops_fn")

DISCORD_TIMEOUT_S = 5.0


class BillingNotification(BaseModel):
    model_config = ConfigDict(extra="ignore")

    budget_display_name: str = Field(alias="budgetDisplayName")
    cost_amount: float = Field(alias="costAmount", ge=0.0, allow_inf_nan=False)
    budget_amount: float = Field(alias="budgetAmount", gt=0.0, allow_inf_nan=False)
    currency_code: str = Field(default="USD", alias="currencyCode")
    alert_threshold_exceeded: float | None = Field(default=None, alias="alertThresholdExceeded")


class GameEndedEvent(BaseModel):
    model_config = ConfigDict(extra="ignore")

    room_code: str = Field(min_length=4, max_length=8)
    stage_id: str = Field(min_length=1, max_length=64)
    winner_name: str = Field(min_length=1, max_length=32)
    winner_score: float = Field(ge=0.0, le=10.0, allow_inf_nan=False)
    player_count: int = Field(ge=1, le=500)
    estimated_cost_usd: float = Field(default=0.0, ge=0.0, allow_inf_nan=False)


@dataclass(frozen=True)
class BudgetActionResult:
    percent_used: float
    vm_stopped: bool
    discord_sent: bool


def decode_pubsub_json(encoded_data: str) -> dict[str, object]:
    raw = base64.b64decode(encoded_data).decode("utf-8")
    parsed = json.loads(raw)
    if not isinstance(parsed, dict):
        raise ValueError("Pub/Sub payload must be a JSON object")
    return parsed


def _post_discord(
    webhook_url: str | None,
    content: str,
    http_client: httpx.Client | None = None,
) -> bool:
    if not webhook_url or not webhook_url.strip():
        return False
    owns = http_client is None
    client = http_client or httpx.Client(timeout=DISCORD_TIMEOUT_S)
    try:
        res = client.post(webhook_url.strip(), json={"content": content})
        res.raise_for_status()
        return True
    finally:
        if owns:
            client.close()


def handle_billing_alert(
    encoded_pubsub_data: str,
    *,
    discord_webhook_url: str | None,
    stop_vm: Callable[[], None],
    vm_name: str = "my-proxmox-host",
    http_client: httpx.Client | None = None,
) -> BudgetActionResult:
    """Process GCP Billing Budget Pub/Sub notification; stop VM at >= 100% cap."""
    payload = decode_pubsub_json(encoded_pubsub_data)
    note = BillingNotification.model_validate(payload)
    pct = round((note.cost_amount / note.budget_amount) * 100.0, 1)
    breached_cap = note.cost_amount >= note.budget_amount or (
        note.alert_threshold_exceeded is not None and note.alert_threshold_exceeded >= 1.0
    )

    vm_stopped = False
    if breached_cap:
        logger.error(
            "budget cap reached; triggering VM kill-switch",
            extra={"budget": note.budget_display_name, "pct": pct, "vm": vm_name},
        )
        stop_vm()
        vm_stopped = True
        msg = (
            f"🚨 **FINOPS KILL-SWITCH TRIGGERED** (`{note.budget_display_name}`)\n"
            f"Spend: **{note.cost_amount:.2f} / {note.budget_amount:.2f} {note.currency_code}** "
            f"({pct}%)\nAction: Stopped VM `{vm_name}` automatically."
        )
    else:
        msg = (
            f"⚠️ **FinOps Budget Alert** (`{note.budget_display_name}`)\n"
            f"Spend: **{note.cost_amount:.2f} / {note.budget_amount:.2f} {note.currency_code}** "
            f"({pct}%)"
        )

    sent = _post_discord(discord_webhook_url, msg, http_client=http_client)
    return BudgetActionResult(percent_used=pct, vm_stopped=vm_stopped, discord_sent=sent)


def handle_game_ended(
    encoded_pubsub_data: str,
    *,
    discord_webhook_url: str | None,
    http_client: httpx.Client | None = None,
) -> bool:
    """Post end-of-match summary & FinOps cost to Discord webhook."""
    event = GameEndedEvent.model_validate(decode_pubsub_json(encoded_pubsub_data))
    msg = (
        f"🏆 **Excuse Podium Room `{event.room_code}` Finished** (`{event.stage_id}`)\n"
        f"Winner: **{event.winner_name}** ({event.winner_score:.1f}/10) · "
        f"Players: {event.player_count} · Est. AI cost: `${event.estimated_cost_usd:.4f}`"
    )
    return _post_discord(discord_webhook_url, msg, http_client=http_client)
