import { type Locale, partyStory, type SharedEpisode } from '@ep/contracts'
import { getCatalogEpisodeById } from './catalog.ts'
import { getUnchainedWorld } from './unchainedWorlds.ts'

export interface CatalogRoomEpisode {
  episode: SharedEpisode
  /** Server only: the secrets the cast plays with. */
  directorNotes: string
}

/** A catalogue or Unchained Worlds story in the shape a room already knows how to play. */
export function catalogRoomEpisode(id: string, locale: Locale): CatalogRoomEpisode | null {
  const story = getCatalogEpisodeById(id)
  if (!story) {
    const unchained = getUnchainedWorld(id, locale)
    return unchained ? partyStory(id, unchained) : null
  }
  const L = <T>(th: T, en: T): T => (locale === 'th' ? th : en)
  const premise = L(story.hookTh, story.hookEn)
  return {
    episode: {
      shareSlug: story.id,
      backdrop: story.primaryBackdropId,
      cast: story.cast.map((member) => ({
        id: member.id,
        role: member.role === 'lead' ? 'lead' : 'bubble',
        // The stage adds the expression to the picture's name itself.
        asset: member.assetId.replace(/\.neutral$/, ''),
      })),
      text: {
        locale,
        title: L(story.titleTh, story.titleEn),
        tagline: L(story.relationship.initialStatusTh, story.relationship.initialStatusEn),
        situation: premise,
        cast: Object.fromEntries(
          story.cast.map((member) => [
            member.id,
            {
              name: L(member.nameTh, member.nameEn),
              bio: L(member.personalityTh, member.personalityEn),
            },
          ]),
        ),
        blockTitles: {},
      },
      roundSituations: L(story.situationsTh, story.situationsEn).map(
        (problem) => `${premise} ${problem}`,
      ),
    },
    directorNotes: story.directorSecretNotes.join('\n'),
  }
}
