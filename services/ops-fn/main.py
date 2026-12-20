"""Cloud Functions Gen 2 entrypoints for Pub/Sub triggers (`billing-alerts` & `game-ended`)."""

import os

import functions_framework
from cloudevents.http import CloudEvent
from google.cloud import compute_v1

from ops_fn.handler import handle_billing_alert, handle_game_ended


def _stop_proxmox_vm() -> None:
    project = os.environ["GCP_PROJECT_ID"]
    zone = os.environ.get("GCP_ZONE", "asia-southeast1-b")
    instance = os.environ.get("PROXMOX_VM", "my-proxmox-host")
    client = compute_v1.InstancesClient()
    operation = client.stop(project=project, zone=zone, instance=instance)
    operation.result(timeout=60)


@functions_framework.cloud_event
def billing_alert(cloud_event: CloudEvent) -> None:
    encoded = cloud_event.data["message"]["data"]
    handle_billing_alert(
        encoded,
        discord_webhook_url=os.environ.get("DISCORD_WEBHOOK_URL"),
        stop_vm=_stop_proxmox_vm,
        vm_name=os.environ.get("PROXMOX_VM", "my-proxmox-host"),
    )


@functions_framework.cloud_event
def game_ended(cloud_event: CloudEvent) -> None:
    encoded = cloud_event.data["message"]["data"]
    handle_game_ended(
        encoded,
        discord_webhook_url=os.environ.get("DISCORD_WEBHOOK_URL"),
    )
