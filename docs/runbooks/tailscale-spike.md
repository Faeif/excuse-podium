# OPS-01 Runbook — Tailscale Userspace Sidecar Spike (Cloud Run ↔ Proxmox/Local PG + Redis)

> **Issue:** `#16 [OPS-01]` · **Roadmap:** `C1` · **Decision Gate:** **2026-12-22 23:59 ICT**  
> **GCP Project:** `excuse-podium-sda-240229` (`asia-southeast1`)  
> **Artifacts:** `services/api/Dockerfile`, `infra/tailscale/*`, `infra/cloudrun/*`  
> **Decision (recorded 2026-12-21):** **`PLAN B` — Neon Postgres 16 + Upstash Redis Singapore Free Tier (`$0`) for Cloud Run API; keep Proxmox K3s / Docker strictly for outbound-only Redis-pull Python Worker**

## 1. Decision Gate Criteria

- **GO (Hybrid Cloud Run → Tailscale → Proxmox):**
  - 20/20 consecutive `GET /readyz` calls return HTTP `200` with `"postgres":{"ok":true}` and `"redis":{"ok":true}`.
  - Warm p95 `postgres.rttMs` and `redis.rttMs` are both **`<= 150ms`**.
  - Zero secrets committed in git (`gitleaks` clean).
- **PLAN B (Neon Postgres + Upstash Redis Free Tier `$0`):**
  - If the sidecar fails to stabilize or p95 RTT exceeds `150ms` by **2026-12-22 23:59 ICT**, switch `DATABASE_URL` and `REDIS_URL` to Neon + Upstash via Secret Manager (zero code changes) and keep Proxmox K3s strictly for the Pub/Sub-pull worker.

## 2. Architecture

```text
Internet -> Cloud Run Pod (ep-api-tailscale-spike, asia-southeast1)
  ├── Container 1: api (Node 24 slim, non-root, :8080)
  │     ├── DATABASE_URL -> 127.0.0.1:5432
  │     └── REDIS_URL    -> 127.0.0.1:6379
  └── Container 2: tailscale (userspace networking + HTTP proxy :1055 + socat + probe :8081)
        ├── 127.0.0.1:5432 -> PROXY :1055 -> <TARGET_TS_IP>:5432
        ├── 127.0.0.1:6379 -> PROXY :1055 -> <TARGET_TS_IP>:6379
        └── :8081          -> no-data TCP readiness probe (EXEC:/bin/true)
```

`api` depends on `tailscale` via `run.googleapis.com/container-dependencies` so the API container starts only after `tailscale` connects, pre-warms the peer path (`tailscale ping`), and passes its TCP startup probe on port `8081`. Postgres (`5432`) and Redis (`6379`) remain strictly loopback-bound (`127.0.0.1`).

## 3. Build & Push (`linux/amd64`)

```bash
gcloud config set project excuse-podium-sda-240229
gcloud auth configure-docker asia-southeast1-docker.pkg.dev --quiet

docker build --platform linux/amd64 \
  -f services/api/Dockerfile \
  -t asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium/api-spike:latest .

docker build --platform linux/amd64 \
  -f infra/tailscale/Dockerfile \
  -t asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium/tailscale-sidecar:latest \
  infra/tailscale

docker push asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium/api-spike:latest
docker push asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium/tailscale-sidecar:latest
```

## 4. Secrets & Live Deploy (Zero Secrets in Git)

Create the two spike secrets in Secret Manager (never commit values):

```bash
# Tailscale reusable + ephemeral auth key (https://login.tailscale.com/admin/settings/keys)
gcloud secrets create TAILSCALE_AUTHKEY --replication-policy=automatic
printf '%s' "$TS_AUTHKEY" | gcloud secrets versions add TAILSCALE_AUTHKEY --data-file=-

# Target Postgres DSN pointing to 127.0.0.1:5432 (forwarded by sidecar)
gcloud secrets create SPIKE_DATABASE_URL --replication-policy=automatic
printf '%s' "postgres://ep:<password>@127.0.0.1:5432/excuse_podium" \
  | gcloud secrets versions add SPIKE_DATABASE_URL --data-file=-

# Grant sa-ep-api accessor permission
for s in TAILSCALE_AUTHKEY SPIKE_DATABASE_URL; do
  gcloud secrets add-iam-policy-binding "$s" \
    --member="serviceAccount:sa-ep-api@excuse-podium-sda-240229.iam.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor"
done
```

> **IAM Note:** `gcloud run services replace` calls `cloudresourcemanager.googleapis.com` and fails with `USER_PROJECT_DENIED` unless the caller holds `roles/serviceusage.serviceUsageConsumer`. Using `gcloud run deploy` with multi-container flags works directly with `infra_admin`'s `roles/run.admin`:

```bash
gcloud run deploy ep-api-tailscale-spike \
  --project=excuse-podium-sda-240229 \
  --region=asia-southeast1 \
  --service-account=sa-ep-api@excuse-podium-sda-240229.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --no-cpu-throttling \
  --min-instances=0 \
  --max-instances=2 \
  --concurrency=250 \
  --timeout=3600 \
  --cpu-boost \
  --container=api \
    --image=asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium/api-spike:latest \
    --port=8080 \
    --cpu=1 \
    --memory=512Mi \
    --depends-on=tailscale \
    --set-env-vars="NODE_ENV=production,APP_ORIGIN=https://ep-api-tailscale-spike.invalid,BETTER_AUTH_URL=https://ep-api-tailscale-spike.invalid,REDIS_URL=redis://127.0.0.1:6379,LLM_MODE=mock,VOICE_MODE=mock" \
    --set-secrets="DATABASE_URL=SPIKE_DATABASE_URL:latest,BETTER_AUTH_SECRET=BETTER_AUTH_SECRET:latest,ROOM_TOKEN_SECRET=ROOM_TOKEN_SECRET:latest" \
  --container=tailscale \
    --image=asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium/tailscale-sidecar:latest \
    --cpu=0.5 \
    --memory=256Mi \
    --set-env-vars="TARGET_TS_IP=<100.x.y.z>,TAILSCALE_HOSTNAME=ep-cloudrun-spike" \
    --set-secrets="TAILSCALE_AUTHKEY=TAILSCALE_AUTHKEY:latest" \
    --startup-probe="tcpSocket.port=8081,initialDelaySeconds=2,periodSeconds=2,failureThreshold=20"
```

Run the 20× benchmark:

```bash
URL=$(gcloud run services describe ep-api-tailscale-spike --region=asia-southeast1 --format='value(status.url)')
./infra/cloudrun/bench-readyz.sh "$URL" 20
```

## 5. Phase 1 — Local Docker Verification (Completed 2026-12-21)

- **GCP Live Audit:** `excuse-podium-sda-240229` currently has **0 GCE VMs** and Artifact Registry repo `asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium` live. `BETTER_AUTH_SECRET` and `ROOM_TOKEN_SECRET` have enabled version `1`; `TAILSCALE_AUTHKEY` and `SPIKE_DATABASE_URL` were provisioned directly in Secret Manager (zero secrets in git).
- **Image Build & Smoke Test (`linux/amd64` on OrbStack):**
  - `api-spike`: booted non-root on `:8080`, connected to `compose.yaml` Postgres 16 + Redis 7 (`GET /healthz` → HTTP `200`, `GET /readyz` → HTTP `200` with `postgres: { ok: true, rttMs: 4 }`, `redis: { ok: true, rttMs: 2 }`).
  - `tailscale-sidecar`: verified `tailscaled 1.104.7` (`go1.27.4`) and `socat 1.8.1.3` with dedicated `:8081` readiness probe and `tailscale ping` peer pre-warm.
- **Artifact Registry Push Digests (`asia-southeast1-docker.pkg.dev/excuse-podium-sda-240229/excuse-podium`):**
  - `api-spike:latest` → `sha256:340dc65d9696ecd906401f31dad1c59998220cd6b0ee2eac567c8af0ebb0e34e`
  - `tailscale-sidecar:latest` → `sha256:6531b33eb5278625423da7eea4e1af4774dd5d52e6829850369f2575509f7ae5`

## 6. Phase 2 — Live Cloud Run 20× `/readyz` Benchmark (Completed 2026-12-21)

- **Live Spike URL:** `https://ep-api-tailscale-spike-<PROJECT_NUMBER>.asia-southeast1.run.app` (redacted; temporary spike service scheduled for teardown)
- **Topology:** Cloud Run (`asia-southeast1`) ↔ Tailscale userspace sidecar (`100.x.y.z`) ↔ macOS OrbStack Postgres 16 + Redis 7 (`100.x.y.w`, direct IPv6 `tailscale ping = 79ms`)

### Trial 1 — `ep-api-tailscale-spike-00002-mvb` (Default request-based CPU throttling)

- **Success:** `0/20` (HTTP `503` — `postgres.ok: true`, `redis.ok: false`)
- **Run 1:** `total=334ms`, `pg=83ms`, `redis=1ms`

| Metric | Min (ms) | Avg (ms) | p95 (ms) | Max (ms) |
| :--- | :---: | :---: | :---: | :---: |
| Total HTTP `/readyz` | 280 | 327 | 409 | 429 |
| Postgres `rttMs` | 61 | 73 | 83 | 85 |
| Redis `rttMs` | 1 | 1 | 1 | 1 |

### Trial 2 — `ep-api-tailscale-spike-00003-ps2` (`--no-cpu-throttling` + peer pre-warm)

- **Success:** `0/20` (HTTP `503` — `postgres.ok: true`, `redis.ok: false`)
- **Run 1:** `total=296ms`, `pg=73ms`, `redis=1ms`
- **Sample response:** `{"ok":false,"postgres":{"ok":true,"rttMs":81},"redis":{"ok":false,"rttMs":3},"llmMode":"mock","voiceMode":"mock","flags":{"playModes":["party"],"liveMode":"off","createMode":"off"},"googleAuthEnabled":false}`

| Metric | Min (ms) | Avg (ms) | p95 (ms) | Max (ms) |
| :--- | :---: | :---: | :---: | :---: |
| Total HTTP `/readyz` | 285 | 458 | 978 | 1181 |
| Postgres `rttMs` | 60 | 84 | 103 | 227 |
| Redis `rttMs` | 1 | 1 | 1 | 2 |

### Root-Cause Evidence (Cloud Run logs + local `redis-cli CLIENT LIST`)

1. **Cloud Run gVisor startup probe target:** Initial revision `00001-ngn` failed TCP startup probe on loopback-bound `:6379` even though `tailscale sidecar ready` logged in `3.3s`. Adding a dedicated no-data readiness listener on `:8081` (while keeping PG/Redis bound strictly to `127.0.0.1`) fixed startup probes (`STARTUP TCP probe succeeded after 2 attempts`).
2. **Tailscale gVisor rebinding & MTU asymmetry:** Under Cloud Run gVisor, `tailscaled` repeatedly logged `magicsock: last netcheck reported send error. Rebinding.` every ~22s plus `netstack: decrementing connsInFlightByClient...` over the direct IPv6 path (`mtu=1360`). Host-side `tailscale status` showed heavy retransmission asymmetry (`tx 391432 / rx 42808`).
3. **Why Postgres passed (`20/20`) while Redis failed (`0/20`):**
   - `pg` `SELECT 1` responses (`< 200 bytes`, single packet) cleared consistently at `p95 = 83–103ms`.
   - `ioredis@6.2.0` **did connect** over Tailscale (`CLIENT LIST` showed `id=682`, `id=903`, `id=939` all reaching `cmd=info resp=3 lib-name=ioredis lib-ver=6.2.0`).
   - However, Redis `INFO` is **`5,726 bytes`** (multi-packet burst). `createRedisSubscriberClient` (no `commandTimeout`) eventually sat open, whereas `createRedisClient` (`commandTimeout: 3_000`, `enableOfflineQueue: false`) repeatedly hit `Command timed out` on `INFO`, triggering `Stream isn't writeable and enableOfflineQueue options is false` on every `/readyz` call. Because real room snapshots and SSE bursts are also multi-KB, relying on this tunnel for live Redis is unsafe for the R301 demo.

### Final Decision (2026-12-21 — Ahead of Dec 22 23:59 ICT Gate)

**Verdict: `PLAN B` (`Neon Postgres 16 + Upstash Redis Singapore Free Tier $0` for Cloud Run API)**

- Switch Cloud Run API datastores via env vars only (zero code changes):
  - **`DATABASE_URL`** (pooled) / **`DATABASE_URL_UNPOOLED`** (migrations) → **Neon Postgres 16** (already in use for billing/DM features).
  - **`REDIS_URL`** → **Upstash Redis Singapore** (`rediss://...`, eviction OFF, `$0` Free Tier).
- Keep **Proxmox K3s / Docker** strictly for the outbound-only **Redis-pull Python Worker** (zero inbound ports, zero Cloud Run sidecars), preserving the hybrid Proxmox + GCP architecture per `ADR-002`.
- Keep `infra/tailscale/` and `infra/cloudrun/` in the repo as reproducible spike evidence.

### FinOps Hygiene & Teardown

`ep-api-tailscale-spike` is deployed with `minScale: "0"` (zero idle compute cost). Delete the temporary spike service after PR review:

```bash
gcloud run services delete ep-api-tailscale-spike \
  --region=asia-southeast1 \
  --project=excuse-podium-sda-240229 \
  --quiet
```
