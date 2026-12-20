# DESIGN — Sitcom Stage

Source of truth: Purist file `nSgh3a2g9BXGY7rS`, page "V2 · Sitcom Stage". Screens: `docs/research/design/flows.md`.
Token values live in `packages/tokens/src/index.ts` and compile to the Tailwind v4 theme `packages/tokens/theme.css`. This file explains how to use them; it never repeats values.

## Direction

A Thai TV variety show at night: dark stage, marquee yellow, ON AIR red, thick ink outlines, sticker art.
Dark only in v1 (`stage`). The theme mechanism stays so a light projector theme can be added as a second theme file.

## Rules

- **Colour by meaning & WCAG contrast.** `marquee` = primary action and highlight (`text-ink`). `onair` = live, recording, danger (`text-cream` at bold/display sizes). `logic` / `chaos` / `drama` = the three cast criteria and their cards (`text-ink` on `chaos`/`saved`/`marquee`). `saved` = success, approved (`text-ink`). `cream` text on `ink`; `cream-dim` for secondary text on dark surfaces; `muted-on-cream` (`#5E554B`, ≥ 6.7:1) for secondary text on `cream` cards. Transparency uses Tailwind opacity (`bg-cream/20`), not new tokens.
- **Type.** `font-display` (Kanit) for titles, numbers and buttons; titles are 900 italic. `font-body` (IBM Plex Sans Thai) for running text. `font-mono` for 4-char room codes, timers and host telemetry. Numbers that tick (timers, scores, cost) use `tabular-nums`.
- **The stage card.** 3 px `ink` border, `rounded-card`, a hard offset shadow coloured by meaning via semantic shadow tokens (`shadow-stage`, `shadow-offset-onair`, `shadow-offset-logic`, `shadow-offset-chaos`, `shadow-offset-drama`, `shadow-offset-saved`). No soft blurred shadows (`drop-shadow-*` is wiped) except `shadow-float` on overlays.
- **Buttons.**
  - Primary: `marquee` fill, 3 px `ink` border, `shadow-offset-onair`, pill.
  - Secondary: 2 px `cream` border, transparent, pill.
  - Every button gets distinct hover, active (shadow collapses, button shifts by `press`) and focus-visible states, and must measure at least **44×44 CSS px** across all viewports.
- **Wordmark.** "EXCUSE PODIUM" in display 900 italic, rotated −3°, `PODIUM` in `cream`.
- **Icons.**
  - Generated stickers (`sticker.*` assets) for emotions, reactions, rewards, card types and navigation.
  - Lucide 2 px line icons only for small controls (chevrons, close, back).
  - System emoji only inside user-typed text.
- **Phone.**
  - 390×844. The capsule tab bar (เลือกตอน / สร้างตอน / ตั้งค่า) appears only on tab roots.
  - Phone screens mirror the desktop layout and style. Long pages scroll.
- **Desktop / projector.** 1440×900 stage, scaled to fit (see PLAN §11).

## Motion

Animation architecture, layers and the cue director are in `docs/PLAN.md` §11. Durations and easing come from the `duration-*` / `ease-pop` tokens.

## Assets

Images are referenced by typed `AssetId` (`backdrop.classroom-r301`, `sticker.mic`, `cast.classroom-r301.ajarn-pae.neutral`) via `assetUrl()` / `assetSrcSet()` from `@ep/assets`. Rebuild with `pnpm assets:sync` after editing `scripts/asset-renames.json`.
