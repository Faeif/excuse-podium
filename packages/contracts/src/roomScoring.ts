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

export const STANDARD_SCORING: RoomScoring = {
  voteShare: 15,
  banned: 'normal',
  typing: 'less',
  challenge: 'normal',
  tie: 'close',
}

const BANNED_POINTS = { light: -1, normal: -3, heavy: -5 } as const
const RUNOFF_GAP = { never: 0, close: 30, often: 100 } as const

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
