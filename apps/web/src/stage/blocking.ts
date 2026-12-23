export interface StageMark {
  id: string
  /** Offset from centre stage, in percent of the stage width. */
  x: number
  scale: number
  front: boolean
}

const BEHIND_X = [-34, 34, -44, 44, -22] as const

/** Decides where everyone stands, so the audience always knows who is talking. */
export function blockScene(ids: readonly string[], speakerId: string | null): StageMark[] {
  if (ids.length <= 2) {
    return ids.map((id, index) => {
      const front = speakerId === null || id === speakerId
      const x = ids.length === 1 ? 0 : index === 0 ? -22 : 22
      return { id, x, scale: front ? 1 : 0.86, front }
    })
  }
  const lead = speakerId ?? ids[0]
  const behind = ids.filter((id) => id !== lead)
  return ids.map((id) => {
    if (id === lead) return { id, x: 0, scale: 1, front: true }
    return { id, x: BEHIND_X[behind.indexOf(id) % BEHIND_X.length] ?? 0, scale: 0.68, front: false }
  })
}
