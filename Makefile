.PHONY: setup doctor dev check ci e2e audit shots merge vm-up vm-down cost-check loadtest

GCP_ZONE ?= asia-southeast1-b
PROXMOX_VM ?= my-proxmox-host

doctor: ## Verify required local tools (node, pnpm, gitleaks, gh)
	@node -e 'const [maj] = process.versions.node.split(".").map(Number); if (maj < 24) { console.error("Node >= 24 required, got " + process.versions.node); process.exit(1); }'
	@command -v pnpm >/dev/null || { echo "Missing pnpm: corepack enable"; exit 1; }
	@command -v gitleaks >/dev/null || { echo "Missing gitleaks: brew install gitleaks"; exit 1; }
	@command -v gh >/dev/null || { echo "Missing gh CLI: brew install gh"; exit 1; }
	@echo "doctor ok (node $$(node -v), pnpm $$(pnpm -v))"

setup: doctor ## Install dependencies, git hooks, and Playwright Chromium
	pnpm install
	pnpm hooks:install
	pnpm --filter @ep/web exec playwright install chromium

dev: ## Start local Postgres + Redis (compose.yaml) and web dev server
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

vm-up: ## Start Proxmox GCE VM when rehearsing (remember to run make vm-down after!)
	gcloud compute instances start $(PROXMOX_VM) --zone=$(GCP_ZONE)

vm-down: ## Stop Proxmox GCE VM immediately after rehearsing (FinOps Layer 1)
	gcloud compute instances stop $(PROXMOX_VM) --zone=$(GCP_ZONE)

cost-check: ## Check Proxmox VM running status before leaving
	gcloud compute instances describe $(PROXMOX_VM) --zone=$(GCP_ZONE) --format="value(name,status,machineType.basename())"

loadtest: ## Run 200-VU k6 load test (HARD LOCK: requires LLM_MODE=mock and VOICE_MODE=mock)
	@test "$$LLM_MODE" = "mock" || { echo "ABORT: LLM_MODE must be mock for loadtest (got '$$LLM_MODE')"; exit 1; }
	@test "$$VOICE_MODE" = "mock" || { echo "ABORT: VOICE_MODE must be mock for loadtest (got '$$VOICE_MODE')"; exit 1; }
	k6 run loadtest/arena-200vu.js
