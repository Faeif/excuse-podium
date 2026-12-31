# Excuse Podium — Global Multi-Language Architecture Playbook

## 1. Rollout Waves (2 Live -> 9 Public + 1 Reserved)

| Wave | Locales | Script / Fonts | Rationale |
| --- | --- | --- | --- |
| **Wave 1 (Live)** | `th` (source), `en` | Thai + Latin (`@fontsource` + self-hosted/Google Fonts) | Current production baseline; `ttsVerified: true`. |
| **Wave 2 (Fast Growth)** | `id`, `vi`, `es`, `pt-BR` | Latin (`0 KB` CJK font overhead) | Huge Webtoon/manhwa audiences, low compliance friction, high ROI per translation dollar. |
| **Wave 3 (High ARPU CJK)** | `zh-TW`, `ko`, `ja` | Dynamic `Noto Sans TC/KR/JP` (`0 KB` for Wave 1/2 users) | Strongest ARPU & genre fit (CEO/villainess/dark romance/idol/first love). Prefer `zh-TW` (Taiwan/HK) over Mainland China first. |
| **Wave 4 (Reserved)** | `zh` (`zh-CN`) | Dynamic `Noto Sans SC` | Requires local entity, ISBN/版号, AI filing, Alipay/WeChat Pay, GFW-accessible infra, and heavy content censorship. |

## 2. Implemented Architecture (`v3.1.0`)

1. **CSP Font Fix (`apps/web/Dockerfile`):** Explicitly permits `https://fonts.googleapis.com` (`style-src`) and `https://fonts.gstatic.com` (`font-src`) so Thai and dynamic CJK fonts are no longer blocked by Nginx CSP.
2. **Canonical BCP-47 Locale Core (`packages/contracts/src/locale.ts`):**
   - Keeps Traditional Chinese (`zh-TW` / `zh-Hant` / `zh-HK`) distinct from Simplified Chinese (`zh` / `zh-CN` / `zh-Hans`), plus `pt-BR` and `es`.
   - Exports `normalizeContentLocale`, `localeUrlPrefix`, `resolveBcp47`, `isCjkLocale`, `resolveStoryLanguageSupport`, `formatCompactNumber` (`1.2万` / `1.2만`), and `formatRelativeTime`.
3. **URL Prefix Routing + Zero-Flash Refresh (`apps/web/src/app/router.tsx`, `i18n.ts`):**
   - Supports `/:locale/...` (`/th/episodes`, `/en/stories/...`, future `/ko/...`, `/zh-tw/...`) via Wouter `<Router base={prefix}>` without duplicating routes.
   - Keeps unprefixed aliases working seamlessly (no broken links, API/WS never prefixed).
   - Resolution precedence: **URL prefix -> `?lang=` -> `localStorage` -> `navigator.languages` -> source locale (`th`)**.
   - Syncs `<link rel="canonical">`, `hreflang` alternates, `x-default`, `ep_locale` cookie, and `<html lang>`.
4. **Crawler OG + `hreflang` Endpoint (`services/api/src/routes/og.ts` + Nginx UA map):**
   - LINE, KakaoTalk, Discord, X, Facebook, Naver (`Yeti`), and Googlebot receive server-rendered localized `<head>` metadata on `/:locale/episodes` and `/:locale/stories/:id`.
5. **Globe Popover Switcher & Script CSS (`LanguageSwitcher.tsx`, `styles.css`):**
   - Auto-upgrades from `TH | EN` pill to a dark/gold Globe Popover (native names + short codes, no country flags) when `SUPPORTED_LOCALES.length > 2`.
   - Applies `word-break: keep-all` for Korean (`ko`), generous `line-height: 1.6` for Thai (`th`), and dynamic `--font-cjk` fallback.
6. **Multi-Locale AI Director + Honest TTS Gate (`sagaDirector.ts`, `routes/saga.ts`):**
   - `CONTENT_LOCALE_DIRECTIVES` for all 10 locales (`존댓말/반말` for `ko`, `一人称/敬語` for `ja`, Taiwanese phrasing + `「」` for `zh-TW`, pronoun lock for `vi`/`id`/`es`/`pt-BR`).
   - `CONTENT_LOCALE_BANNED_SLOP` per locale.
   - Cached per-locale `Intl.Segmenter` in `wordMatch.ts` and `paginateBeatText()`.
   - Optional `contentLocale` on `saga-turn` and `saga-spec`.
   - Honest `ttsVerified` gate (`th`/`en` only until Soniox voices pass native ear QA; others return `204` with `X-TTS-Status: unverified-locale`).
7. **Localized Explore Feed (`GET /api/catalog/ranked` + `GlobalBlendShelf.tsx`):**
   - Connects existing `feedRanker.ts` (**75% Local / 25% Cross-Border Global Blend**, Wilson lower bound, fresh-local bonus, seen rotation) directly to Explore.
8. **Automated i18n QA CLI (`packages/i18n/scripts/audit-i18n.ts`):**
   - Checks key parity, empty values, `{{placeholder}}` integrity, NFC normalization, untranslated Thai leaks, and `+35%` pseudo-localization overflow samples.

## 3. Rules Before Enabling Any New Language in `SUPPORTED_LOCALES`

1. Translate all 12 namespaces in `packages/i18n/messages/<locale>/` and pass:
   ```bash
   pnpm exec tsx packages/i18n/scripts/audit-i18n.ts --strict-thai --pseudo-sample
   ```
2. Native-review **at least 4 Flagship Sagas** (`saga-01`, `saga-02`, `saga-03`, `saga-06`) including locked proper-noun glossary and honorifics.
3. Ear-test Soniox voices before flipping `ttsVerified: true` in `locale.ts`.
4. Confirm regional age-rating compliance (`GRAC` in KR, `IGRS` in ID) for `isAdult` stories.
5. Soft-launch for 14 days tracking `{ uiLocale, contentLocale, country, isCrossBorder }` on **D1/D7 retention**, **avg turns/session**, and **coin conversion** before sponsoring Tier 1 translation of all 145 stories.

## 4. Billing & Security Invariant
- **NEVER** derive currency, PPP pricing tier, or legal terms from `uiLocale` or `?lang=`. Always use verified proxy region headers (`extractClientRegion`) and payment instrument country.
