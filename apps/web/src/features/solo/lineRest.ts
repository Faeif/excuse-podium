import type { SoloBeat, VoiceGap } from '@ep/contracts'

const CHOSEN_MS: Record<VoiceGap, number> = { none: 0, quick: 100, long: 900 }
const REST_MS = { comeback: 120, usual: 350, newPlace: 650, thinking: 600, beforeJoke: 800 }
/** How far somebody talks over the end of the line before. */
const CUT_IN_MS = 300

const isCutOff = ({ say, stage }: SoloBeat) =>
  stage?.voice?.gap === 'none' || (!stage?.voice?.gap && /[—–]["”']?$/.test(say))

export const overlapOf = (line: SoloBeat) => (isCutOff(line) ? CUT_IN_MS : 0)

/** How long nobody talks after a line, the way people take turns. */
export function restAfterVoice(line: SoloBeat, next: SoloBeat | undefined): number {
  const chosen = line.stage?.voice?.gap
  if (chosen) return CHOSEN_MS[chosen]
  if (isCutOff(line) || !next) return 0
  if (next.place.name !== line.place.name) return REST_MS.newPlace
  if (/^(?:\([^)]*\)\s*)?(?:…|\.\.)/.test(next.say)) return REST_MS.beforeJoke
  if (/(?:…|\.\.)["”']?$/.test(line.say)) return REST_MS.thinking
  const isReply = next.who !== undefined && next.who !== line.who
  const isHeated = next.pose === 'shocked-rage' || /[!?]["”']?$/.test(line.say)
  return isReply && isHeated ? REST_MS.comeback : REST_MS.usual
}
