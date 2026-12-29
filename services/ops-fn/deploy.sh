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

validate_token() {
  local name="$1"
  local val="$2"
  if [[ ! "${val}" =~ ^[a-zA-Z0-9._-]+$ ]]; then
    echo "invalid ${name}: ${val} (must not contain spaces or commas)" >&2
    exit 1
  fi
}

validate_token "GCP_PROJECT" "${GCP_PROJECT}"
validate_token "GCP_REGION" "${GCP_REGION}"
validate_token "GCP_ZONE" "${GCP_ZONE}"
validate_token "PROXMOX_VM" "${PROXMOX_VM}"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BUILD_REV="${BUILD_REV:-$(git -C "${SCRIPT_DIR}" rev-parse --short HEAD 2>/dev/null || echo dev)}"
SA_EMAIL="sa-ep-ops-fn@${GCP_PROJECT}.iam.gserviceaccount.com"

run_cmd() {
  if [ "$DRY_RUN" = 1 ]; then
    printf '[dry-run]'
    printf ' %q' "$@"
    printf '\n'
  else
    "$@"
  fi
}

run_cmd gcloud functions deploy ep-ops-billing-alert \
  --gen2 \
  --runtime=python312 \
  --project="${GCP_PROJECT}" \
  --region="${GCP_REGION}" \
  --source="${SCRIPT_DIR}" \
  --entry-point=billing_alert \
  --trigger-topic=billing-alerts \
  --trigger-service-account="${SA_EMAIL}" \
  --service-account="${SA_EMAIL}" \
  --ingress-settings=internal-only \
  --no-allow-unauthenticated \
  --min-instances=0 \
  --max-instances=2 \
  --memory=512Mi \
  --timeout=120s \
  --set-build-env-vars="BUILD_REV=${BUILD_REV}" \
  --set-env-vars="GCP_PROJECT_ID=${GCP_PROJECT},GCP_ZONE=${GCP_ZONE},PROXMOX_VM=${PROXMOX_VM},BILLING_STATE_BUCKET=${GCP_PROJECT}-story-voices" \
  --set-secrets="DISCORD_WEBHOOK_URL=DISCORD_WEBHOOK_URL:latest,DISCORD_WEBHOOK_CRITICAL=DISCORD_WEBHOOK_CRITICAL:latest,DISCORD_WEBHOOK_OPS=DISCORD_WEBHOOK_OPS:latest,DISCORD_WEBHOOK_MOD=DISCORD_WEBHOOK_MOD:latest"

run_cmd gcloud functions deploy ep-ops-game-ended \
  --gen2 \
  --runtime=python312 \
  --project="${GCP_PROJECT}" \
  --region="${GCP_REGION}" \
  --source="${SCRIPT_DIR}" \
  --entry-point=game_ended \
  --trigger-topic=game-ended \
  --trigger-service-account="${SA_EMAIL}" \
  --service-account="${SA_EMAIL}" \
  --ingress-settings=internal-only \
  --no-allow-unauthenticated \
  --min-instances=0 \
  --max-instances=2 \
  --memory=256Mi \
  --timeout=60s \
  --set-build-env-vars="BUILD_REV=${BUILD_REV}" \
  --set-secrets="DISCORD_WEBHOOK_URL=DISCORD_WEBHOOK_URL:latest,DISCORD_WEBHOOK_CRITICAL=DISCORD_WEBHOOK_CRITICAL:latest,DISCORD_WEBHOOK_OPS=DISCORD_WEBHOOK_OPS:latest,DISCORD_WEBHOOK_MOD=DISCORD_WEBHOOK_MOD:latest"
