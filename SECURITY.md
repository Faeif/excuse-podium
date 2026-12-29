# Security Policy

## Supported Deployment

| Environment    | Branch / Tag       | Live URL                                     | Security Status                 |
| :------------- | :----------------- | :------------------------------------------- | :------------------------------ |
| **Production** | `main` (`v1.3.1+`) | `https://ep-web-766whykjgq-as.a.run.app`     | Actively monitored              |
| **Staging**    | `dev`              | `https://ep-web-stg-766whykjgq-as.a.run.app` | Test billing / isolated secrets |

---

## Security Architecture Highlights (`v1.3.1`)

- **5-Layer Public Input Defense:** Edge HMAC + distributed Redis rate limits → Nonce XML prompt-injection guard (`NFKC` + 600-char cap) → deterministic score clamping `[-30, +30]` (zero LLM tool execution) → PG moderation filter + host mute controls → GCS 24-hour Lifecycle TTL (`soft_delete = 0` on `audio-clips` for PDPA compliance).
- **Database Tenant Isolation:** CI gate enforces PostgreSQL `FORCE ROW LEVEL SECURITY` across all 26 SQL migrations.
- **Least-Privilege IAM (6 Service Accounts):** Dedicated service accounts (`sa-ep-api`, `sa-ep-web`, `sa-ep-worker`, `sa-ep-ops-fn`, `sa-ep-backup`, `sa-ep-cloudbuild`).
  - `ep-worker-http` enforces **Private OIDC authentication** (`HTTP 403` to unauthenticated traffic).
  - `sa-ep-backup` has **append-only (`roles/storage.objectCreator`)** access on `db-snapshots` — cannot overwrite or delete prior backups.
- **Supply Chain & Secret Hygiene:** Alpine non-root multi-stage containers (`Trivy 0 Critical / 0 High`), `gitleaks` pre-commit scanning (`0` leaks across git history), and isolated GCP Secret Manager versions for Staging vs Production.

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

1. Use **GitHub Private Vulnerability Reporting** under the **Security** tab of this repository (or contact `@Faeif` directly).
2. Include reproduction steps, affected endpoint or component, and potential impact.
3. Valid reports will be acknowledged within 48 hours and remediated via a private fix before disclosure.
