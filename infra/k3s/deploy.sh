#!/usr/bin/env bash
# Deploy Excuse Podium Python Worker to any K3s / Kubernetes cluster (OrbStack, GCE K3s, or Bare-Metal Proxmox).
# Usage: infra/k3s/deploy.sh --image <IMAGE> --autoscaler <keda|hpa> [--namespace default]
set -euo pipefail

IMAGE=""
AUTOSCALER="keda"
NAMESPACE="default"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --image) IMAGE="$2"; shift 2 ;;
    --autoscaler) AUTOSCALER="$2"; shift 2 ;;
    --namespace) NAMESPACE="$2"; shift 2 ;;
    *) echo "Unknown arg: $1" >&2; exit 1 ;;
  esac
done

if [[ -z "${IMAGE}" ]]; then
  echo "ERROR: --image is required (e.g. asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium/worker:stg)" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Apply Deployment with parameterized image (never manually edit REPLACE_* placeholders)
sed "s|asia-southeast1-docker.pkg.dev/REPLACE_PROJECT_ID/excuse-podium/worker:REPLACE_TAG|${IMAGE}|g" \
  "${SCRIPT_DIR}/worker-deployment.yaml" | kubectl -n "${NAMESPACE}" apply -f -

if [[ "${AUTOSCALER}" == "keda" ]]; then
  kubectl -n "${NAMESPACE}" delete hpa ep-worker-hpa --ignore-not-found >/dev/null 2>&1 || true
  kubectl -n "${NAMESPACE}" apply -f "${SCRIPT_DIR}/worker-keda.yaml"
elif [[ "${AUTOSCALER}" == "hpa" ]]; then
  kubectl -n "${NAMESPACE}" delete scaledobject ep-worker-keda --ignore-not-found >/dev/null 2>&1 || true
  kubectl -n "${NAMESPACE}" apply -f "${SCRIPT_DIR}/worker-hpa.yaml"
else
  echo "ERROR: --autoscaler must be keda or hpa" >&2
  exit 1
fi

kubectl -n "${NAMESPACE}" rollout status deployment/ep-worker --timeout=120s
kubectl -n "${NAMESPACE}" get pods,hpa -l app=ep-worker
