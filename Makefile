.PHONY: setup check ci e2e merge

setup: ## Install dependencies and git hooks
	pnpm install
	pnpm hooks:install

check: ## Run the gates serially
	pnpm check

ci: ## Local CI: all gates in parallel (also runs on git push)
	scripts/ci-local.sh

e2e: ## Local CI plus Playwright e2e
	E2E=1 scripts/ci-local.sh

merge: ## Merge a PR after local CI passes on its head: make merge PR=1
	scripts/merge-pr.sh $(PR)
