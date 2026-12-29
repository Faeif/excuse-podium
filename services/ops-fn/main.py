"""Cloud Functions Gen 2 entrypoints for Pub/Sub triggers (billing, ops, moderation, digest)."""

import os
import sys
from pathlib import Path

_SRC_DIR = str(Path(__file__).resolve().parent / "src")
if _SRC_DIR not in sys.path:
    sys.path.insert(0, _SRC_DIR)

import functions_framework  # noqa: E402
from cloudevents.http import CloudEvent  # noqa: E402

from ops_fn.handler import (  # noqa: E402
    AlertDedupeCache,
    GcsBillingMilestoneStore,
    handle_billing_alert,
    handle_daily_digest,
    handle_game_ended,
    handle_moderation_alert,
    handle_ops_alert,
)

_DEDUPE_CACHE = AlertDedupeCache()
_BILLING_STORE = (
    GcsBillingMilestoneStore(os.environ["BILLING_STATE_BUCKET"])
    if os.environ.get("BILLING_STATE_BUCKET")
    else None
)


def _stop_proxmox_vm() -> None:
    # Lazy-import google-cloud-compute (~180 MiB protobuf graph) only on 100% budget breach
    # so game_ended and sub-100% alerts stay well under the 256 MiB cold-start ceiling.
    from google.cloud import compute_v1

    project = os.environ["GCP_PROJECT_ID"]
    zone = os.environ.get("GCP_ZONE", "asia-southeast1-b")
    instance = os.environ.get("PROXMOX_VM", "my-proxmox-host")
    client = compute_v1.InstancesClient()
    operation = client.stop(project=project, zone=zone, instance=instance)
    operation.result(timeout=60)


@functions_framework.cloud_event
def billing_alert(cloud_event: CloudEvent) -> None:
    encoded = cloud_event.data["message"]["data"]
    webhook = os.environ.get("DISCORD_WEBHOOK_CRITICAL") or os.environ.get("DISCORD_WEBHOOK_URL")
    handle_billing_alert(
        encoded,
        discord_webhook_url=webhook,
        stop_vm=_stop_proxmox_vm,
        vm_name=os.environ.get("PROXMOX_VM", "my-proxmox-host"),
        milestone_store=_BILLING_STORE,
    )


@functions_framework.cloud_event
def game_ended(cloud_event: CloudEvent) -> None:
    encoded = cloud_event.data["message"]["data"]
    handle_game_ended(
        encoded,
        discord_webhook_url=os.environ.get("DISCORD_WEBHOOK_URL"),
    )


@functions_framework.cloud_event
def ops_alert(cloud_event: CloudEvent) -> None:
    encoded = cloud_event.data["message"]["data"]
    handle_ops_alert(
        encoded,
        critical_webhook_url=os.environ.get("DISCORD_WEBHOOK_CRITICAL")
        or os.environ.get("DISCORD_WEBHOOK_URL"),
        ops_webhook_url=os.environ.get("DISCORD_WEBHOOK_OPS")
        or os.environ.get("DISCORD_WEBHOOK_URL"),
        dedupe=_DEDUPE_CACHE,
    )


@functions_framework.cloud_event
def moderation_alert(cloud_event: CloudEvent) -> None:
    encoded = cloud_event.data["message"]["data"]
    handle_moderation_alert(
        encoded,
        mod_webhook_url=os.environ.get("DISCORD_WEBHOOK_MOD")
        or os.environ.get("DISCORD_WEBHOOK_URL"),
    )


@functions_framework.cloud_event
def daily_digest(cloud_event: CloudEvent) -> None:
    encoded = cloud_event.data["message"]["data"]
    handle_daily_digest(
        encoded,
        ops_webhook_url=os.environ.get("DISCORD_WEBHOOK_OPS")
        or os.environ.get("DISCORD_WEBHOOK_URL"),
    )
