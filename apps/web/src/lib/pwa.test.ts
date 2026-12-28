import { describe, expect, it } from 'vitest'
import { isSilentGameplayRoute } from './pwa.ts'

describe('isSilentGameplayRoute', () => {
  it('silences push and update UI on active gameplay, recording, and host projector routes', () => {
    expect(isSilentGameplayRoute('/stories/dental-floss/play')).toBe(true)
    expect(isSilentGameplayRoute('/create/abc-123/play')).toBe(true)
    expect(isSilentGameplayRoute('/room/ABCD')).toBe(true)
    expect(isSilentGameplayRoute('/j/ABCD')).toBe(true)
    expect(isSilentGameplayRoute('/watch/XYZ9')).toBe(true)
  })

  it('allows non-intrusive notifications on browsing, settings, and setup routes', () => {
    expect(isSilentGameplayRoute('/')).toBe(false)
    expect(isSilentGameplayRoute('/episodes')).toBe(false)
    expect(isSilentGameplayRoute('/settings')).toBe(false)
    expect(isSilentGameplayRoute('/inbox')).toBe(false)
    expect(isSilentGameplayRoute('/challenge/123')).toBe(false)
    expect(isSilentGameplayRoute('/room/ABCD/setup')).toBe(false)
  })
})
