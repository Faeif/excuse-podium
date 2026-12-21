#!/usr/bin/env bash
set -euo pipefail

DRY_RUN=0
if [ "${1:-}" = "--dry-run" ]; then
  DRY_RUN=1
fi

: "${GCP_PROJECT:?Set GCP_PROJECT=<project-id>}"
GCP_REGION="${GCP_REGION:-asia-southeast1}"
GCP_ZONE="${GCP_ZONE:-asia-southeast1-b}"
PROXMOX_VM="${PROXMOX_VM:-my-proxmox-host}"
SA_EMAIL="sa-ep-ops-fn@${GCP_PROJECT}.iam.gserviceaccount.com"

run_cmd() {
  if [ "$DRY_RUN" = 1 ]; then
    printf '[dry-run] %s\n' "$*"
  else
    "$@"
  fi
}

run_cmd gcloud functions deploy ep-ops-billing-alert \
  --gen2 \
  --runtime=python312 \
  --project="${GCP_PROJECT}" \
  --region="${GCP_REGION}" \
  --source=services/ops-fn \
  --entry-point=billing_alert \
  --trigger-topic=billing-alerts \
  --service-account="${SA_EMAIL}" \
  --memory=256Mi \
  --max-instances=2 \
  --set-env-vars="GCP_PROJECT_ID=${GCP_PROJECT},GCP_ZONE=${GCP_ZONE},PROXMOX_VM=${PROXMOX_VM}" \
  --set-secrets="DISCORD_WEBHOOK_URL=DISCORD_WEBHOOK_URL:latest"

run_cmd gcloud functions deploy ep-ops-game-ended \
  --gen2 \
  --runtime=python312 \
  --project="${GCP_PROJECT}" \
  --region="${GCP_REGION}" \
  --source=services/ops-fn \
  --entry-point=game_ended \
  --trigger-topic=game-ended \
  --service-account="${SA_EMAIL}" \
  --memory=256Mi \
  --max-instances=2 \
  --set-secrets="DISCORD_WEBHOOK_URL=DISCORD_WEBHOOK_URL:latest"
