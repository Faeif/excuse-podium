.PHONY: setup doctor dev check ci e2e audit shots merge deploy deploy-staging staging-worker deploy-prod prod-worker deploy-ops-fn db-snapshot db-snapshot-list vm-up vm-down cost-check loadtest

GCP_PROJECT ?= excuse-podium-sda-240229
GCP_REGION ?= asia-southeast1
GCP_ZONE ?= asia-southeast1-b
PROXMOX_VM ?= my-proxmox-host
MIN_INSTANCES ?= 0
MAX_INSTANCES ?= 8
WEB_MAX_INSTANCES ?= 4
WORKER_INSTANCES ?= 0
PROD_WORKER_POOL ?=
PROD_WORKER_INSTANCES ?= 0
LLM_MODE ?= mock
VOICE_MODE ?= mock
LIVE_MODE ?= off
CREATE_MODE ?= on
PLAY_MODES ?= party
STORY_REVIEWERS ?=
STRIPE_SECRET ?= STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET ?= STRIPE_WEBHOOK_SECRET
TARGET_URL ?= http://127.0.0.1:3001

doctor: ## Verify required local tools (node, pnpm, uv, gitleaks, gh)
	@node -e 'const [maj] = process.versions.node.split(".").map(Number); if (maj < 24) { console.error("Node >= 24 required, got " + process.versions.node); process.exit(1); }'
	@command -v pnpm >/dev/null || { echo "Missing pnpm: corepack enable"; exit 1; }
	@command -v uv >/dev/null || { echo "Missing uv: brew install uv"; exit 1; }
	@command -v gitleaks >/dev/null || { echo "Missing gitleaks: brew install gitleaks"; exit 1; }
	@command -v gh >/dev/null || { echo "Missing gh CLI: brew install gh"; exit 1; }
	@echo "doctor ok (node $$(node -v), pnpm $$(pnpm -v), $$(uv --version))"

setup: doctor ## Install dependencies, git hooks, and Playwright Chromium
	pnpm install
	pnpm hooks:install
	pnpm --filter @ep/web exec playwright install chromium

dev: ## Start local Postgres + Redis (compose.yaml) and API + Web dev servers
	docker compose up -d
	pnpm dev

check: ## Run fast gates serially (biome, no-hardcode, typecheck, unit tests)
	pnpm check

ci: ## Local CI: all gates in parallel
	scripts/ci-local.sh

e2e: ## Local CI plus Playwright e2e
	E2E=1 scripts/ci-local.sh

audit: ## Advisory production dependency audit
	pnpm audit --prod --audit-level high

shots: ## Screenshots of every stage (host, projector, phone) into apps/web/screenshots/ for PRs
	cd apps/web && SHOTS=1 pnpm exec playwright test shots

merge: ## Merge a PR after local CI passes on merged state: make merge PR=1
	scripts/merge-pr.sh $(PR)

deploy: ## Build and deploy API, Web, and Worker images via Cloud Build
	@test -n "$(GCP_PROJECT)" || { echo "ABORT: pass GCP_PROJECT=<project-id>"; exit 1; }
	@TAG="$$(git rev-parse --short HEAD)"; test -n "$$TAG" || { echo "ABORT: cannot resolve git short SHA"; exit 1; }; \
	gcloud builds submit --project="$(GCP_PROJECT)" --region="$(GCP_REGION)" \
	  --config=infra/cloudbuild.yaml \
	  --substitutions=_TAG="$$TAG",_MIN_INSTANCES="$(MIN_INSTANCES)",_MAX_INSTANCES="$(MAX_INSTANCES)",_LLM_MODE="$(LLM_MODE)",_VOICE_MODE="$(VOICE_MODE)",_LIVE_MODE="$(LIVE_MODE)",_CREATE_MODE="$(CREATE_MODE)",_PLAY_MODES="$(PLAY_MODES)",_STORY_REVIEWERS="$(STORY_REVIEWERS)",_STRIPE_SECRET="$(STRIPE_SECRET)",_STRIPE_WEBHOOK_SECRET="$(STRIPE_WEBHOOK_SECRET)" .

deploy-staging: ## Deploy isolated Staging services (web, API and HTTP auto-scale worker; mock AI unless LLM_MODE=auto VOICE_MODE=soniox)
	@TAG="$$(git rev-parse --short HEAD)"; test -n "$$TAG" || { echo "ABORT: cannot resolve git short SHA"; exit 1; }; \
	gcloud builds submit --project="$(GCP_PROJECT)" --region="$(GCP_REGION)" \
	  --service-account="projects/$(GCP_PROJECT)/serviceAccounts/sa-ep-cloudbuild@$(GCP_PROJECT).iam.gserviceaccount.com" \
	  --config=infra/cloudbuild.yaml \
	  --substitutions=_TAG="stg-$$TAG",_API_SERVICE="ep-api-stg",_WEB_SERVICE="ep-web-stg",_WORKER_POOL="ep-worker-stg",_WORKER_INSTANCES="$(WORKER_INSTANCES)",_WORKER_HTTP_SERVICE="ep-worker-http-stg",_WORKER_HTTP_MAX_INSTANCES="6",_PUBSUB_TURNS_TOPIC="excuse-turns-stg",_PUBSUB_TURNS_PUSH_SUB="excuse-turns-stg-http-push",_MIN_INSTANCES="0",_MAX_INSTANCES="6",_WEB_MAX_INSTANCES="4",_MAX_SSE_PER_IP="200",_LLM_MODE="$(LLM_MODE)",_VOICE_MODE="$(VOICE_MODE)",_LIVE_MODE="$(LIVE_MODE)",_CREATE_MODE="on",_PLAY_MODES="$(PLAY_MODES)",_STORY_REVIEWERS="$(STORY_REVIEWERS)",_STRIPE_SECRET="STRIPE_SECRET_KEY",_STRIPE_WEBHOOK_SECRET="STRIPE_WEBHOOK_SECRET" .

staging-worker: ## Turn the staging game worker on or off (it costs money while on): make staging-worker WORKER_INSTANCES=0
	gcloud run worker-pools update ep-worker-stg --project="$(GCP_PROJECT)" --region="$(GCP_REGION)" --instances="$(WORKER_INSTANCES)"

deploy-prod: ## Deploy Production services (ep-web 0..4 + ep-api 0..8 + ep-worker-http 0..8 = 20 vCPU quota-aligned)
	@TAG="$$(git rev-parse --short HEAD)"; test -n "$$TAG" || { echo "ABORT: cannot resolve git short SHA"; exit 1; }; \
	gcloud builds submit --project="$(GCP_PROJECT)" --region="$(GCP_REGION)" \
	  --service-account="projects/$(GCP_PROJECT)/serviceAccounts/sa-ep-cloudbuild@$(GCP_PROJECT).iam.gserviceaccount.com" \
	  --config=infra/cloudbuild.yaml \
	  --substitutions=_TAG="prod-$$TAG",_API_SERVICE="ep-api",_WEB_SERVICE="ep-web",_WORKER_POOL="$(PROD_WORKER_POOL)",_WORKER_INSTANCES="$(PROD_WORKER_INSTANCES)",_WORKER_HTTP_SERVICE="ep-worker-http",_WORKER_HTTP_MAX_INSTANCES="8",_PUBSUB_TURNS_TOPIC="excuse-turns",_PUBSUB_TURNS_PUSH_SUB="excuse-turns-http-push",_MIN_INSTANCES="$(MIN_INSTANCES)",_MAX_INSTANCES="$(MAX_INSTANCES)",_WEB_MAX_INSTANCES="$(WEB_MAX_INSTANCES)",_MAX_SSE_PER_IP="300",_LLM_MODE="$(if $(filter mock,$(LLM_MODE)),auto,$(LLM_MODE))",_VOICE_MODE="$(if $(filter mock,$(VOICE_MODE)),soniox,$(VOICE_MODE))",_LIVE_MODE="$(LIVE_MODE)",_CREATE_MODE="$(CREATE_MODE)",_PLAY_MODES="$(PLAY_MODES)",_STORY_REVIEWERS="$(STORY_REVIEWERS)",_STRIPE_SECRET="STRIPE_LIVE_SECRET_KEY",_STRIPE_WEBHOOK_SECRET="STRIPE_LIVE_WEBHOOK_SECRET" .

prod-worker: ## Turn the production Cloud Run worker pool on or off: make prod-worker PROD_WORKER_INSTANCES=0
	gcloud run worker-pools update ep-worker --project="$(GCP_PROJECT)" --region="$(GCP_REGION)" --instances="$(PROD_WORKER_INSTANCES)"

deploy-ops-fn: ## Deploy Cloud Functions Gen 2 (ep-ops-billing-alert & ep-ops-game-ended)
	GCP_PROJECT="$(GCP_PROJECT)" GCP_REGION="$(GCP_REGION)" GCP_ZONE="$(GCP_ZONE)" PROXMOX_VM="$(PROXMOX_VM)" services/ops-fn/deploy.sh

db-snapshot: ## Trigger an on-demand cross-provider PostgreSQL snapshot (Neon -> GCS write-only db-snapshots)
	gcloud run jobs execute ep-db-snapshot --project="$(GCP_PROJECT)" --region="$(GCP_REGION)" --update-env-vars="SNAPSHOT_LABEL=manual" --wait

db-snapshot-list: ## List immutable PostgreSQL snapshots & SHA256 manifests in GCS
	gcloud storage ls -l "gs://$(GCP_PROJECT)-db-snapshots/**"

vm-up: ## Start Proxmox GCE VM when rehearsing (requires GCP_PROJECT; run make vm-down after!)
	@test -n "$(GCP_PROJECT)" || { echo "ABORT: pass GCP_PROJECT=<project-id>"; exit 1; }
	gcloud compute instances start "$(PROXMOX_VM)" --project="$(GCP_PROJECT)" --zone="$(GCP_ZONE)"

vm-down: ## Stop Proxmox GCE VM immediately after rehearsing (FinOps Layer 1)
	@test -n "$(GCP_PROJECT)" || { echo "ABORT: pass GCP_PROJECT=<project-id>"; exit 1; }
	gcloud compute instances stop "$(PROXMOX_VM)" --project="$(GCP_PROJECT)" --zone="$(GCP_ZONE)"

cost-check: ## Check Proxmox VM running status before leaving
	@test -n "$(GCP_PROJECT)" || { echo "ABORT: pass GCP_PROJECT=<project-id>"; exit 1; }
	gcloud compute instances describe "$(PROXMOX_VM)" --project="$(GCP_PROJECT)" --zone="$(GCP_ZONE)" --format="value(name,status,machineType.basename())"

loadtest: ## Run 200-VU k6 load test (HARD LOCK: verifies live TARGET_URL /api/config reports mock modes)
	@command -v k6 >/dev/null || { echo "Missing k6: brew install k6"; exit 1; }
	@test "$$LLM_MODE" = "mock" || { echo "ABORT: LLM_MODE must be mock (got '$$LLM_MODE')"; exit 1; }
	@test "$$VOICE_MODE" = "mock" || { echo "ABORT: VOICE_MODE must be mock (got '$$VOICE_MODE')"; exit 1; }
	@node -e 'fetch(process.argv[1] + "/api/config", { signal: AbortSignal.timeout(4000) }).then((r) => r.json()).then((d) => { if (d?.modes?.llm !== "mock" || d?.modes?.voice !== "mock") { console.error("ABORT: target server is NOT in mock mode:", d?.modes); process.exit(1); } }).catch((e) => { console.error("ABORT: could not verify target /api/config:", e.message); process.exit(1); })' "$(TARGET_URL)"
	TARGET_URL="$(TARGET_URL)" k6 run loadtest/arena-200vu.js
