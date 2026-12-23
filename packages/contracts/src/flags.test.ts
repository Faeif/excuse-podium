import { describe, expect, test } from 'vitest'
import { DEFAULT_FEATURE_FLAGS, parseFeatureFlags } from './flags.ts'

describe('parseFeatureFlags', () => {
  test('defaults to party-only with W2 flags off', () => {
    expect(parseFeatureFlags({})).toEqual(DEFAULT_FEATURE_FLAGS)
  })

  test('parses comma-separated play modes and toggles', () => {
    expect(
      parseFeatureFlags({
        PLAY_MODES: 'party, solo, online',
        LIVE_MODE: 'on',
        CREATE_MODE: 'on',
      }),
    ).toEqual({
      playModes: ['party', 'solo', 'online'],
      liveMode: 'on',
      createMode: 'on',
    })
  })

  test('accepts play modes joined with a plus', () => {
    expect(parseFeatureFlags({ PLAY_MODES: 'party+solo' }).playModes).toEqual(['party', 'solo'])
  })

  test('rejects unknown modes or invalid toggle strings', () => {
    expect(() => parseFeatureFlags({ PLAY_MODES: 'party,invalid' })).toThrow()
    expect(() => parseFeatureFlags({ LIVE_MODE: 'true' })).toThrow()
  })
})
