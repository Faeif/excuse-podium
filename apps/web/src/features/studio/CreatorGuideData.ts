import { BOX_STYLES, DEVICE_KINDS, SKILL_IDS, STAGE_3D_PRESETS, TALK_MODES } from '@ep/contracts'
import { STORY_TOOLS } from '@ep/contracts/story-tools'

export interface TourStep {
  id: string
  stepNumber: number
  titleKey: string
  bodyKey: string
  chips: readonly string[]
}

export interface PromptTemplate {
  id: string
  titleKey: string
  bodyKey: string
  badge: string
}

export const CREATOR_TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'modes',
    stepNumber: 1,
    titleKey: 'guide.tour.step1Title',
    bodyKey: 'guide.tour.step1Body',
    chips: ['Solo', '3-Part Saga', '2P Co-op / Duel', 'Party 3–16', 'Social Deduction'],
  },
  {
    id: 'theme',
    stepNumber: 2,
    titleKey: 'guide.tour.step2Title',
    bodyKey: 'guide.tour.step2Body',
    chips: BOX_STYLES,
  },
  {
    id: 'actors',
    stepNumber: 3,
    titleKey: 'guide.tour.step3Title',
    bodyKey: 'guide.tour.step3Body',
    chips: ['portrait (PNGTuber/Cutout)', 'stickman-2d (IK)', 'pixel-2d', 'blocky-3d', 'custom-2d'],
  },
  {
    id: 'interactions',
    stepNumber: 4,
    titleKey: 'guide.tour.step4Title',
    bodyKey: 'guide.tour.step4Body',
    chips: ['choice + timerSec', 'talk (multi-outcome)', 'evidence', 'input', 'slider', 'minigame'],
  },
  {
    id: 'devices',
    stepNumber: 5,
    titleKey: 'guide.tour.step5Title',
    bodyKey: 'guide.tour.step5Body',
    chips: DEVICE_KINDS,
  },
  {
    id: 'mcp',
    stepNumber: 6,
    titleKey: 'guide.tour.step6Title',
    bodyKey: 'guide.tour.step6Body',
    chips: ['read_skill (22)', 'set_theme', 'put_actor_rig', 'put_widget', 'play_test'],
  },
]

export const MCP_TOOL_CATALOG = Object.entries(STORY_TOOLS).map(([name, def]) => ({
  name,
  description: def.description,
}))

export const ALL_SKILLS = SKILL_IDS
export const ALL_3D_PRESETS = STAGE_3D_PRESETS
export const ALL_TALK_MODES = TALK_MODES

export const STARTER_PROMPTS: readonly PromptTemplate[] = [
  {
    id: 'courtroom',
    titleKey: 'guide.prompts.courtroom',
    bodyKey: 'guide.prompts.body.courtroom',
    badge: 'courtroom · 2.5D Hybrid',
  },
  {
    id: 'coop-bomb',
    titleKey: 'guide.prompts.coopBomb',
    bodyKey: 'guide.prompts.body.coopBomb',
    badge: '2P Co-op · terminal',
  },
  {
    id: 'stickman-boss',
    titleKey: 'guide.prompts.stickmanBoss',
    bodyKey: 'guide.prompts.body.stickmanBoss',
    badge: 'stickman-2d · comic-bubble',
  },
  {
    id: 'cyber-barista',
    titleKey: 'guide.prompts.cyberBarista',
    bodyKey: 'guide.prompts.body.cyberBarista',
    badge: 'pixel-2d · vn-classic',
  },
  {
    id: 'roblox-doors',
    titleKey: 'guide.prompts.robloxDoors',
    bodyKey: 'guide.prompts.body.robloxDoors',
    badge: 'Party >2 · blocky-3d',
  },
  {
    id: 'spyfall',
    titleKey: 'guide.prompts.spyfall',
    bodyKey: 'guide.prompts.body.spyfall',
    badge: 'Social Deduction · 3–8P',
  },
]
