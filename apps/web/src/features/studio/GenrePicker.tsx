import { CATALOG_SEASONS, type CatalogSeasonId } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { useCatalog } from '../catalog/useCatalog.ts'
import { useStudioContext } from './studioContext.ts'

const NONE = 'none'

/** Where people find the story, next to the ones of the game. */
export function GenrePicker() {
  const { t, i18n } = useTranslation('studio')
  const { catalog } = useCatalog()
  const { story, edit } = useStudioContext()
  if (!catalog) return null
  const titleOf = (id: CatalogSeasonId) => {
    const season = catalog.seasons.find((one) => one.id === id)
    return season ? pickLocale(i18n.language, season.titleTh, season.titleEn) : id
  }
  return (
    <Picker<CatalogSeasonId | typeof NONE>
      label={t('publish.genre')}
      value={story.genre ?? NONE}
      options={[
        { value: NONE, label: t('publish.genreNone') },
        ...CATALOG_SEASONS.map((value) => ({ value, label: titleOf(value) })),
      ]}
      onPick={(genre) => edit(({ genre: _, ...now }) => (genre === NONE ? now : { ...now, genre }))}
    />
  )
}
