# ADR-007: Game content as validated data

Status: Accepted · 2026-12-20

## Context

Stages, situations, cards, timers and points change often and come from the PO. Translations must scale.

## Decision

Content lives in `packages/scenarios` as JSON (locale-neutral `stage.json` + per-locale files, `rules.json`), validated by Zod contracts and cross-checked on load. UI copy lives in `packages/i18n`; assets are referenced by semantic id from `packages/assets`.

## Consequences

- Adding a stage or locale needs no code change; a missing key or id fails tests.
- JSON instead of YAML: no extra parser dependency, but no comments.
