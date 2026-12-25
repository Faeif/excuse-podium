import {
  type CreatedStory,
  compareScores,
  type RoomSnapshot,
  type RoomStory,
  roundOf,
  type SoloTurnResponse,
} from '@ep/contracts'
import { createdSoloStory, loadSoloRules, loadStoryVoices } from '@ep/scenarios'
import { InvalidSoloMoveError, playSoloTurn } from './soloPlay.ts'
import { voiceBeats, writtenLines } from './soloVoice.ts'

interface StoryMap {
  story: CreatedStory
  version: number
  /** The voices its creator cloned that can be used. */
  voices?: readonly string[]
}
type Beats = SoloTurnResponse['beats']
/** Gives the lines of a turn their voices. */
export type SpeakLines = (map: StoryMap, turn: SoloTurnResponse) => Beats

export const withVoices =
  (secret: string): SpeakLines =>
  ({ story, voices: cloned }, { beats }) => {
    const solo = createdSoloStory(story)
    const speakers = { cast: solo.cast, voices: loadStoryVoices(), cloned, locale: story.locale }
    return voiceBeats(beats, { ...speakers, secret }, writtenLines(solo))
  }
export type FindStoryMap = (slug: string, version?: number) => Promise<StoryMap | null>
export interface StoryMaps {
  find: FindStoryMap
  speak: SpeakLines
}

/** The room has already judged the excuse, so the character only follows. */
const MADE_UP_MIND = { judge: 'ai', rounds: 1, strictness: 'normal' } as const
const SURE = 99

/** Everybody in the room gets this over and over, so the creator's own effects stay out. */
function forRoom(map: StoryMap, turn: SoloTurnResponse, speak: SpeakLines): SoloTurnResponse {
  const beats = speak(map, turn).map(({ stage, ...beat }) => {
    if (!stage) return beat
    const { own: _, ...rest } = stage
    return { ...beat, stage: rest }
  })
  return { ...turn, beats }
}

function follower({ story }: StoryMap, isBelieved: boolean) {
  const { effects: _, ...map } = story
  const solo = createdSoloStory({ ...map, rules: MADE_UP_MIND, words: { must: [], banned: [] } })
  const mind = { line: '', sway: isBelieved ? SURE : -SURE, leansTo: null }
  return (move: Parameters<typeof playSoloTurn>[1]) =>
    playSoloTurn(solo, move, loadSoloRules(), async () => mind)
}

const sceneAt = ({ story }: StoryMap, { state }: SoloTurnResponse) =>
  story.scenes.find(({ id }) => `q-${id}` === state.nodeId)

const open = (map: StoryMap) => follower(map, true)({ kind: 'start' })

/** Puts the question the story has come to in front of the room. */
function ask(room: RoomSnapshot, map: StoryMap, at: SoloTurnResponse): RoomSnapshot {
  const scene = sceneAt(map, at)
  const question = scene && roundOf(scene)
  if (!room.customEpisode || !question) return room
  // A question on its own can be too short to stand as a round.
  const text = question.length < 8 ? `${map.story.title}: ${question}` : question
  return { ...room, customEpisode: { ...room.customEpisode, roundSituations: [text] } }
}

/** A new room starts where the story does. Without a question to begin with there is no map to follow. */
export async function openStory(
  room: RoomSnapshot,
  map: StoryMap,
  speak: SpeakLines,
): Promise<RoomSnapshot> {
  const turn = await open(map)
  if (turn.next.kind !== 'answer') return room
  const story: RoomStory = { version: map.version, round: 0, turn: forRoom(map, turn, speak) }
  return { ...ask(room, map, turn), story }
}

/** Without a character to convince, the best excuse takes the way that helps most, and a bad one the worst. */
function wayOf(map: StoryMap, at: SoloTurnResponse, isBelieved: boolean) {
  const after = sceneAt(map, at)?.after
  if (after?.kind !== 'ask' || at.next.kind !== 'answer') throw new InvalidSoloMoveError()
  // Everybody looks at the same place together, so whatever lies there has been seen.
  const seen = at.beats.flatMap(({ place }) => place.things?.map(({ id }) => id) ?? [])
  const state = { ...at.state, clues: [...new Set([...at.state.clues, ...seen])].slice(0, 100) }
  const helps = ({ index }: { index: number }) =>
    Object.values(after.options[index]?.change ?? {}).reduce((sum, value) => sum + value, 0)
  if (after.say) return { kind: 'say' as const, state, text: '…' }
  const ways = at.next.options.toSorted((a, b) => helps(b) - helps(a))
  const way = ways.at(isBelieved ? 0 : -1)
  if (!way) throw new InvalidSoloMoveError()
  return { kind: 'choice' as const, state, option: way.index }
}

async function carryOn(
  map: StoryMap,
  told: RoomStory,
  champion: RoomStory['champion'],
  speak: SpeakLines,
): Promise<RoomStory> {
  const at = told.again ?? told.turn
  const believed = (champion?.points ?? 0) >= loadSoloRules().roomPass
  const turn = await follower(map, believed)(wayOf(map, at, believed))
  const [answer, ...beats] = turn.beats
  const prompt = at.next.kind === 'answer' ? at.next.prompt : ''
  // The first line is the player's own words, and those the room has just heard.
  const shown = beats.length > 0 || !answer ? beats : [{ say: prompt, place: answer.place }]
  return {
    version: told.version,
    round: told.round + 1,
    turn: forRoom(map, { ...turn, beats: shown }, speak),
    believed,
    ...(champion && { champion }),
    ...(turn.next.kind === 'ending' && { again: forRoom(map, await open(map), speak) }),
  }
}

function championOf({ players, scores }: RoomSnapshot): RoomStory['champion'] {
  const [best] = scores.toSorted(compareScores)
  const name = players.find(({ id }) => id === best?.playerId)?.displayName
  return best && name ? { name, points: best.totalScore } : undefined
}

/** After a round, the best excuse decides where the story goes. A story that is gone stops moving. */
export async function followStory(
  next: RoomSnapshot,
  played: RoomSnapshot,
  { find, speak }: StoryMaps,
): Promise<RoomSnapshot> {
  const { story: told, ...room } = next
  if (!told) return next
  const map = await find(next.stageId, told.version)
  if (!map) return room
  try {
    const story = await carryOn(map, told, championOf(played), speak)
    return { ...ask(room, map, story.again ?? story.turn), story }
  } catch (error) {
    if (error instanceof InvalidSoloMoveError) return room
    throw error
  }
}
