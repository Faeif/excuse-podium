import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'

const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a 6-digit hex color')
const Id = Slug.max(40)

export const PROP_SLOTS = [
  'none',
  'mic',
  'sword',
  'flashlight',
  'folder',
  'coffee',
  'phone',
  'gavel',
  'glasses',
  'crown',
  'sign',
  'donut',
  'watering-can',
  'sprayer',
  'briefcase',
  'pickaxe',
] as const
export type PropSlot = (typeof PROP_SLOTS)[number]

export const STICKMAN_OUTFITS = [
  'none',
  'hoodie',
  'police',
  'robber-stripes',
  'polo-belt',
  'tshirt-shorts',
  'suit-tie',
  'vest-sarong',
  'lab-coat',
  'streetwear',
] as const
export type StickmanOutfit = (typeof STICKMAN_OUTFITS)[number]

export const STICKMAN_HAIR = [
  'none',
  'spiky',
  'curly',
  'bob-flower',
  'side-part',
  'ponytail',
  'beanie',
  'cop-cap',
  'bandit-mask',
  'voxel-helmet',
] as const
export type StickmanHair = (typeof STICKMAN_HAIR)[number]

export const STICKMAN_EYE_STYLES = [
  'cartoon',
  'heavy-lidded',
  'anime-spark',
  'spiral-dizzy',
  'classic-dot',
] as const
export type StickmanEyeStyle = (typeof STICKMAN_EYE_STYLES)[number]

export const STICKMAN_ACCESSORIES = [
  'none',
  'glasses',
  'cap',
  'crown',
  'tie',
  'horns',
  'halo',
  'scarf',
  'headset',
] as const
export type StickmanAccessory = (typeof STICKMAN_ACCESSORIES)[number]

export const PIXEL_ARCHETYPES = [
  'hero',
  'mage',
  'detective',
  'office',
  'cat',
  'robot',
  'ghost',
  'villain',
] as const
export type PixelArchetype = (typeof PIXEL_ARCHETYPES)[number]

export const STAGE_3D_PRESETS = [
  'courtroom',
  'interrogation',
  'classroom',
  'rooftop',
  'dungeon',
  'cyber-alley',
  'spaceship',
  'cafe',
  'stage-arena',
  'void-grid',
  'backyard-fence',
  'voxel-meadow',
  'bank-vault',
  'toon-porch',
  'donut-street',
] as const
export type Stage3DPreset = (typeof STAGE_3D_PRESETS)[number]

/**
 * Multi-style actor visual config.
 * - `portrait` enhances existing artwork with classic / pngtuber / cutout motion.
 * - `stickman-2d` & `pixel-2d` are zero-cost procedural Canvas 2D renderers (< 1ms/frame).
 * - `blocky-3d` is declarative JSON rendered via lazy-loaded Three.js (never raw GLSL/JS).
 * - `custom-2d` references a sandboxed rig in `story.rigs[]`.
 */
export const ActorVisual = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('portrait'),
      motion: z.enum(['classic', 'pngtuber', 'cutout']).default('classic'),
      bounce: z.number().min(0).max(2).default(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal('stickman-2d'),
      ink: HexColor.default('#111827'),
      accent: HexColor.default('#e11d48'),
      lineWidth: z.number().min(2).max(12).default(5),
      headShape: z.enum(['circle', 'oval', 'square', 'anime-chibi']).default('circle'),
      accessory: z.enum(STICKMAN_ACCESSORIES).default('none'),
      prop: z.enum(PROP_SLOTS).default('none'),
      style: z.enum(['clean', 'sketch', 'neon', 'chalk']).default('clean'),
      outfit: z.enum(STICKMAN_OUTFITS).optional(),
      outfitColor: HexColor.optional(),
      pantsColor: HexColor.optional(),
      hair: z.enum(STICKMAN_HAIR).optional(),
      eyeStyle: z.enum(STICKMAN_EYE_STYLES).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('pixel-2d'),
      palette: z.array(HexColor).min(2).max(8),
      archetype: z.enum(PIXEL_ARCHETYPES).default('hero'),
      prop: z.enum(PROP_SLOTS).default('none'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('blocky-3d'),
      colors: z
        .object({
          head: HexColor,
          torso: HexColor,
          arms: HexColor,
          legs: HexColor,
        })
        .strict(),
      face: z.enum(['classic', 'smug', 'anime', 'visor', 'pixel', 'blank']).default('classic'),
      hat: z
        .enum(['none', 'tophat', 'cap', 'crown', 'helmet', 'horns', 'headphones'])
        .default('none'),
      prop: z.enum(PROP_SLOTS).default('none'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('custom-2d'),
      rigId: Id,
      prop: z.enum(PROP_SLOTS).default('none'),
    })
    .strict(),
  /** Tier-1 client-side 60fps Living Photorealistic Portrait (WebGL UV FaceMesh warp: natural blink, breathing, multi-language FFT lip-sync at $0/turn). */
  z
    .object({
      kind: z.literal('living-portrait'),
      /** Normalized vertical center of eyes (0 = top, 1 = bottom). */
      eyeY: z.number().min(0.15).max(0.65).default(0.34),
      /** Normalized vertical center of mouth (0 = top, 1 = bottom). */
      mouthY: z.number().min(0.35).max(0.85).default(0.56),
      /** Normalized horizontal half-width of mouth warp region. */
      mouthWidth: z.number().min(0.05).max(0.35).default(0.13),
      /** Average blinks per minute (0 disables blinking). */
      blinkRate: z.number().min(0).max(40).default(16),
      /** Subtle 2.5D head breathing amplitude (0..2). */
      breathAmp: z.number().min(0).max(2).default(1),
      /** Acoustic lip-sync jaw-drop gain (0..2). */
      lipSyncGain: z.number().min(0).max(2).default(1),
    })
    .strict(),
  /** Production 3D glTF binary (.glb) or VRM 1.0 humanoid avatar hosted in Content-Addressed Storage (CAS). */
  z
    .object({
      kind: z.literal('model-3d'),
      /** CAS asset ID (`cas.<sha256>`) or safe relative `/api/assets/<id>` reference. */
      assetId: cleanSingleLineText(1, 120),
      format: z.enum(['glb', 'vrm']).default('glb'),
      scale: z.number().min(0.2).max(4).default(1),
      yOffset: z.number().min(-2).max(2).default(0),
      lipSync: z.boolean().default(true),
    })
    .strict(),
])
export type ActorVisual = z.infer<typeof ActorVisual>

/** Default visual starter configs for each renderer kind (shared by Studio UI and MCP). */
export const DEFAULT_ACTOR_VISUALS: Record<
  ActorVisual['kind'],
  (firstRigId?: string) => ActorVisual
> = {
  portrait: () => ({ kind: 'portrait', motion: 'classic', bounce: 1 }),
  'living-portrait': () => ({
    kind: 'living-portrait',
    eyeY: 0.34,
    mouthY: 0.56,
    mouthWidth: 0.13,
    blinkRate: 16,
    breathAmp: 1,
    lipSyncGain: 1,
  }),
  'stickman-2d': () => ({
    kind: 'stickman-2d',
    ink: '#111827',
    accent: '#f5b82e',
    lineWidth: 5,
    headShape: 'circle',
    accessory: 'none',
    prop: 'none',
    style: 'clean',
    outfit: 'hoodie',
    hair: 'spiky',
    eyeStyle: 'cartoon',
  }),
  'pixel-2d': () => ({
    kind: 'pixel-2d',
    palette: ['#1e1b4b', '#facc15', '#38bdf8', '#f8fafc'],
    archetype: 'hero',
    prop: 'sword',
  }),
  'blocky-3d': () => ({
    kind: 'blocky-3d',
    colors: { head: '#fde68a', torso: '#3b82f6', arms: '#fde68a', legs: '#1e293b' },
    face: 'classic',
    hat: 'none',
    prop: 'none',
  }),
  'custom-2d': (firstRigId) => ({
    kind: 'custom-2d',
    rigId: firstRigId ?? 'rig-1',
    prop: 'none',
  }),
  'model-3d': () => ({
    kind: 'model-3d',
    assetId: '',
    format: 'glb',
    scale: 1,
    yOffset: 0,
    lipSync: true,
  }),
}

/** Per-scene backdrop renderer: static image, procedural Canvas 2D layer, or declarative 3D Three.js stage. */
export const StageVisual = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('backdrop') }).strict(),
  z.object({ kind: z.literal('stage-2d'), effectId: Id }).strict(),
  z
    .object({
      kind: z.literal('stage-3d'),
      preset: z.enum(STAGE_3D_PRESETS),
      sky: HexColor.optional(),
      floor: HexColor.optional(),
      fog: z.number().min(0).max(1).default(0.2),
      camera: z.enum(['wide', 'dramatic-low', 'over-shoulder', 'orbit-slow']).default('wide'),
      lighting: z.enum(['day', 'sunset', 'noir', 'neon', 'horror']).default('day'),
    })
    .strict(),
])
export type StageVisual = z.infer<typeof StageVisual>

export const STRESS_RESPONSES = ['fight', 'flight', 'freeze', 'deflect'] as const
export type StressResponse = (typeof STRESS_RESPONSES)[number]

export const TENSION_KINDS = ['rival', 'crush', 'suspect', 'debt', 'secret-ally'] as const
export type TensionKind = (typeof TENSION_KINDS)[number]

/** Pairwise cast-to-cast friction or attraction that informs AI banter and group drama. */
export const CastTension = z
  .object({
    with: Id,
    kind: z.enum(TENSION_KINDS),
    heat: z.number().int().min(1).max(5).default(3),
  })
  .strict()
export type CastTension = z.infer<typeof CastTension>

/**
 * Per-seat private role card for 2-Player Asymmetric Co-op, 1v1 Duel, and Online Social Deduction.
 * Delivered to each player's own phone via existing ApartFrame / SecretGoals channels.
 */
export const RoleBrief = z
  .object({
    seat: z.number().int().min(1).max(16),
    title: cleanSingleLineText(1, 48),
    secret: cleanSingleLineText(1, 240),
    clues: z.array(cleanSingleLineText(1, 140)).max(4).optional(),
  })
  .strict()
export type RoleBrief = z.infer<typeof RoleBrief>
