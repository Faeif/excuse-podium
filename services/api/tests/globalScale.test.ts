import {
  ALL_LOCALE_PROFILES,
  CONTENT_LOCALES,
  formatCompactNumber,
  formatRelativeTime,
  LOCALE_REGISTRY,
  normalizeContentLocale,
  resolveBcp47,
  resolveFallbackChain,
  resolveLocalizedText,
  resolveStoryLanguageSupport,
  sttHintForLocale,
} from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { extractClientRegion } from '../src/domain/clientIp.ts'
import { clampMcpText, MAX_MCP_TOOL_OUTPUT_BYTES } from '../src/domain/connectorTools.ts'
import {
  auditAllCoinPacksCogsFloor,
  checkPackCogsFloor,
  resolveDefaultCurrencyForRegion,
  resolvePricingTier,
} from '../src/domain/pppPricing.ts'
import { CONTENT_LOCALE_DIRECTIVES, paginateBeatText } from '../src/domain/sagaDirector.ts'
import { registerCatalogRoutes } from '../src/routes/catalog.ts'
import { registerOgRoutes } from '../src/routes/og.ts'

describe('LOCALE_REGISTRY & sparse multi-language resolution', () => {
  it('resolves fallback chains cleanly for Wave 1/2/3 locales (th, en, vi, id, zh, ja, ko)', () => {
    expect(LOCALE_REGISTRY.th.nativeName).toBe('ไทย')
    expect(ALL_LOCALE_PROFILES.zh.cjk).toBe(true)
    expect(resolveFallbackChain('zh-CN')).toEqual(['zh', 'en', 'th'])
    expect(resolveFallbackChain('vi-VN')).toEqual(['vi', 'en', 'th'])
    expect(sttHintForLocale('zh-Hans')).toBe('zh')

    expect(resolveLocalizedText({ en: 'Late Boss', th: 'บอสมาสาย' }, 'zh')).toBe('Late Boss')
    expect(resolveLocalizedText({ zh: '迟到老板', en: 'Late Boss' }, 'zh')).toBe('迟到老板')
    expect(resolveLocalizedText({ th: 'บอสมาสาย' }, 'ja')).toBe('บอสมาสาย')
  })

  it('keeps Traditional Chinese (zh-TW) distinct from Simplified (zh) and formats compact numbers natively', () => {
    expect(normalizeContentLocale('zh-Hant')).toBe('zh-TW')
    expect(normalizeContentLocale('zh-HK')).toBe('zh-TW')
    expect(normalizeContentLocale('zh-TW')).toBe('zh-TW')
    expect(normalizeContentLocale('zh-Hans')).toBe('zh')
    expect(normalizeContentLocale('zh-CN')).toBe('zh')
    expect(normalizeContentLocale('pt-br')).toBe('pt-BR')
    expect(normalizeContentLocale('es-MX')).toBe('es')
    expect(resolveFallbackChain('zh-TW')).toEqual(['zh-TW', 'zh', 'en', 'th'])
    expect(resolveBcp47('zh-TW')).toBe('zh-TW')
    expect(resolveStoryLanguageSupport('th').ttsVerified).toBe(true)
    expect(resolveStoryLanguageSupport('en').ttsVerified).toBe(true)
    expect(resolveStoryLanguageSupport('ko').ttsVerified).toBe(true)
    expect(resolveStoryLanguageSupport('ja').ttsVerified).toBe(true)
    expect(resolveStoryLanguageSupport('id').ttsVerified).toBe(true)
    expect(resolveStoryLanguageSupport('vi').ttsVerified).toBe(true)
    expect(resolveStoryLanguageSupport('es').ttsVerified).toBe(true)
    expect(resolveStoryLanguageSupport('pt-BR').ttsVerified).toBe(true)
    // Soniox tts-rt-v2 supports Simplified Chinese (`zh`) only, not Traditional (`zh-TW`).
    expect(resolveStoryLanguageSupport('zh-TW').ttsVerified).toBe(false)
    expect(resolveStoryLanguageSupport('ko').fontFamily).toBe('Noto Sans KR')
    expect(resolveStoryLanguageSupport('id').fontFamily).toBeNull()

    expect(formatCompactNumber(12000, 'ja')).toContain('万')
    expect(formatCompactNumber(12000, 'ko')).toContain('만')
    expect(formatRelativeTime(Date.now() - 2 * 86_400_000, 'en')).toContain('2')
  })

  it('provides AI Director directives for every ContentLocale and splits CJK prose cleanly', () => {
    for (const loc of CONTENT_LOCALES) {
      const dir = CONTENT_LOCALE_DIRECTIVES[loc]
      expect(dir?.label.length).toBeGreaterThan(3)
      expect(dir?.rules.length).toBeGreaterThan(20)
      expect(dir?.openingPrompt.length).toBeGreaterThan(1)
    }
    const jaLong =
      '雨が降る夜、渋谷の交差点で傘を差し出した。'.repeat(6) +
      '彼の声は静かだったが、胸の奥が熱くなるのを止められなかった。'.repeat(4)
    const parts = paginateBeatText(jaLong, 'ja')
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.join('')).toBe(jaLong)
  })

  it('serves localized OG + hreflang HTML for crawlers and ranked 75/25 feed JSON', async () => {
    const app = new Hono<{ Variables: { requestId: string } }>()
    registerOgRoutes(app)
    registerCatalogRoutes(app)

    const ogRes = await app.request('http://localhost/api/og/ko/stories/saga-02-velvet-contract')
    expect(ogRes.status).toBe(200)
    const html = await ogRes.text()
    expect(html).toContain('lang="ko-KR"')
    expect(html).toContain('벨벳 계약: 네온 아래 90일')
    expect(html).toContain('hreflang="zh-TW"')
    expect(html).toContain('hreflang="x-default"')
    expect(html).toContain('og:image')

    const jaOg = await app.request('http://localhost/api/og/ja/stories/saga-06-villainess-100-days')
    expect(jaOg.status).toBe(200)
    expect(await jaOg.text()).toContain('悪役令嬢を書き換える100日')

    const rankedRes = await app.request('http://localhost/api/catalog/ranked?locale=ko&limit=12')
    expect(rankedRes.status).toBe(200)
    const ranked = (await rankedRes.json()) as {
      viewerLocale: string
      items: Array<{ id: string; isCrossBorder: boolean }>
    }
    expect(ranked.viewerLocale).toBe('ko')
    expect(ranked.items.length).toBeGreaterThan(0)
    expect(ranked.items.every((i) => typeof i.isCrossBorder === 'boolean')).toBe(true)
  })
})

describe('PPP Pricing, COGS Floor, and Anti-Arbitrage Region Extraction', () => {
  it('passes COGS safety floor across every non-subscription coin pack in both THB and USD', () => {
    const audit = auditAllCoinPacksCogsFloor()
    expect(audit.ok, JSON.stringify(audit.violations)).toBe(true)

    // A predatory $0.40 pack for 1,000 coins must be rejected by the COGS floor check
    expect(checkPackCogsFloor({ coins: 1000, grossUsd: 0.4 }).ok).toBe(false)
  })

  it('maps countries to 3 PPP tiers and extracts region headers safely from GCP LB or Cloudflare', () => {
    expect(resolvePricingTier('US')).toBe('tier1_high')
    expect(resolvePricingTier('JP')).toBe('tier1_high')
    expect(resolvePricingTier('CN')).toBe('tier2_mid')
    expect(resolvePricingTier('TH')).toBe('tier3_sea')
    expect(resolvePricingTier('VN')).toBe('tier3_sea')
    expect(resolveDefaultCurrencyForRegion('TH')).toBe('thb')
    expect(resolveDefaultCurrencyForRegion('US')).toBe('usd')

    // Production ignores unverified client-spoofed region headers
    const proxyToken = 'x'.repeat(20)
    const spoofed = new Request('https://api.example.com/api/billing/catalog', {
      headers: { 'x-client-region': 'TH' },
    })
    expect(extractClientRegion(spoofed, { isProd: true, proxySecret: proxyToken })).toBeNull()

    // Verified GCP LB / proxy secret trusts X-Client-Region and CF-IPCountry
    const verifiedGcp = new Request('https://api.example.com/api/billing/catalog', {
      headers: { 'x-client-region': 'VN', 'x-ep-proxy-secret': proxyToken },
    })
    expect(extractClientRegion(verifiedGcp, { isProd: true, proxySecret: proxyToken })).toBe('VN')

    const verifiedCf = new Request('https://api.example.com/api/billing/catalog', {
      headers: { 'cf-ipcountry': 'JP', 'x-ep-proxy-secret': proxyToken },
    })
    expect(extractClientRegion(verifiedCf, { isProd: true, proxySecret: proxyToken })).toBe('JP')
  })
})

describe('MCP 64 KB output clamping', () => {
  it('passes normal payloads intact and clamps oversized responses cleanly at 64 KB', () => {
    expect(clampMcpText('hello')).toBe('hello')
    const huge = 'x'.repeat(MAX_MCP_TOOL_OUTPUT_BYTES + 20_000)
    const clamped = clampMcpText(huge)
    expect(Buffer.byteLength(clamped, 'utf8')).toBeLessThanOrEqual(MAX_MCP_TOOL_OUTPUT_BYTES)
    expect(clamped).toContain('[truncated at 64KB]')
  })
})
