import base64
import binascii
import json
import logging
import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal, Protocol
from urllib.parse import quote, urlparse

import httpx
from pydantic import BaseModel, ConfigDict, Field

logger = logging.getLogger("ops_fn")

DISCORD_TIMEOUT_S = 5.0
GCS_STATE_TIMEOUT_S = 3.0
DEFAULT_DEDUPE_COOLDOWN_S = 300.0
_METADATA_AUTH_ENDPOINT = (
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token"
)
_ALLOWED_DISCORD_HOSTS = frozenset(
    {"discord.com", "discordapp.com", "ptb.discord.com", "canary.discord.com"}
)

_EMBED_COLORS: dict[str, int] = {
    "critical": 0xDC2626,  # Red P0
    "warning": 0xF59E0B,  # Amber P1
    "resolved": 0x16A34A,  # Green Resolved
    "deploy": 0x16A34A,  # Green Deploy OK
    "digest": 0x2563EB,  # Blue Daily Digest
    "moderation": 0xEAB308,  # Yellow Trust & Safety
}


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


class OpsAlertEvent(BaseModel):
    model_config = ConfigDict(extra="ignore")

    severity: Literal["critical", "warning", "resolved", "deploy"]
    service: str = Field(min_length=1, max_length=64)
    env: str = Field(default="prod", min_length=1, max_length=32)
    title: str = Field(min_length=1, max_length=140)
    metric: str = Field(min_length=1, max_length=200)
    impact: str = Field(default="", max_length=240)
    auto_action: str = Field(default="", max_length=240)
    runbook_cmd: str = Field(default="", max_length=240)
    trace_url: str | None = Field(default=None, max_length=512)
    dedupe_key: str | None = Field(default=None, max_length=128)


class ModerationAlertEvent(BaseModel):
    model_config = ConfigDict(extra="ignore")

    kind: Literal["pending_review", "auto_hidden_reports", "cost_anomaly", "injection_burst"]
    title: str = Field(min_length=1, max_length=140)
    actor_or_slug: str = Field(min_length=1, max_length=96)
    details: str = Field(min_length=1, max_length=320)
    review_url: str | None = Field(default=None, max_length=512)


class DailyDigestEvent(BaseModel):
    model_config = ConfigDict(extra="ignore")

    date_str: str = Field(min_length=8, max_length=32)
    dau: int = Field(ge=0)
    peak_concurrent: int = Field(ge=0)
    rooms_count: int = Field(ge=0)
    error_rate_pct: float = Field(ge=0.0, le=100.0, allow_inf_nan=False)
    api_p95_ms: float = Field(ge=0.0, allow_inf_nan=False)
    turn_p95_s: float = Field(ge=0.0, allow_inf_nan=False)
    redis_cmds_day: int = Field(ge=0)
    ai_cost_usd: float = Field(ge=0.0, allow_inf_nan=False)
    coin_revenue_usd: float = Field(ge=0.0, allow_inf_nan=False)
    gcp_spend_thb: float = Field(default=0.0, ge=0.0, allow_inf_nan=False)
    gcp_budget_thb: float = Field(default=1000.0, gt=0.0, allow_inf_nan=False)


@dataclass(frozen=True)
class BudgetActionResult:
    percent_used: float
    vm_stopped: bool
    discord_sent: bool
    skipped: bool = False


class AlertDedupeCache:
    """In-instance cooldown guard to prevent Discord webhook 429 storms on repeated alerts."""

    def __init__(
        self,
        cooldown_s: float = DEFAULT_DEDUPE_COOLDOWN_S,
        clock: Callable[[], float] | None = None,
    ) -> None:
        self._cooldown_s = cooldown_s
        self._clock = clock or time.monotonic
        self._seen: dict[str, float] = {}

    def should_send(self, key: str | None) -> bool:
        if not key:
            return True
        now = self._clock()
        expires_at = self._seen.get(key)
        if expires_at is not None and now < expires_at:
            return False
        if len(self._seen) > 256:
            self._seen = {k: v for k, v in self._seen.items() if v > now}
        self._seen[key] = now + self._cooldown_s
        return True


class BillingMilestoneStore(Protocol):
    def get_last_threshold(self, key: str) -> float | None: ...
    def set_last_threshold(self, key: str, threshold: float) -> None: ...


class GcsBillingMilestoneStore:
    """Persists monthly notified budget thresholds in GCS so 25-min GCP budget pings never spam."""

    def __init__(
        self,
        bucket: str,
        *,
        prefix: str = "ops-fn/billing-milestones",
        http_client: httpx.Client | None = None,
    ) -> None:
        self._bucket = bucket.strip()
        self._prefix = prefix.strip("/")
        self._http_client = http_client

    def _object_name(self, key: str) -> str:
        safe = re.sub(r"[^a-zA-Z0-9._-]+", "-", key).strip("-") or "default"
        return f"{self._prefix}/{safe}.json"

    def _access_token(self, client: httpx.Client) -> str:
        res = client.get(
            _METADATA_AUTH_ENDPOINT,
            headers={"Metadata-Flavor": "Google"},
            timeout=GCS_STATE_TIMEOUT_S,
        )
        res.raise_for_status()
        token = res.json().get("access_token")
        if not isinstance(token, str) or not token:
            raise RuntimeError("missing metadata access_token")
        return token

    def get_last_threshold(self, key: str) -> float | None:
        if not self._bucket:
            return None
        owns = self._http_client is None
        client = self._http_client or httpx.Client(timeout=GCS_STATE_TIMEOUT_S)
        try:
            token = self._access_token(client)
            obj = quote(self._object_name(key), safe="")
            url = f"https://storage.googleapis.com/storage/v1/b/{self._bucket}/o/{obj}?alt=media"
            res = client.get(url, headers={"Authorization": f"Bearer {token}"})
            if res.status_code == 404:
                return None
            res.raise_for_status()
            val = res.json().get("last_threshold")
            return float(val) if isinstance(val, int | float) else None
        except Exception:
            logger.warning("failed reading GCS billing milestone state", exc_info=True)
            return None
        finally:
            if owns:
                client.close()

    def set_last_threshold(self, key: str, threshold: float) -> None:
        if not self._bucket:
            return
        owns = self._http_client is None
        client = self._http_client or httpx.Client(timeout=GCS_STATE_TIMEOUT_S)
        try:
            token = self._access_token(client)
            obj = quote(self._object_name(key), safe="")
            url = (
                f"https://storage.googleapis.com/upload/storage/v1/b/{self._bucket}/o"
                f"?uploadType=media&name={obj}"
            )
            body = json.dumps({"last_threshold": threshold}).encode("utf-8")
            res = client.post(
                url,
                content=body,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
            )
            res.raise_for_status()
        except Exception:
            logger.warning("failed writing GCS billing milestone state", exc_info=True)
        finally:
            if owns:
                client.close()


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


def _safe_https_link(url: str | None) -> str | None:
    if not url or not url.strip():
        return None
    parsed = urlparse(url.strip())
    if parsed.scheme != "https" or not parsed.hostname:
        return None
    return url.strip()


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
    *,
    embeds: list[dict[str, object]] | None = None,
) -> bool:
    if not webhook_url or not webhook_url.strip():
        return False
    safe_url = validate_discord_webhook_url(webhook_url)
    owns = http_client is None
    client = http_client or httpx.Client(timeout=DISCORD_TIMEOUT_S)
    payload: dict[str, object] = {"allowed_mentions": {"parse": []}}
    if content:
        payload["content"] = content
    if embeds:
        payload["embeds"] = embeds
    try:
        res = client.post(safe_url, json=payload)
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
    milestone_store: BillingMilestoneStore | None = None,
    now_utc: datetime | None = None,
) -> BudgetActionResult:
    """Process GCP Billing Budget Pub/Sub notification; alert once per monthly milestone."""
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

    month = (now_utc or datetime.now(UTC)).strftime("%Y-%m")
    budget_key = f"{note.budget_display_name}-{month}"
    current_tier = 1.0 if breached_cap else float(note.alert_threshold_exceeded or 0.0)
    last_tier = milestone_store.get_last_threshold(budget_key) if milestone_store else None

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

        if last_tier is not None and last_tier >= 1.0:
            return BudgetActionResult(
                percent_used=pct, vm_stopped=True, discord_sent=False, skipped=True
            )

        msg = (
            f"🚨 **FINOPS KILL-SWITCH TRIGGERED** (`{note.budget_display_name}`)\n"
            f"Spend: **{note.cost_amount:.2f} / {note.budget_amount:.2f} {note.currency_code}** "
            f"({pct}%)\nAction: Stopped VM `{vm_name}` automatically."
        )
        sent = _post_discord(discord_webhook_url, msg, http_client=http_client)
        if sent and milestone_store is not None:
            milestone_store.set_last_threshold(budget_key, 1.0)
        return BudgetActionResult(percent_used=pct, vm_stopped=True, discord_sent=sent)

    if last_tier is not None and current_tier <= last_tier:
        logger.info(
            "skipping duplicate monthly budget milestone alert",
            extra={
                "budget": note.budget_display_name,
                "tier": current_tier,
                "last_tier": last_tier,
            },
        )
        return BudgetActionResult(
            percent_used=pct, vm_stopped=False, discord_sent=False, skipped=True
        )

    tier_pct = int(round(current_tier * 100))
    msg = (
        f"⚠️ **FinOps Budget Alert ({tier_pct}% Milestone)** (`{note.budget_display_name}`)\n"
        f"Spend: **{note.cost_amount:.2f} / {note.budget_amount:.2f} {note.currency_code}** "
        f"({pct}%) · Alerted once for this milestone in `{month}`."
    )
    sent = _post_discord(discord_webhook_url, msg, http_client=http_client)
    if sent and milestone_store is not None:
        milestone_store.set_last_threshold(budget_key, current_tier)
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


def handle_ops_alert(
    encoded_pubsub_data: str,
    *,
    critical_webhook_url: str | None,
    ops_webhook_url: str | None,
    dedupe: AlertDedupeCache | None = None,
    http_client: httpx.Client | None = None,
) -> bool:
    """Route actionable P0/P1/Resolved/Deploy alerts to #ops-critical or #ops-deploys-health."""
    event = OpsAlertEvent.model_validate(decode_pubsub_json(encoded_pubsub_data))
    if event.severity != "resolved" and dedupe is not None:
        if not dedupe.should_send(event.dedupe_key):
            return False

    target_url = (
        critical_webhook_url or ops_webhook_url
        if event.severity == "critical"
        else ops_webhook_url or critical_webhook_url
    )
    badge = {
        "critical": "🔴 [P0]",
        "warning": "🟠 [P1]",
        "resolved": "✅ [RESOLVED]",
        "deploy": "🚀 [DEPLOY]",
    }[event.severity]
    fields: list[dict[str, object]] = [
        {
            "name": "Service",
            "value": f"`{_escape_markdown(event.service)}` · `{_escape_markdown(event.env)}`",
            "inline": True,
        },
        {"name": "Metric", "value": _escape_markdown(event.metric), "inline": True},
    ]
    if event.impact:
        fields.append({"name": "Impact", "value": _escape_markdown(event.impact), "inline": False})
    if event.auto_action:
        fields.append(
            {"name": "Auto-Action", "value": _escape_markdown(event.auto_action), "inline": False}
        )
    if event.runbook_cmd:
        fields.append(
            {
                "name": "Runbook",
                "value": f"`{_escape_markdown(event.runbook_cmd)}`",
                "inline": False,
            }
        )
    safe_trace = _safe_https_link(event.trace_url)
    if safe_trace:
        fields.append({"name": "Trace / Logs", "value": safe_trace, "inline": False})

    embed: dict[str, object] = {
        "title": f"{badge} {_escape_markdown(event.title)}",
        "color": _EMBED_COLORS[event.severity],
        "fields": fields,
    }
    return _post_discord(target_url, "", embeds=[embed], http_client=http_client)


def handle_moderation_alert(
    encoded_pubsub_data: str,
    *,
    mod_webhook_url: str | None,
    http_client: httpx.Client | None = None,
) -> bool:
    """Route actionable moderation & abuse/cost anomaly alerts to #trust-and-safety."""
    event = ModerationAlertEvent.model_validate(decode_pubsub_json(encoded_pubsub_data))
    fields: list[dict[str, object]] = [
        {"name": "Type", "value": f"`{event.kind}`", "inline": True},
        {"name": "Target", "value": f"`{_escape_markdown(event.actor_or_slug)}`", "inline": True},
        {"name": "Details", "value": _escape_markdown(event.details), "inline": False},
    ]
    safe_review = _safe_https_link(event.review_url)
    if safe_review:
        fields.append({"name": "Review Link", "value": safe_review, "inline": False})
    embed: dict[str, object] = {
        "title": f"🛡️ [TRUST & SAFETY] {_escape_markdown(event.title)}",
        "color": _EMBED_COLORS["moderation"],
        "fields": fields,
    }
    return _post_discord(mod_webhook_url, "", embeds=[embed], http_client=http_client)


def handle_daily_digest(
    encoded_pubsub_data: str,
    *,
    ops_webhook_url: str | None,
    http_client: httpx.Client | None = None,
) -> bool:
    """Post a single concise daily Ops & FinOps executive digest to #ops-deploys-health."""
    event = DailyDigestEvent.model_validate(decode_pubsub_json(encoded_pubsub_data))
    margin_pct = (
        round(((event.coin_revenue_usd - event.ai_cost_usd) / event.coin_revenue_usd) * 100.0, 1)
        if event.coin_revenue_usd > 0
        else 0.0
    )
    gcp_pct = round((event.gcp_spend_thb / event.gcp_budget_thb) * 100.0, 1)
    embed: dict[str, object] = {
        "title": f"📊 Daily Ops & FinOps Digest — {_escape_markdown(event.date_str)}",
        "color": _EMBED_COLORS["digest"],
        "fields": [
            {
                "name": "Traffic",
                "value": (
                    f"{event.dau:,} DAU · Peak {event.peak_concurrent:,} concurrent · "
                    f"{event.rooms_count:,} rooms"
                ),
                "inline": False,
            },
            {
                "name": "SLO & Latency",
                "value": (
                    f"5xx `{event.error_rate_pct:.2f}%` · API p95 `{event.api_p95_ms:.0f}ms` · "
                    f"Turn p95 `{event.turn_p95_s:.1f}s`"
                ),
                "inline": False,
            },
            {
                "name": "Datastores",
                "value": f"Redis `{event.redis_cmds_day:,}` cmds/day · `0 MB` TTS audio in Redis",
                "inline": True,
            },
            {
                "name": "Unit Economics",
                "value": (
                    f"AI `${event.ai_cost_usd:.2f}` · Rev `${event.coin_revenue_usd:.2f}` · "
                    f"Margin `{margin_pct:.1f}%`"
                ),
                "inline": True,
            },
            {
                "name": "GCP Budget",
                "value": (
                    f"฿{event.gcp_spend_thb:.0f} / ฿{event.gcp_budget_thb:.0f} ({gcp_pct:.1f}%)"
                ),
                "inline": True,
            },
        ],
    }
    return _post_discord(ops_webhook_url, "", embeds=[embed], http_client=http_client)
