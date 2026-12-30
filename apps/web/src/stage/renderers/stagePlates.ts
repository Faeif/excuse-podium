import type { AssetId } from '@ep/assets'
import type { Stage3DPreset } from '@ep/contracts'

/**
 * Shared High-Craft Illustrated Environment Plate library for all 15 Stage3DPreset worlds.
 * Any official or UGC/MCP story selecting a preset automatically gets crisp studio-grade artwork
 * served as cached WebP (0% WebGL overhead on 2D/Pixel stages, or layered under transparent 3D actors).
 */
export const STAGE_PRESET_PLATES: Record<Stage3DPreset, AssetId> = {
  'donut-street': 'backdrop.uw-donut-street',
  'backyard-fence': 'backdrop.uw-backyard-fence',
  'bank-vault': 'backdrop.uw-bank-vault',
  'voxel-meadow': 'backdrop.uw-voxel-meadow',
  'toon-porch': 'backdrop.uw-toon-porch',
  dungeon: 'backdrop.uw-pixel-dungeon',
  'cyber-alley': 'backdrop.uw-cyber-alley',
  courtroom: 'backdrop.uw-courtroom',
  interrogation: 'backdrop.interrogation-room',
  classroom: 'backdrop.classroom-r301',
  rooftop: 'backdrop.rooftop-bar',
  spaceship: 'backdrop.spaceship-bridge',
  cafe: 'backdrop.rainy-cafe',
  'stage-arena': 'backdrop.concert-stage',
  'void-grid': 'backdrop.cyber-bangkok',
}

export function plateForStagePreset(preset: Stage3DPreset | undefined): AssetId | undefined {
  return preset ? STAGE_PRESET_PLATES[preset] : undefined
}
