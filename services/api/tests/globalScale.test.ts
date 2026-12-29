import {
  ALL_LOCALE_PROFILES,
  LOCALE_REGISTRY,
  resolveFallbackChain,
  resolveLocalizedText,
  sttHintForLocale,
} from '@ep/contracts'
import { describe, expect, it } from 'vitest'
import { extractClientRegion } from '../src/domain/clientIp.ts'
import { clampMcpText, MAX_MCP_TOOL_OUTPUT_BYTES } from '../src/domain/connectorTools.ts'
import {
  auditAllCoinPacksCogsFloor,
  checkPackCogsFloor,
  resolveDefaultCurrencyForRegion,
  resolvePricingTier,
} from '../src/domain/pppPricing.ts'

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
