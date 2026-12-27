import {
  DeckContent,
  episodeSituations,
  type Locale,
  type RoomSnapshot,
  type SharedEpisode,
  StageContent,
  StageSpec,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import enDeck from '../../../packages/scenarios/deck/en.json' with { type: 'json' }
import thDeck from '../../../packages/scenarios/deck/th.json' with { type: 'json' }

const specs = import.meta.glob('../../../packages/scenarios/stages/*/stage.json', {
  eager: true,
  import: 'default',
})
const texts = import.meta.glob('../../../packages/scenarios/stages/*/{th,en}.json', {
  eager: true,
  import: 'default',
})

export type StageView = { spec: StageSpec; text: StageContent }

export const gameDecks: Record<Locale, DeckContent> = {
  th: DeckContent.parse(thDeck),
  en: DeckContent.parse(enDeck),
}

const DEFAULT_STAGE_ID = 'classroom-r301'

const viewsIn = (locale: Locale): StageView[] =>
  Object.entries(specs)
    .map(([path, raw]) => ({
      spec: StageSpec.parse(raw),
      text: StageContent.parse(texts[path.replace('stage.json', `${locale}.json`)]),
    }))
    .sort((a, b) => {
      if (a.spec.id === DEFAULT_STAGE_ID) return -1
      if (b.spec.id === DEFAULT_STAGE_ID) return 1
      return a.spec.id.localeCompare(b.spec.id)
    })

const views: Record<Locale, StageView[]> = { th: viewsIn('th'), en: viewsIn('en') }

/** The words of a stage exist per language, so nobody gets them without saying which one. */
export const stagesIn = (language: string): StageView[] => views[normalizeLocale(language)]
export const stageSpecs: StageSpec[] = views.th.map(({ spec }) => spec)

type RoomStage = Pick<RoomSnapshot, 'stageId' | 'customEpisode' | 'locale'>

const createdSituations = (episode: SharedEpisode): Record<string, string> =>
  Object.fromEntries(episodeSituations(episode).map((text, index) => [`s${index + 1}`, text]))

function createdStageView(episode: SharedEpisode): StageView {
  const { shareSlug: id, backdrop, cast, text } = episode
  const situations = createdSituations(episode)
  return {
    spec: { id, backdrop, cast, situations: Object.keys(situations) },
    text: {
      title: text.title,
      tagline: text.tagline,
      cast: Object.fromEntries(
        Object.entries(text.cast).map(([castId, { name, bio }]) => [
          castId,
          { name, criterion: bio },
        ]),
      ),
      situations,
      words: { must: [], banned: [] },
    },
  }
}

export function stageViewFor({ stageId, customEpisode, locale }: RoomStage): StageView | undefined {
  if (customEpisode) return createdStageView(customEpisode)
  const stages = stagesIn(locale)
  return stages.find((stage) => stage.spec.id === stageId) ?? stages[0]
}

export function situationText(
  room: RoomStage & Pick<RoomSnapshot, 'situationId'>,
): string | undefined {
  if (room.customEpisode) {
    return createdSituations(room.customEpisode)[room.situationId ?? 's1']
  }
  if (!room.situationId) return undefined
  return stagesIn(room.locale).find((stage) => stage.spec.id === room.stageId)?.text.situations[
    room.situationId
  ]
}

export function stageTwistsFor(
  room: Pick<RoomSnapshot, 'stageId' | 'customEpisode' | 'locale'>,
): readonly { id: string; text: string }[] {
  if (!room.customEpisode) {
    const stageTwists = stagesIn(room.locale).find((stage) => stage.spec.id === room.stageId)?.text
      .twists
    if (stageTwists && stageTwists.length > 0) return stageTwists
  }
  return gameDecks[room.locale].twists.slice(0, 4)
}

export function twistText(
  room: Pick<RoomSnapshot, 'twistId' | 'locale'> & { stageId?: string },
): string | undefined {
  if (!room.twistId) return undefined
  if (room.stageId) {
    const stageTwist = stagesIn(room.locale)
      .find((stage) => stage.spec.id === room.stageId)
      ?.text.twists?.find((twist) => twist.id === room.twistId)
    if (stageTwist) return stageTwist.text
  }
  return gameDecks[room.locale].twists.find((twist) => twist.id === room.twistId)?.text
}
