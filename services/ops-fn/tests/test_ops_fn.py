import base64
import json

import httpx
import pytest
from pydantic import ValidationError

from ops_fn.handler import handle_billing_alert, handle_game_ended


def encode(obj: dict[str, object]) -> str:
    return base64.b64encode(json.dumps(obj).encode("utf-8")).decode("ascii")


def test_billing_alert_below_100_notifies_discord_without_stopping_vm() -> None:
    stopped = []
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
    res = handle_billing_alert(
        data,
        discord_webhook_url="https://discord.example/webhook",
        stop_vm=lambda: stopped.append(True),
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    assert res.percent_used == 50.0
    assert res.vm_stopped is False
    assert res.discord_sent is True
    assert stopped == []
    assert "FinOps Budget Alert" in str(sent_payloads[0]["content"])


def test_billing_alert_at_100_triggers_kill_switch_and_red_discord_alert() -> None:
    stopped = []
    sent_payloads: list[dict[str, object]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent_payloads.append(json.loads(req.content.decode()))
        return httpx.Response(204)

    data = encode(
        {
            "budgetDisplayName": "sda-excuse-podium-30usd-cap",
            "costAmount": 30.5,
            "budgetAmount": 30.0,
            "currencyCode": "USD",
            "alertThresholdExceeded": 1.0,
        }
    )
    res = handle_billing_alert(
        data,
        discord_webhook_url="https://discord.example/webhook",
        stop_vm=lambda: stopped.append(True),
        vm_name="my-proxmox-host",
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    assert res.vm_stopped is True
    assert stopped == [True]
    assert "KILL-SWITCH TRIGGERED" in str(sent_payloads[0]["content"])
    assert "my-proxmox-host" in str(sent_payloads[0]["content"])


def test_game_ended_posts_summary_and_rejects_invalid_payload() -> None:
    sent: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        sent.append(str(json.loads(req.content.decode())["content"]))
        return httpx.Response(204)

    ok = handle_game_ended(
        encode(
            {
                "room_code": "R301",
                "stage_id": "classroom-r301",
                "winner_name": "มิน",
                "winner_score": 8.7,
                "player_count": 24,
                "estimated_cost_usd": 0.0123,
            }
        ),
        discord_webhook_url="https://discord.example/webhook",
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    assert ok is True
    assert "R301" in sent[0] and "8.7/10" in sent[0]

    with pytest.raises(ValidationError):
        handle_game_ended(encode({"room_code": "X"}), discord_webhook_url=None)
