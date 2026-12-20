.PHONY: setup check ci merge

setup: ## Install dependencies and git hooks
	pnpm install
	pnpm hooks:install

check: ## Run the gates serially
	pnpm check

ci: ## Local CI: all gates in parallel (also runs on git push)
	scripts/ci-local.sh

merge: ## Merge a PR after local CI passes on its head: make merge PR=1
	scripts/merge-pr.sh $(PR)
