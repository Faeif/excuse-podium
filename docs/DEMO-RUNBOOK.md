# Demo Runbook — Room R301 (5 Jan 2026)

> 1-page pre-flight checklist and live emergency fallback playbook for the 10-minute presentation.

## 0. Production Go-Live Checklist (Do NOT Forget Before Cloud Deploy / Demo)

Complete these once Cloud Run (`#27 [OPS-04]`) gets its real HTTPS URL:

1. **Better Auth Production Env (`services/api` on Cloud Run):**
   - Set `NODE_ENV=production` (activates Secure cookies + `trustedProxyHeaders` + GCP LB `trustedProxies` CIDRs).
   - Set `APP_ORIGIN=https://<prod-domain>` and `BETTER_AUTH_URL=https://<prod-domain>` (serve Web + `/api/*` same-origin behind Cloud LB to avoid Safari ITP third-party cookie blocking).
2. **Google Auth Platform (OAuth Client on `excuse-podium-sda-240229`):**
   - Under **Clients** → add `https://<prod-domain>` to **Authorized JavaScript origins** and `https://<prod-domain>/api/auth/callback/google` to **Authorized redirect URIs**.
   - Under **Audience** → click **Publish App** (`In production`) so any host/judge Gmail can sign in (standard `openid email profile` scopes publish immediately without Google review).
3. **GCS Bucket CORS (`infra/terraform/terraform.tfvars`):**
   - Update `app_origin = "https://<prod-domain>"` and run `terraform apply` so Safari/Chrome audio uploads & Range replays work from the prod origin.
4. **GCP Secret Manager + Discord Kill-Switch (`#28 [OPS-05]`):**
   - Populate real secrets via `gcloud secrets versions add` (including `DISCORD_WEBHOOK_URL` for `ops-fn` ฿1,000 budget kill-switch & match summary alerts).
5. **Neon Postgres & Redis Failover:**
   - Run `auth:migrate` and `pnpm db:migrate` using **`DATABASE_URL_UNPOOLED`**; run Cloud Run API using pooled **`DATABASE_URL`**.
   - Primary Redis = Proxmox Redis 7 over Tailscale (`OPS-01`); backup Plan B = **`REDIS_URL_UPSTASH`** (Upstash Singapore, eviction OFF, 2-minute env switch if Tailscale drops).
6. **Security Hygiene:**
   - Turn OFF `chrome://inspect/#remote-debugging` on host laptop after setup.
   - Optional: resolve GitHub account billing if you want remote GitHub Actions runners green alongside `local-ci`.

## 1. T−30 min Before Entering R301

1. **Infra up & warm:**
   - Verify Proxmox VM is running (`Redis`, `PostgreSQL`, `worker` K3s Deployment/Compose).
   - Set Cloud Run `min-instances=1` (prevents 3–8 s Tailscale cold starts during demo) and verify `timeout=3600s`.
   - Confirm production env: `LLM_MODE=gemini`, `VOICE_MODE=soniox`, `PLAY_MODES=party` (only enable `LIVE_MODE=on` / `CREATE_MODE=on` if E2E passed before Jan 3 freeze).
2. **Host laptop prep (use Google Chrome — required for Android WebM Opus replay):**
   - Enable Do Not Disturb / turn off OS notifications and screen sleep.
   - Connect to projector (1280×720 or 1440×900), set browser zoom 100%, full-screen (`F11` / `⌘⌃F`).
   - Connect portable speaker / room audio and verify output volume at 70%.
   - Have a **5G phone hotspot** ready on standby in case university Wi-Fi drops.
   - Confirm backup demo video file (`D3`) is saved locally on desktop.

## 2. T−5 min Pre-Flight Check on Live Projector

1. Open Host app → login → press **`P`** (Host Panel, hidden from audience projection if dual-display) and check the **Pre-Demo Health Strip**:
   - `API↔Redis RTT < 100 ms`
   - `Worker heartbeat < 5 s ago`
   - `LLM: gemini · Voice: soniox`
2. Click **"เปิดเสียง" (`U`)** on Lobby to unlock Web Audio autoplay and hear the test chime.
3. Have **2 pre-arranged volunteers** scan QR and verify names appear in Lobby within 1 s.
4. Keep **1 sample audio clip** pre-tested for emergency skip (`S`).

## 3. Emergency Playbook (If X Breaks Live → Press Y)

| Symptom | Immediate Action |
| :--- | :--- |
| Student mic blocked / LINE in-app browser | Tell student to tap **"พิมพ์แทน"** (text fallback) — same scoring & zero delay |
| Student stays silent / clip upload fails | Host presses **`S`** (load sample clip / skip seat) so the show keeps moving |
| Gemini or Soniox times out (> 5 s) | Automatic stock fallback fires; or Host presses **`F`** (fallback cast reply) |
| Offensive text/speech slips onto screen | Host presses **`M`** (mute TTS/comments) or **`K`** (emergency black screen) |
| Room Wi-Fi collapses completely | Switch Host laptop to **5G hotspot** (or play local backup demo video `D3`) |
| Load test (`make loadtest` 200 VU) | **Always verify `LLM_MODE=mock` & `VOICE_MODE=mock`** before running k6 (0 AI cost) |

## 4. T+10 min After Presentation (FinOps Hygiene)

1. Reset Cloud Run `min-instances=0` (scale-to-zero).
2. Stop Proxmox GCE VM (`make vm-down`) if running on GCP nested virtualization so credits are not drained overnight.
