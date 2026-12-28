import { z } from 'zod'
import type { GameRules } from './scenario.ts'

export const ROOM_PACING_BOUNDS = {
  sabotage: { min: 10, max: 60, step: 5 },
  prep: { min: 15, max: 90, step: 5 },
  record: { min: 10, max: 45, step: 5 },
  sabotagePerJuror: { min: 1, max: 4, step: 1 },
  sabotagePerDefendant: { min: 1, max: 4, step: 1 },
} as const

/** Bounded timer and sabotage card overrides a host may tune before launching a room. */
export const RoomPacing = z
  .object({
    sabotage: z
      .number()
      .int()
      .min(ROOM_PACING_BOUNDS.sabotage.min)
      .max(ROOM_PACING_BOUNDS.sabotage.max),
    prep: z.number().int().min(ROOM_PACING_BOUNDS.prep.min).max(ROOM_PACING_BOUNDS.prep.max),
    record: z.number().int().min(ROOM_PACING_BOUNDS.record.min).max(ROOM_PACING_BOUNDS.record.max),
    sabotagePerJuror: z
      .number()
      .int()
      .min(ROOM_PACING_BOUNDS.sabotagePerJuror.min)
      .max(ROOM_PACING_BOUNDS.sabotagePerJuror.max),
    sabotagePerDefendant: z
      .number()
      .int()
      .min(ROOM_PACING_BOUNDS.sabotagePerDefendant.min)
      .max(ROOM_PACING_BOUNDS.sabotagePerDefendant.max),
  })
  .strict()
export type RoomPacing = z.infer<typeof RoomPacing>

export const STANDARD_PACING: RoomPacing = {
  sabotage: 25,
  prep: 40,
  record: 15,
  sabotagePerJuror: 2,
  sabotagePerDefendant: 2,
}

export function withRoomPacing(rules: GameRules, choice: RoomPacing): GameRules {
  return {
    ...rules,
    seconds: {
      ...rules.seconds,
      sabotage: choice.sabotage,
      prep: choice.prep,
      record: choice.record,
    },
    limits: {
      ...rules.limits,
      sabotagePerJuror: choice.sabotagePerJuror,
      sabotagePerDefendant: choice.sabotagePerDefendant,
    },
  }
}
