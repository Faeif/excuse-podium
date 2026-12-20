.PHONY: setup check

setup: ## Install dependencies and git hooks
	pnpm install
	pnpm hooks:install

check: ## Run every gate CI runs
	pnpm check
