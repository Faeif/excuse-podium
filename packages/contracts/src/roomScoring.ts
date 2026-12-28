import { z } from 'zod'
import { type GameRules, JudgeStyle } from './scenario.ts'

/** What a host may change about how a room is won, before the game starts. */
export const RoomScoring = z
  .object({
    /** How much of the total comes from votes, in percent. The judges give the rest. */
    voteShare: z.number().int().min(0).max(100),
    /** How much a banned word costs. */
    banned: z.enum(['light', 'normal', 'heavy']),
    /** Whether typing an excuse is worth as much as saying it. */
    typing: z.enum(['less', 'equal']),
    challenge: z.enum(['normal', 'double']),
    /** When the two best go to a final vote. */
    tie: z.enum(['never', 'close', 'often']),
    judges: JudgeStyle.optional(),
  })
  .strict()
export type RoomScoring = z.infer<typeof RoomScoring>

export const SCORE_MAX_TOTAL = 100
export const JUDGES_MAX_TOTAL = 60

export const STANDARD_SCORING: RoomScoring = {
  voteShare: 15,
  banned: 'normal',
  typing: 'less',
  challenge: 'normal',
  tie: 'close',
}

const BANNED_POINTS = { light: -3, normal: -5, heavy: -10 } as const
const RUNOFF_GAP = { never: 0, close: 3, often: 10 } as const

/** Converts a judge's 0..10 raw rating into integer points on the 60-point judge pool (20 each for 3 judges). */
export function judgePointScale(judgeCount: number): number {
  return Math.round(JUDGES_MAX_TOTAL / Math.max(1, judgeCount))
}

export function judgeScoreToPoints(score0to10: number, judgeCount: number): number {
  const cap = judgePointScale(judgeCount)
  const clamped = Math.max(0, Math.min(10, score0to10))
  return Math.max(0, Math.min(cap, Math.round((clamped / 10) * cap)))
}

export function withRoomScoring(rules: GameRules, choice: RoomScoring): GameRules {
  const { points, scoring } = rules
  const { voice } = scoring.inputMultipliers
  return {
    ...rules,
    points: {
      ...points,
      banned: BANNED_POINTS[choice.banned],
      challenge: points.challenge * (choice.challenge === 'double' ? 2 : 1),
    },
    scoring: {
      ...scoring,
      aiWeight: (100 - choice.voteShare) / 100,
      crowdWeight: choice.voteShare / 100,
      runoffGap: RUNOFF_GAP[choice.tie],
      ...(choice.judges && { judges: choice.judges }),
      ...(choice.typing === 'equal' && {
        inputMultipliers: { ...scoring.inputMultipliers, text: voice },
      }),
    },
  }
}
