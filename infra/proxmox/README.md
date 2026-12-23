# Proxmox Worker Setup (`#27 [OPS-04]`)

Outbound-only Python worker (`services/worker`) consuming turn jobs from Redis (`ep:turns:queue`) with zero inbound ports required under `PLAN B`.

## 1. Attach Nightly Auto-Stop (FinOps Layer 1 — 22:00 ICT)

```bash
gcloud compute instances add-resource-policies <proxmox-vm-name> \
  --project=<project-id> \
  --zone=asia-southeast1-b \
  --resource-policies=proxmox-nightly-stop
```

## 2. Option A — K3s + HPA (Primary)

```bash
# Create Artifact Registry pull secret (using sa-ep-worker JSON key or short-lived access token)
kubectl create secret docker-registry ar-registry-key \
  --docker-server=asia-southeast1-docker.pkg.dev \
  --docker-username=_json_key \
  --docker-password="$(cat /path/to/sa-ep-worker-key.json)"

kubectl create secret generic ep-worker-secrets --from-env-file=.env.worker
# Replace REPLACE_PROJECT_ID and REPLACE_TAG in infra/k3s/worker-deployment.yaml first
kubectl apply -f infra/k3s/worker-deployment.yaml -f infra/k3s/worker-hpa.yaml
kubectl get pods,hpa
```

> Note: `worker-hpa.yaml` scales on CPU utilization (`70%`), which works well under CPU-bound mock/scoring load; for I/O-bound live LLM traffic spikes, consider scaling on Redis queue depth (`ep:turns:queue` via KEDA) in production.

## 3. Option B — Docker Compose Fallback (Dec 27 Gate)

```bash
# Expects .env.worker at repo root (override via ENV_FILE=/path/to/.env.worker)
docker compose -f infra/proxmox/docker-compose.worker.yml up -d
docker compose -f infra/proxmox/docker-compose.worker.yml ps
```

> Note: `ep-worker` also runs the game clock that moves every room to its next phase. Rooms freeze when no worker is up, so keep at least one replica running during a game. Several replicas are safe: each phase change takes a Redis lock.
