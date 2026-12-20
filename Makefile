.PHONY: setup check ci e2e shots merge

setup: ## Install dependencies and git hooks
	pnpm install
	pnpm hooks:install

check: ## Run the gates serially
	pnpm check

ci: ## Local CI: all gates in parallel (also runs on git push)
	scripts/ci-local.sh

e2e: ## Local CI plus Playwright e2e
	E2E=1 scripts/ci-local.sh

shots: ## Screenshots of every stage (host, projector, phone) into apps/web/screenshots/ for PRs
	cd apps/web && SHOTS=1 pnpm exec playwright test shots

merge: ## Merge a PR after local CI passes on its head: make merge PR=1
	scripts/merge-pr.sh $(PR)
