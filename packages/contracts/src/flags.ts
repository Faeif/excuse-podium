import { z } from 'zod'

export const PlayMode = z.enum(['party', 'solo', 'online'])
export type PlayMode = z.infer<typeof PlayMode>

const Toggle = z.enum(['on', 'off'])

export const FeatureFlags = z.object({
  playModes: z.array(PlayMode).min(1),
  liveMode: Toggle,
  createMode: Toggle,
})
export type FeatureFlags = z.infer<typeof FeatureFlags>

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  playModes: ['party'],
  liveMode: 'off',
  createMode: 'off',
}

/**
 * Parse raw env vars (`PLAY_MODES`, `LIVE_MODE`, `CREATE_MODE`) into validated runtime flags.
 * The deploy tool reserves commas, so modes may also be joined as `party+solo`.
 */
export function parseFeatureFlags(env: Record<string, string | undefined>): FeatureFlags {
  const rawModes = (env.PLAY_MODES ?? 'party')
    .split(/[,+]/)
    .map((s) => s.trim())
    .filter(Boolean)
  return FeatureFlags.parse({
    playModes: rawModes,
    liveMode: env.LIVE_MODE ?? 'off',
    createMode: env.CREATE_MODE ?? 'off',
  })
}
