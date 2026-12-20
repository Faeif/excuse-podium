# ADR-006: Design tokens from Purist, compiled to a locked Tailwind v4 theme

Status: Accepted · 2026-12-20

## Context

The design lives in Purist ("Sitcom Stage"). Code must not drift from it or hard-code colours.

## Decision

`packages/tokens` holds the token values; a script generates `theme.css` for Tailwind v4 and wipes the default palette (`--color-*: initial`). A drift test fails if the generated file is stale; `check-no-hardcode` blocks hex/rgb/hsl in `apps/web/src`.

## Consequences

- Off-palette Tailwind classes do not exist, so they cannot be used.
- Arbitrary values like `p-[13px]` are not yet blocked.
