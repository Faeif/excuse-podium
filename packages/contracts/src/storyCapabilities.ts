import type { CreatedStory } from './createdStory.ts'
import { thingsIn } from './createdStory.ts'

export interface StoryCapabilities {
  hasAnimatedRig: boolean
  has3DStage: boolean
  hasMinigame: boolean
  hasDevices: boolean
  hasCustomTheme: boolean
  hasAsymmetricRoles: boolean
  hasSeries: boolean
  interactionModes: string[]
}

/**
 * Pure, zero-mock capability extractor for discovery badges and eval telemetry.
 * Every flag reflects real features present in the validated CreatedStory schema.
 */
export function storyCapabilities(story: CreatedStory): StoryCapabilities {
  const hasAnimatedRig = story.cast.some(
    ({ visual }) =>
      visual !== undefined && (visual.kind !== 'portrait' || visual.motion !== 'classic'),
  )
  const has3DStage =
    story.scenes.some(({ stageVisual }) => stageVisual?.kind === 'stage-3d') ||
    story.cast.some(({ visual }) => visual?.kind === 'blocky-3d')
  const hasMinigame = story.scenes.some(({ after }) => after.kind === 'minigame')
  const allObjects = [...thingsIn(story), ...(story.items ?? [])]
  const hasDevices = allObjects.some(({ phone, device }) => Boolean(phone || device))
  const hasCustomTheme = Boolean(story.theme && story.theme.boxStyle !== 'showtime')
  const hasAsymmetricRoles = Boolean(story.roleBriefs && story.roleBriefs.length > 0)
  const hasSeries = Boolean(story.follows)
  const interactionModes = [...new Set(story.scenes.map(({ after }) => after.kind))]

  return {
    hasAnimatedRig,
    has3DStage,
    hasMinigame,
    hasDevices,
    hasCustomTheme,
    hasAsymmetricRoles,
    hasSeries,
    interactionModes,
  }
}
