import base64
import binascii
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel, ConfigDict, Field

logger = logging.getLogger("ops_fn")

DISCORD_TIMEOUT_S = 5.0
_ALLOWED_DISCORD_HOSTS = frozenset(
    {"discord.com", "discordapp.com", "ptb.discord.com", "canary.discord.com"}
)


class BillingNotification(BaseModel):
    model_config = ConfigDict(extra="ignore")

    budget_display_name: str = Field(alias="budgetDisplayName", min_length=1, max_length=128)
    cost_amount: float = Field(alias="costAmount", ge=0.0, allow_inf_nan=False)
    budget_amount: float = Field(alias="budgetAmount", gt=0.0, allow_inf_nan=False)
    currency_code: str = Field(default="USD", alias="currencyCode", min_length=3, max_length=8)
    alert_threshold_exceeded: float | None = Field(
        default=None, alias="alertThresholdExceeded", ge=0.0, allow_inf_nan=False
    )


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
    skipped: bool = False


def validate_discord_webhook_url(url: str) -> str:
    """Block SSRF by permitting only official HTTPS Discord webhook URLs with no port/userinfo."""
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if (
        parsed.scheme != "https"
        or parsed.hostname not in _ALLOWED_DISCORD_HOSTS
        or parsed.port is not None
        or parsed.username is not None
        or parsed.password is not None
        or not parsed.path.startswith("/api/webhooks/")
    ):
        raise ValueError("discord_webhook_url must be a valid https://discord.com/api/webhooks/...")
    return cleaned


def decode_pubsub_json(encoded_data: str) -> dict[str, object]:
    try:
        raw = base64.b64decode(encoded_data, validate=True).decode("utf-8")
        parsed = json.loads(raw)
    except (binascii.Error, UnicodeDecodeError, json.JSONDecodeError, TypeError) as err:
        raise ValueError(f"invalid Pub/Sub base64 JSON payload: {err}") from err
    if not isinstance(parsed, dict):
        raise ValueError("Pub/Sub payload must be a JSON object")
    return parsed


def _escape_markdown(text: str) -> str:
    return text.replace("`", "'").replace("\n", " ").replace("\r", " ").strip()


def _post_discord(
    webhook_url: str | None,
    content: str,
    http_client: httpx.Client | None = None,
) -> bool:
    if not webhook_url or not webhook_url.strip():
        return False
    safe_url = validate_discord_webhook_url(webhook_url)
    owns = http_client is None
    client = http_client or httpx.Client(timeout=DISCORD_TIMEOUT_S)
    try:
        res = client.post(
            safe_url,
            json={"content": content, "allowed_mentions": {"parse": []}},
        )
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
    """Process GCP Billing Budget Pub/Sub notification; skip $0 chatter, stop VM at >= 100% cap."""
    payload = decode_pubsub_json(encoded_pubsub_data)
    note = BillingNotification.model_validate(payload)
    pct = round((note.cost_amount / note.budget_amount) * 100.0, 1)
    breached_cap = note.cost_amount >= note.budget_amount or (
        note.alert_threshold_exceeded is not None and note.alert_threshold_exceeded >= 1.0
    )

    # Routine GCP spend notifications fire ~every 30 min with alertThresholdExceeded=None: ignore.
    if not breached_cap and note.alert_threshold_exceeded is None:
        return BudgetActionResult(
            percent_used=pct, vm_stopped=False, discord_sent=False, skipped=True
        )

    if breached_cap:
        logger.error(
            "budget cap reached; triggering VM kill-switch",
            extra={"budget": note.budget_display_name, "pct": pct, "vm": vm_name},
        )
        try:
            stop_vm()
        except Exception as err:
            fail_msg = (
                f"🚨 **FINOPS KILL-SWITCH FAILED** (`{note.budget_display_name}`)\n"
                f"Spend: **{note.cost_amount:.2f} / {note.budget_amount:.2f} "
                f"{note.currency_code}** ({pct}%)\n"
                f"Error stopping `{vm_name}`: `{type(err).__name__}` — run `make vm-down` NOW!"
            )
            try:
                _post_discord(discord_webhook_url, fail_msg, http_client=http_client)
            except Exception:
                logger.exception("failed sending kill-switch failure alert to Discord")
            raise

        msg = (
            f"🚨 **FINOPS KILL-SWITCH TRIGGERED** (`{note.budget_display_name}`)\n"
            f"Spend: **{note.cost_amount:.2f} / {note.budget_amount:.2f} {note.currency_code}** "
            f"({pct}%)\nAction: Stopped VM `{vm_name}` automatically."
        )
        sent = _post_discord(discord_webhook_url, msg, http_client=http_client)
        return BudgetActionResult(percent_used=pct, vm_stopped=True, discord_sent=sent)

    msg = (
        f"⚠️ **FinOps Budget Alert** (`{note.budget_display_name}`)\n"
        f"Spend: **{note.cost_amount:.2f} / {note.budget_amount:.2f} {note.currency_code}** "
        f"({pct}%)"
    )
    sent = _post_discord(discord_webhook_url, msg, http_client=http_client)
    return BudgetActionResult(percent_used=pct, vm_stopped=False, discord_sent=sent)


def handle_game_ended(
    encoded_pubsub_data: str,
    *,
    discord_webhook_url: str | None,
    http_client: httpx.Client | None = None,
) -> bool:
    """Post end-of-match summary & FinOps cost to Discord webhook."""
    event = GameEndedEvent.model_validate(decode_pubsub_json(encoded_pubsub_data))
    safe_room = _escape_markdown(event.room_code)
    safe_stage = _escape_markdown(event.stage_id)
    safe_winner = _escape_markdown(event.winner_name)
    msg = (
        f"🏆 **Excuse Podium Room `{safe_room}` Finished** (`{safe_stage}`)\n"
        f"Winner: **{safe_winner}** ({event.winner_score:.1f}/10) · "
        f"Players: {event.player_count} · Est. AI cost: `${event.estimated_cost_usd:.4f}`"
    )
    return _post_discord(discord_webhook_url, msg, http_client=http_client)
