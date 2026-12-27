import {
  type Locale,
  partsOf,
  readSpeakerVoiceName,
  readVoiceName,
  type SoloBeat,
  type VoiceStaging,
} from '@ep/contracts'
import type { StoryVoices } from '@ep/scenarios'

const PAUSE = '[pause]'
/** Only a short action is the speaker's own. Longer ones tell what happens around them. */
const LONGEST_ACTION = 40
const LONGEST_LAST_ACTION = 24

type Way = Pick<VoiceStaging, 'tone' | 'sound'>

const tagsOf = ({ tone, sound }: Way, { tones, sounds }: StoryVoices) =>
  [sound && sounds[sound], tone && tones[tone]].filter((tag) => tag !== undefined)

/** Nothing in brackets or marked up is ever read out. */
const wordsOnly = (text: string) =>
  text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/["“”<>*_#[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Whole words only: a Thai word goes on when a vowel or a tone mark follows. */
const names = (action: string, words: readonly string[]) =>
  words.some((word) =>
    new RegExp(`(?<![a-z])${word}(?![\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])`, 'i').test(action),
  )

/** What somebody does while talking, as the voice should do it. */
function actionTag(action: string, isLast: boolean, voices: StoryVoices): string | undefined {
  if (action.length > (isLast ? LONGEST_LAST_ACTION : LONGEST_ACTION)) return undefined
  const found = voices.actions.find(({ words }) => names(action, words))
  if (!found) return undefined
  // A way of talking needs words to come, and so does a silence.
  if (isLast) return found.sound && voices.sounds[found.sound]
  return found.pause ? PAUSE : tagsOf(found, voices)[0]
}

function pick<T>(from: readonly T[], line: string, skip: (item: T) => boolean): T | undefined {
  let sum = 0
  for (const letter of line) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 9973
  const chosen = from[sum % from.length]
  return chosen && skip(chosen) ? from[(sum + 1) % from.length] : chosen
}

/**
 * The words of a line with directions for the voice, or nothing when there is nothing to say.
 * What the creator chose comes first, then what the line says they do, then their face.
 */
export function directWords(
  { who, say, pose, stage }: Pick<SoloBeat, 'who' | 'say' | 'pose' | 'stage'>,
  voices: StoryVoices,
  { manner, lastTag }: { manner?: Way['tone'] | undefined; lastTag?: string | undefined } = {},
): { text: string; tag?: string | undefined } | null {
  const written = partsOf(say)
  // All a storyteller does is tell, so a line that is only scenery is theirs to read.
  const isScenery = !who && written.every(({ kind }) => kind === 'done')
  const parts = isScenery ? written.map((part) => ({ ...part, kind: 'said' as const })) : written
  const said = parts.filter(({ kind }) => kind === 'said').map(({ text }) => wordsOnly(text))
  if (!/[\p{L}\p{N}]/u.test(said.join(''))) return null
  const chosen = tagsOf(stage?.voice ?? {}, voices)
  if (!who) return { text: [...chosen, ...said].join(' ').trim() }

  const lastWords = parts.findLastIndex(({ kind }) => kind === 'said')
  const firstWords = parts.findIndex(({ kind }) => kind === 'said')
  const script = parts.flatMap(({ kind, text }, index) => {
    if (kind === 'said') return wordsOnly(text) || []
    if (chosen.length > 0 && index < firstWords) return []
    return actionTag(text, index > lastWords, voices) ?? []
  })
  if (chosen.length > 0) return { text: [...chosen, ...script].join(' '), tag: chosen[0] }
  const own = manner && voices.tones[manner]
  if (script.some((part) => part.startsWith('['))) {
    const isDirected = script[0]?.startsWith('[')
    return { text: [!isDirected && own, ...script].filter(Boolean).join(' ') }
  }

  const isRepeat = (way: Way) => lastTag !== undefined && tagsOf(way, voices)[0] === lastTag
  const way = pick((pose && voices.poses[pose]) ?? [], say, isRepeat)
  const [tag = own] = way ? tagsOf(way, voices) : []
  return { text: [tag, ...script].filter(Boolean).join(' '), tag }
}

/** A line that is said over a radio or a phone, when nobody chose where it comes from. */
export function throughOf(say: string, { places }: StoryVoices): VoiceStaging['through'] {
  const acts = partsOf(say).filter(({ kind }) => kind === 'done')
  return places.find(({ words }) => acts.some(({ text }) => names(text, words)))?.through
}

export interface Speaker {
  voice: string
  manner?: Way['tone'] | undefined
  speed?: number | undefined
}

/** Whose voice a character has: cloned voice, explicit catalog speaker, or portrait (locale-aware). */
export function speakerFor(
  { portrait = '', voice }: { portrait?: string | undefined; voice?: string | undefined },
  { portraits, speakers }: StoryVoices,
  cloned: readonly string[] = [],
  locale: Locale = 'th',
): Speaker | undefined {
  const own = readVoiceName(voice)
  if (own && cloned.includes(own)) return { voice: own }
  const direct = readSpeakerVoiceName(voice)
  if (direct && speakers.some(({ id }) => id === direct)) return { voice: direct }
  const entry = portraits[voice ?? ''] ?? portraits[portrait]
  if (!entry) return undefined
  return {
    voice: locale === 'en' ? (entry.enVoice ?? entry.voice) : entry.voice,
    ...(entry.manner && { manner: entry.manner }),
    ...(entry.speed !== undefined && { speed: entry.speed }),
  }
}
