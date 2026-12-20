# 009. Tailwind v4 with a theme generated from tokens

Status: accepted (2026-12-20). Supersedes the "CSS Modules" row of PLAN §1.

**Context.** PLAN chose CSS Modules so the no-hardcode lint only had to scan `#hex/rgb`. The web shell was built with Tailwind v4 instead, and the team wants a choice that will not need rework later.

**Decision.** Tailwind v4. `packages/tokens` is the only source: `build-theme.ts` writes `theme.css`, which wipes Tailwind's default colors, fonts, text sizes, radii and shadows and puts ours in their place. Rules that keep it from turning into debt:

1. No arbitrary values starting with a number (`w-[460px]`, `border-[3px]`). Use a theme utility, or add a token. `[var(--token)]` is allowed. Enforced by `check-no-hardcode.mjs`.
2. Reuse styles through React components (`<Button>`), not long class strings copied around, and never `@apply` outside the base layer in `styles.css`.
3. Layout numbers the code needs (stage size, cast widths) live in `@ep/tokens` and are read in TS, not typed in classes.
4. Tailwind's 4 px spacing scale stays; a step outside it gets a named token (`--spacing-press`).

**Consequences.** One place to change any visual value. Class strings are long, which components contain. Upgrading Tailwind affects only the generated theme and utilities, not the token source.
