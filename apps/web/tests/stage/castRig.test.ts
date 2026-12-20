import { describe, expect, test } from 'vitest'
import {
  computeMouthOpenness,
  extractGraphemeInitials,
  resolveCastRigAsset,
  sanitizePortraitUrl,
  selectMouthFrame,
  selectMouthFrameFromOpenness,
} from '../../src/stage/CastRig.tsx'

describe('CastRig RMS mouth-flap, XSS URL sanitization, & grapheme safety (#30 AI-05)', () => {
  test('applies single-pass noise gate and clamps invalid/NaN RMS levels cleanly', () => {
    expect(computeMouthOpenness(Number.NaN)).toBe(0)
    expect(computeMouthOpenness(-0.5)).toBe(0)
    expect(computeMouthOpenness(0.03)).toBe(0)

    // Single-pass gating: RMS=0.06 (>0.04 noise gate) produces openness > 0 -> 'half' (not double-gated!)
    const openness = computeMouthOpenness(0.06)
    expect(openness).toBeGreaterThan(0)
    expect(selectMouthFrameFromOpenness(openness)).toBe('half')

    expect(selectMouthFrame(0.01)).toBe('closed')
    expect(selectMouthFrame(0.25)).toBe('half')
    expect(selectMouthFrame(0.8)).toBe('wide')
  })

  test('rejects XSS/non-HTTPS portrait URLs and resolves built-in or valid HTTPS UGC portraits', () => {
    expect(sanitizePortraitUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizePortraitUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(sanitizePortraitUrl('data:image/svg+xml,<svg/>')).toBeNull()
    expect(sanitizePortraitUrl('http://insecure.example.com/a.png')).toBeNull()
    expect(sanitizePortraitUrl('//evil.example.com/a.png')).toBeNull()
    expect(sanitizePortraitUrl('/files/../secret.png')).toBeNull()

    expect(sanitizePortraitUrl('/files/cast/nova.webp')).toBe('/files/cast/nova.webp')
    expect(sanitizePortraitUrl('https://cdn.example.com/nova.webp')).toBe(
      'https://cdn.example.com/nova.webp',
    )

    // Custom HTTPS UGC portrait takes priority
    expect(
      resolveCastRigAsset(
        'ugc-mars-cafe',
        'captain-nova',
        'roast-laugh',
        'https://cdn.example.com/nova.webp',
      )?.src,
    ).toBe('https://cdn.example.com/nova.webp')

    // Malicious portraitUrl falls back safely to built-in asset (not XSS URL!)
    const fallbackBuiltIn = resolveCastRigAsset(
      'classroom-r301',
      'ajarn-pae',
      'neutral',
      'javascript:alert(1)',
    )
    expect(fallbackBuiltIn?.src).toMatch(/^\/files\//)

    expect(resolveCastRigAsset('unknown-ugc', 'ghost', 'shocked-rage')).toBeNull()
  })

  test('slices initials by grapheme cluster without corrupting Thai tone marks or emojis', () => {
    expect(extractGraphemeInitials('ปู่กบ')).toBe('ปู่ก')
    expect(extractGraphemeInitials('A🚀Boss')).toBe('A🚀')
    expect(extractGraphemeInitials('   ')).toBe('?')
  })
})
