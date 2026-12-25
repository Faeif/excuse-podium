import { PenName } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import file from '../../../../../packages/scenarios/catalog/pen-names.json' with { type: 'json' }

const PEN_NAMES = z.array(PenName).parse(file)

export const penNameById = (id: string) => PEN_NAMES.find((pen) => pen.id === id)
export const penNameOfStory = (story: string) =>
  PEN_NAMES.find(({ stories }) => stories.includes(story))

export const penNameIn = (pen: PenName, language: string) =>
  language.startsWith('th')
    ? { name: pen.nameTh, about: pen.aboutTh }
    : { name: pen.nameEn, about: pen.aboutEn }

/** What a card says under the title of one of our stories. The tick is ours alone. */
export function useByline(story: string): string | null {
  const { t, i18n } = useTranslation('create')
  const pen = penNameOfStory(story)
  return pen ? `${t('creator.byName', { name: penNameIn(pen, i18n.language).name })} ✓` : null
}
