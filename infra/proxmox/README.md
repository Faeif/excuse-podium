# Proxmox Worker Setup (`#27 [OPS-04]`)

Outbound-only Python worker (`services/worker`) consuming turn jobs from Redis / Cloud Pub/Sub (zero inbound ports required under `PLAN B`).

## 1. Attach Nightly Auto-Stop (FinOps Layer 1 — 22:00 ICT)

```bash
gcloud compute instances add-resource-policies <proxmox-vm-name> \
  --project=<project-id> \
  --zone=asia-southeast1-b \
  --resource-policies=proxmox-nightly-stop
```

## 2. Option A — K3s + HPA (Primary)

```bash
kubectl create secret generic ep-worker-secrets --from-env-file=.env.worker
# Replace REPLACE_PROJECT_ID in infra/k3s/worker-deployment.yaml first
kubectl apply -f infra/k3s/worker-deployment.yaml -f infra/k3s/worker-hpa.yaml
kubectl get pods,hpa
```

## 3. Option B — Docker Compose Fallback (Dec 27 Gate)

```bash
docker compose -f infra/proxmox/docker-compose.worker.yml up -d
docker compose -f infra/proxmox/docker-compose.worker.yml ps
```

> Note: `worker.fsm_ticker.run_ticker_loop()` is currently a library helper without a CLI entrypoint; wire a dedicated script before deploying it as a separate replica.
