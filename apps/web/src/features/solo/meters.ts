import type { MeterLook, SoloTurnResponse } from '@ep/contracts'

export type ShownMeter = SoloTurnResponse['meters'][number]

/** Below this a meter asks for attention. */
const LOW = 20

export const LOOKS: Record<MeterLook, string> = {
  heart: '💗',
  trust: '🤝',
  laugh: '😂',
  calm: '😌',
  anger: '😡',
  fear: '😱',
  secret: '🤫',
  rumour: '📣',
  crowd: '👀',
  money: '💰',
  time: '⏳',
  clue: '🔎',
  courage: '🔥',
  team: '🙌',
  skill: '⭐',
}
export const lookOf = ({ look }: { look?: MeterLook | undefined }) => (look ? LOOKS[look] : '🎯')

export const FILL = ['bg-drama', 'bg-chaos', 'bg-logic'] as const

/** Where a meter stands, in the words a player thinks in. */
export function standingOf({ value, goal }: Pick<ShownMeter, 'value' | 'goal'>) {
  if (value >= goal) return { key: 'reached', left: 0 } as const
  return { key: value <= LOW ? 'low' : 'left', left: goal - value } as const
}

/** It got to the flag with this answer. */
export const justReached = ({ value, goal, change }: ShownMeter) =>
  value >= goal && value - change < goal
