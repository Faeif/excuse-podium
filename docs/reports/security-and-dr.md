# Security & Disaster Recovery Verification Report

- **Date (UTC):** `2026-12-22T14:37:29Z`
- **Project:** Excuse Podium (`240-229 Software Defined Architecture`, GCP `excuse-podium-sda-240229`, `asia-southeast1`)
- **Scope:** Container Image Vulnerability Scan (Trivy `HIGH,CRITICAL`), Strict HTTP Security / CSP Headers, and PostgreSQL Backup & Restore Drill with Row-Level Security (RLS) Verification.

---

## 1. Trivy Container Image Scan (Before vs After Hardening)

All three runtime container images were built locally with Docker BuildKit and scanned with `aquasec/trivy:latest image --scanners vuln --severity HIGH,CRITICAL`.

### Hardening Actions Applied
1. **`services/api/Dockerfile`:** Migrated runtime from `node:24-bookworm-slim` (Debian 12.15) to `node:24-alpine` (Alpine 3.25.1), applied `apk upgrade --no-cache`, and stripped unused `npm`/`corepack` CLIs from the runtime image (eliminating bundled `tar` CVEs while keeping `node` + `tsx` runtime intact under non-root `USER node`).
2. **`apps/web/Dockerfile`:** Upgraded runtime from `nginxinc/nginx-unprivileged:1.27-alpine` (Alpine 3.21.3) to `nginxinc/nginx-unprivileged:alpine` (Alpine 3.24.2) with `apk upgrade --no-cache`, keeping non-root `USER 101`.
3. **`services/worker/Dockerfile`:** Migrated builder & runtime from Debian 12 (`python:3.12-slim-bookworm`) to `python:3.12-alpine` (Alpine 3.25.1) with `apk upgrade --no-cache`, stripped runtime `pip`, and retained non-root `USER worker` (`uid=10001`).

### Scan Summary

| Image | Before Hardening (`HIGH` / `CRITICAL`) | After Hardening (`HIGH` / `CRITICAL`) | Base OS (Hardened) | Status |
|---|---:|---:|---|---|
| `ep-api` | 34 HIGH, 1 CRITICAL (35 total) | **0 HIGH, 0 CRITICAL** | Alpine 3.25.1 | **PASS** |
| `ep-web` | 75 HIGH, 3 CRITICAL (78 total) | **0 HIGH, 0 CRITICAL** | Alpine 3.24.2 | **PASS** |
| `ep-worker` | 83 HIGH, 2 CRITICAL (85 total) | **0 HIGH, 0 CRITICAL** | Alpine 3.25.1 | **PASS** |
| **Total** | **198** | **0** | Non-root across all 3 | **PASS** |

### Raw Trivy Output (Hardened Images)
```text
=== TRIVY ep-api:hardened ===
Report Summary
│ ep-api:hardened (alpine 3.25.1)                                                  │  alpine  │        0        │
- '0': Clean (no security findings detected)

=== TRIVY ep-web:hardened ===
Report Summary
│ ep-web:hardened (alpine 3.24.2) │ alpine │        0        │
- '0': Clean (no security findings detected)

=== TRIVY ep-worker:hardened ===
Report Summary
│ ep-worker:hardened (alpine 3.25.1)                                               │   alpine   │        0        │
- '0': Clean (no security findings detected)
```

---

## 2. Strict CSP & Security Headers Verification

Verified directly against the running `ep-web` Nginx container (`curl -sI http://127.0.0.1:18080/`):

```http
HTTP/1.1 200 OK
Server: nginx/1.27.5
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
X-Frame-Options: DENY
Permissions-Policy: microphone=(self)
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://storage.googleapis.com https://lh3.googleusercontent.com; media-src 'self' blob: https://storage.googleapis.com; connect-src 'self' https://storage.googleapis.com wss://*.soniox.com https://*.soniox.com wss://*.livekit.cloud https://*.livekit.cloud; frame-ancestors 'none'
```

- `connect-src` restricts external origins strictly to GCS (`storage.googleapis.com`), Soniox (`*.soniox.com`), and LiveKit (`*.livekit.cloud`, both `https://` ICE/region discovery and `wss://` signaling).
- `img-src` allows Google OAuth profile avatars (`lh3.googleusercontent.com`) and GCS assets without opening wildcards.
- `frame-ancestors 'none'` + `X-Frame-Options: DENY` block clickjacking on both web and API surfaces.

---

## 3. PostgreSQL Backup & Restore Drill (RLS Integrity Proof)

Executed automated drill script `infra/backup/pg-backup-restore.sh` (`pg_dump -Fc` -> isolated clean database -> `pg_restore --exit-on-error` -> table & RLS verification -> ephemeral cleanup):

```text
[DR] 1/5 Dumping database 'excuse_podium' from container 'excuse-podium-postgres-1'...
[DR] Dump created: /tmp/ep-pg-backups/excuse_podium_20261222T142300Z.dump (34893 bytes)
[DR] 2/5 Creating clean restore target database 'ep_dr_drill_1797949380'...
CREATE DATABASE
[DR] 3/5 Restoring dump into 'ep_dr_drill_1797949380'...
[DR] 4/5 Verifying restored schema tables, row counts, and RLS policies...
    table_name     | row_count
-------------------+-----------
 account           |         0
 cloned_voices     |         0
 dm_messages       |         0
 ending_unlocks    |         0
 match_players     |         0
 matches           |         0
 promo_codes       |         3
 promo_redemptions |         0
 schema_migrations |         2
 session           |         0
 user              |         0
 verification      |         1
 wallet_accounts   |         0
 wallet_ledger     |         0
(14 rows)

    table_name     | rls_enabled | rls_forced
-------------------+-------------+------------
 account           | f           | f
 cloned_voices     | t           | t
 dm_messages       | t           | t
 ending_unlocks    | t           | t
 match_players     | t           | t
 matches           | t           | t
 promo_codes       | f           | f
 promo_redemptions | t           | t
 schema_migrations | f           | f
 session           | f           | f
 user              | f           | f
 verification      | f           | f
 wallet_accounts   | t           | t
 wallet_ledger     | t           | t
(14 rows)

[DR] 5/5 Backup & restore verification PASSED cleanly.
```

- All **14 schema tables** (Better Auth + Game Results + Billing/Wallet + Voice Cloning) restored cleanly with **0 errors**.
- All **8 user-owned tables** (`cloned_voices`, `dm_messages`, `ending_unlocks`, `match_players`, `matches`, `promo_redemptions`, `wallet_accounts`, `wallet_ledger`) retained both `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` post-restore.
- Cloud Neon PostgreSQL production/staging branch was also verified to contain all 14 tables with `001_game_tables.sql` and `002_defense_in_depth_rls.sql` applied via `DATABASE_URL_UNPOOLED`.

---

## 4. Live Cloud Functions Gen 2 Verification & Artifact Registry FinOps Audit (`2026-12-28`)

### 4.1 Cloud Functions Gen 2 (`services/ops-fn`) Live OOM Catch & Lazy-Import Fix
- Deployed both Pub/Sub-triggered Gen 2 functions in `asia-southeast1` under least-privilege `sa-ep-ops-fn` with `DISCORD_WEBHOOK_URL` mounted from Secret Manager:
  - `ep-ops-game-ended` (`game-ended` topic, `256Mi`)
  - `ep-ops-billing-alert` (`billing-alerts` topic, `512Mi`)
- **Production Defect Caught on First Live Run:** Initial live Pub/Sub probes returned HTTP `200`, but Cloud Logging surfaced `Memory limit of 256 MiB exceeded (304 MiB used)` because top-level `from google.cloud import compute_v1` eagerly loaded ~180 MiB of Compute Engine protobuf descriptors even for `game_ended`.
- **Root-Cause Fix & Verified v2 Results:** Moved `compute_v1` to a lazy import inside `_stop_proxmox_vm()`, added regression test `test_entrypoint_does_not_eagerly_import_compute_v1`, and sized `ep-ops-billing-alert` to `512Mi` for kill-switch headroom:

| Function | Revision | Before (v1 Eager Import) | After (v2 Lazy Import) | Speedup & Status |
|---|---|---:|---:|---|
| `ep-ops-game-ended` | `00002-kis` (`256Mi`) | 6.64 s *(304 MiB OOM)* | **1.55 s** *(0 OOM)* | **4.3× faster · HTTP 200** (`msg 23762663918339341`) |
| `ep-ops-billing-alert` | `00002-fup` (`512Mi`) | 9.78 s *(293 MiB OOM)* | **0.73 s** *(0 OOM)* | **13.4× faster · HTTP 200** (`msg 23861245528589374`) |

### 4.2 Artifact Registry FinOps Cleanup & Zero-Downtime Cloud Build CD
- **Root Cause of 14.7 GB Storage Bloat:** GCP Artifact Registry `KEEP` policies only exempt versions from a paired `DELETE` policy. Without an explicit `action = "DELETE"` rule in `infra/terraform/storage_pubsub.tf`, stale builds accumulated across 60+ revisions per service plus legacy `api-spike` and `tailscale-sidecar` packages.
- **Remediation Applied:** Added `delete-stale-images` (`action = "DELETE"`, `older_than = "259200s"`) paired with `keep-recent-images` (`keep_count = 5`) via `terraform apply`, deleted `api-spike` and `tailscale-sidecar`, and pruned ~180 stale digests (leaving only the 3 newest versions per package: `api`, `web`, `worker`).
- **Cloud Build 2nd-Gen Automated CD:** Linked `Faeif/excuse-podium` (`github-faeif`, `asia-southeast1`) and provisioned two Terraform-managed triggers (`ep-cd-staging-dev` with `ignored_files = ["docs/**", "**/*.md", "loadtest/**"]` and tag-gated `ep-cd-production-tag`) backed by a zero-downtime pre-traffic `--no-traffic --tag=canary` JSON smoke gate in `infra/cloudbuild.yaml`.
