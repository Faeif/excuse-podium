import type { CreatedScene, CreatedStory } from './createdStory.ts'
import { CREATE_TEXT_LIMITS } from './episode.ts'
import { SharedEpisode } from './episodeV2.ts'
import { quoteLie } from './oldLie.ts'

const ROOM_CAST = 3
const ROOM_ROUNDS = 8
const ROUND_LETTERS = 300

export interface PartyStory {
  episode: SharedEpisode
  /** Server only: the secrets the cast plays with. */
  directorNotes: string
}

const clip = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`

/** What just happened and what is being asked, so a round makes sense to someone who joins there. */
export function roundOf({ lines, after }: CreatedScene): string | null {
  if (after.kind !== 'ask') return null
  const told = lines.findLast(({ who, say }) => !who && say)?.say ?? ''
  return clip([told, after.prompt].filter(Boolean).join(' '), ROUND_LETTERS)
}

function roundsOf({ scenes }: CreatedStory): string[] {
  return scenes.flatMap((scene) => roundOf(scene) ?? []).slice(0, ROOM_ROUNDS)
}

/** A room has three seats for the cast: whoever talks most sits in the middle. */
function roomCastOf({ cast, scenes, endings }: CreatedStory) {
  const spoken = [...scenes, ...endings].flatMap(({ lines }) => lines)
  const linesOf = (id: string) => spoken.filter(({ who }) => who === id).length
  return cast.toSorted((a, b) => linesOf(b.id) - linesOf(a.id)).slice(0, ROOM_CAST)
}

/** Nobody in a room was asked anything before, so the writer's own idea stands in. */
function withoutLies(story: CreatedStory): CreatedStory {
  const idea = JSON.stringify(story.oldLies?.[0]?.ideas[0] ?? '').slice(1, -1)
  return JSON.parse(quoteLie(JSON.stringify(story), idea))
}

/** The same story for a group: each scene that asks something is a round. Nothing if none does. */
export function partyStory(slug: string, written: CreatedStory): PartyStory | null {
  const story = withoutLies(written)
  // Players join a room without an account, so nobody there can say how old they are.
  if (story.adult) return null
  const cast = roomCastOf(story)
  const rounds = roundsOf(story)
  const parsed = SharedEpisode.safeParse({
    shareSlug: slug,
    backdrop: story.scenes[0]?.backdrop,
    ...(story.theme && { theme: story.theme }),
    ...(story.scenes[0]?.stageVisual && { stageVisual: story.scenes[0].stageVisual }),
    ...(story.roleBriefs?.length && { roleBriefs: story.roleBriefs }),
    cast: cast.map(({ id, portrait, visual }, index) => ({
      id,
      role: index === 0 ? 'lead' : 'bubble',
      // The stage adds the expression to the picture's name itself.
      asset: portrait.replace(/\.neutral$/, ''),
      ...(visual && { visual }),
    })),
    text: {
      locale: story.locale,
      title: story.title,
      tagline: story.tagline,
      situation: clip(rounds[0] ?? '', CREATE_TEXT_LIMITS.situation),
      cast: Object.fromEntries(
        cast.map(({ id, name, about }) => [id, { name, bio: clip(about, CREATE_TEXT_LIMITS.bio) }]),
      ),
      blockTitles: {},
    },
    roundSituations: rounds,
  })
  if (!parsed.success) return null
  const secrets = story.cast.flatMap(({ name, secret }) => (secret ? [`${name}: ${secret}`] : []))
  return { episode: parsed.data, directorNotes: secrets.join('\n') }
}
