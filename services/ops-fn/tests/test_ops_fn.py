import base64
import json

import httpx
import pytest
from pydantic import ValidationError

from ops_fn.handler import (
    AlertDedupeCache,
    decode_pubsub_json,
    handle_billing_alert,
    handle_daily_digest,
    handle_game_ended,
    handle_moderation_alert,
    handle_ops_alert,
    validate_discord_webhook_url,
)

VALID_WEBHOOK = "https://discord.com/api/webhooks/123456789/abcdef_token"
CRITICAL_WEBHOOK = "https://discord.com/api/webhooks/111/critical_token"
OPS_WEBHOOK = "https://discord.com/api/webhooks/222/ops_token"
MOD_WEBHOOK = "https://discord.com/api/webhooks/333/mod_token"


def encode(obj: dict[str, object]) -> str:
    return base64.b64encode(json.dumps(obj).encode("utf-8")).decode("ascii")


def test_routine_billing_update_without_threshold_is_skipped() -> None:
    stopped: list[bool] = []
    data = encode(
        {
            "budgetDisplayName": "sda-excuse-podium-30usd-cap",
            "costAmount": 0.0,
            "budgetAmount": 30.0,
            "currencyCode": "USD",
        }
    )
    res = handle_billing_alert(
        data,
        discord_webhook_url=VALID_WEBHOOK,
        stop_vm=lambda: stopped.append(True),
    )
    assert res.skipped is True
    assert res.vm_stopped is False
    assert res.discord_sent is False
    assert stopped == []


def test_billing_alert_below_100_notifies_discord_without_stopping_vm() -> None:
    stopped: list[bool] = []
    sent_payloads: list[dict[str, object]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent_payloads.append(json.loads(req.content.decode()))
        return httpx.Response(204)

    data = encode(
        {
            "budgetDisplayName": "sda-excuse-podium-30usd-cap",
            "costAmount": 15.0,
            "budgetAmount": 30.0,
            "currencyCode": "USD",
            "alertThresholdExceeded": 0.5,
        }
    )
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        res = handle_billing_alert(
            data,
            discord_webhook_url=VALID_WEBHOOK,
            stop_vm=lambda: stopped.append(True),
            http_client=client,
        )
    assert res.percent_used == 50.0
    assert res.vm_stopped is False
    assert res.discord_sent is True
    assert stopped == []
    assert sent_payloads[0]["allowed_mentions"] == {"parse": []}
    assert "FinOps Budget Alert" in str(sent_payloads[0]["content"])


def test_billing_alert_at_100_triggers_kill_switch_and_alerts_even_if_stop_fails() -> None:
    stopped: list[bool] = []
    sent_payloads: list[dict[str, object]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent_payloads.append(json.loads(req.content.decode()))
        return httpx.Response(204)

    data = encode(
        {
            "budgetDisplayName": "sda-excuse-podium-30usd-cap",
            "costAmount": 30.0,
            "budgetAmount": 30.0,
            "currencyCode": "USD",
            "alertThresholdExceeded": 1.0,
        }
    )
    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        res = handle_billing_alert(
            data,
            discord_webhook_url=VALID_WEBHOOK,
            stop_vm=lambda: stopped.append(True),
            vm_name="my-proxmox-host",
            http_client=client,
        )
    assert res.vm_stopped is True
    assert stopped == [True]
    assert "KILL-SWITCH TRIGGERED" in str(sent_payloads[0]["content"])

    # If stop_vm raises, must STILL alert Discord with manual fallback, then re-raise for retry
    def broken_stop() -> None:
        raise RuntimeError("compute 403")

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(RuntimeError, match="compute 403"):
            handle_billing_alert(
                data,
                discord_webhook_url=VALID_WEBHOOK,
                stop_vm=broken_stop,
                vm_name="my-proxmox-host",
                http_client=client,
            )
    assert "KILL-SWITCH FAILED" in str(sent_payloads[1]["content"])
    assert "make vm-down" in str(sent_payloads[1]["content"])


def test_ssrf_webhook_validation_and_malformed_pubsub_payloads() -> None:
    assert validate_discord_webhook_url(VALID_WEBHOOK) == VALID_WEBHOOK
    for bad_url in (
        "http://discord.com/api/webhooks/1/a",
        "http://169.254.169.254/latest/meta-data/",
        "https://evil.example.com/api/webhooks/1/a",
        "https://discord.com:8443/api/webhooks/1/a",
        "https://discord.com/other/path",
    ):
        with pytest.raises(ValueError):
            validate_discord_webhook_url(bad_url)

    for bad_b64 in ("!!!not-base64!!!", base64.b64encode(b"not-json").decode()):
        with pytest.raises(ValueError):
            decode_pubsub_json(bad_b64)


def test_game_ended_blocks_mentions_and_rejects_invalid_payload() -> None:
    sent: list[dict[str, object]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent.append(json.loads(req.content.decode()))
        return httpx.Response(204)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        ok = handle_game_ended(
            encode(
                {
                    "room_code": "R301",
                    "stage_id": "classroom-r301",
                    "winner_name": "@everyone `hack`\nline",
                    "winner_score": 8.7,
                    "player_count": 24,
                    "estimated_cost_usd": 0.0123,
                }
            ),
            discord_webhook_url=VALID_WEBHOOK,
            http_client=client,
        )
    assert ok is True
    assert sent[0]["allowed_mentions"] == {"parse": []}
    assert "`hack`" not in str(sent[0]["content"])

    with pytest.raises(ValidationError):
        handle_game_ended(encode({"room_code": "X"}), discord_webhook_url=None)


def test_entrypoint_does_not_eagerly_import_compute_v1() -> None:
    import importlib.util
    import sys
    from pathlib import Path

    sys.modules.pop("google.cloud.compute_v1", None)
    main_path = Path(__file__).resolve().parents[1] / "main.py"
    spec = importlib.util.spec_from_file_location("ops_fn_main_lazy_check", main_path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    assert "google.cloud.compute_v1" not in sys.modules


def test_ops_alert_routes_by_severity_and_deduplicates_within_cooldown() -> None:
    sent: list[tuple[str, dict[str, object]]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent.append((str(req.url), json.loads(req.content.decode())))
        return httpx.Response(204)

    now = [100.0]
    dedupe = AlertDedupeCache(cooldown_s=300.0, clock=lambda: now[0])
    crit_payload = encode(
        {
            "severity": "critical",
            "service": "ep-worker",
            "env": "prod",
            "title": "AI Degradation -> LEVEL 1",
            "metric": "Gemini 429 = 34%",
            "impact": "42 active rooms",
            "auto_action": "Circuit breaker opened 60s",
            "runbook_cmd": "kubectl get pods -l app=ep-worker",
            "trace_url": "https://console.cloud.google.com/traces/list",
            "dedupe_key": "ai-degrade:prod",
        }
    )

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        assert (
            handle_ops_alert(
                crit_payload,
                critical_webhook_url=CRITICAL_WEBHOOK,
                ops_webhook_url=OPS_WEBHOOK,
                dedupe=dedupe,
                http_client=client,
            )
            is True
        )
        # Duplicate inside 300s cooldown is suppressed
        assert (
            handle_ops_alert(
                crit_payload,
                critical_webhook_url=CRITICAL_WEBHOOK,
                ops_webhook_url=OPS_WEBHOOK,
                dedupe=dedupe,
                http_client=client,
            )
            is False
        )
        # Resolved notification is NEVER suppressed by dedupe and routes to #ops-deploys-health
        resolved_payload = encode(
            {
                "severity": "resolved",
                "service": "ep-worker",
                "env": "prod",
                "title": "AI Degradation back to LEVEL 0",
                "metric": "Duration 3m 40s",
                "dedupe_key": "ai-degrade:prod",
            }
        )
        assert (
            handle_ops_alert(
                resolved_payload,
                critical_webhook_url=CRITICAL_WEBHOOK,
                ops_webhook_url=OPS_WEBHOOK,
                dedupe=dedupe,
                http_client=client,
            )
            is True
        )

    assert len(sent) == 2
    assert sent[0][0] == CRITICAL_WEBHOOK
    assert sent[1][0] == OPS_WEBHOOK
    assert sent[0][1]["allowed_mentions"] == {"parse": []}


def test_moderation_and_daily_digest_embeds() -> None:
    sent: list[tuple[str, dict[str, object]]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent.append((str(req.url), json.loads(req.content.decode())))
        return httpx.Response(204)

    mod_data = encode(
        {
            "kind": "auto_hidden_reports",
            "title": "Story hidden after 3 reports",
            "actor_or_slug": "dorm-friday-v2",
            "details": "2 inappropriate, 1 spam",
            "review_url": "https://ep-web.run.app/review/dorm-friday-v2",
        }
    )
    digest_data = encode(
        {
            "date_str": "2026-12-29",
            "dau": 1420,
            "peak_concurrent": 218,
            "rooms_count": 86,
            "error_rate_pct": 0.02,
            "api_p95_ms": 178.0,
            "turn_p95_s": 3.9,
            "redis_cmds_day": 142000,
            "ai_cost_usd": 1.84,
            "coin_revenue_usd": 9.40,
            "gcp_spend_thb": 312.0,
            "gcp_budget_thb": 1000.0,
        }
    )

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        assert handle_moderation_alert(mod_data, mod_webhook_url=MOD_WEBHOOK, http_client=client)
        assert handle_daily_digest(digest_data, ops_webhook_url=OPS_WEBHOOK, http_client=client)

    assert sent[0][0] == MOD_WEBHOOK
    assert sent[1][0] == OPS_WEBHOOK
    digest_embeds = sent[1][1]["embeds"]
    assert isinstance(digest_embeds, list)
    assert "80.4%" in json.dumps(digest_embeds)


def test_requirements_excludes_local_dot_for_buildpacks_cache_safety() -> None:
    from pathlib import Path

    req_lines = (Path(__file__).resolve().parents[1] / "requirements.txt").read_text().splitlines()
    assert "." not in [line.strip() for line in req_lines]


def test_billing_alert_dedupes_repeated_monthly_milestones_and_escalates() -> None:
    from datetime import UTC, datetime

    class MemStore:
        def __init__(self) -> None:
            self.data: dict[str, float] = {}

        def get_last_threshold(self, key: str) -> float | None:
            return self.data.get(key)

        def set_last_threshold(self, key: str, threshold: float) -> None:
            self.data[key] = threshold

    sent: list[dict[str, object]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent.append(json.loads(req.content.decode()))
        return httpx.Response(204)

    store = MemStore()
    now = datetime(2026, 12, 29, 4, 0, tzinfo=UTC)
    payload_50 = encode(
        {
            "budgetDisplayName": "sda-excuse-podium-1000thb-cap",
            "costAmount": 581.34,
            "budgetAmount": 1000.0,
            "currencyCode": "THB",
            "alertThresholdExceeded": 0.5,
        }
    )
    payload_80 = encode(
        {
            "budgetDisplayName": "sda-excuse-podium-1000thb-cap",
            "costAmount": 812.0,
            "budgetAmount": 1000.0,
            "currencyCode": "THB",
            "alertThresholdExceeded": 0.8,
        }
    )

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        r1 = handle_billing_alert(
            payload_50,
            discord_webhook_url=VALID_WEBHOOK,
            stop_vm=lambda: None,
            http_client=client,
            milestone_store=store,
            now_utc=now,
        )
        # Repeat 25-min GCP ping at same 50% tier -> suppressed!
        r2 = handle_billing_alert(
            payload_50,
            discord_webhook_url=VALID_WEBHOOK,
            stop_vm=lambda: None,
            http_client=client,
            milestone_store=store,
            now_utc=now,
        )
        # Escalation to 80% tier -> sent once!
        r3 = handle_billing_alert(
            payload_80,
            discord_webhook_url=VALID_WEBHOOK,
            stop_vm=lambda: None,
            http_client=client,
            milestone_store=store,
            now_utc=now,
        )

    assert r1.discord_sent is True and r1.skipped is False
    assert r2.discord_sent is False and r2.skipped is True
    assert r3.discord_sent is True and r3.skipped is False
    assert len(sent) == 2
