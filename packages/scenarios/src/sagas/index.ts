import type { CatalogSummaryItem, PublicCatalogEpisode, SagaSpec } from '@ep/contracts'
import sagaI18n from '../../catalog/saga-i18n.json' with { type: 'json' }
import {
  ASTRA_ACADEMY_ID,
  ASTRA_ACADEMY_PUBLIC_EPISODE,
  ASTRA_ACADEMY_SAGA,
  ASTRA_ACADEMY_SUMMARY,
} from './astraAcademy.ts'
import { VELVET_CONTRACT_SAGA } from './saga02VelvetContract.ts'
import { RAIN_BUS_STOP_SAGA } from './saga03RainBusStop.ts'
import { CRIMSON_MASQUERADE_SAGA } from './saga04CrimsonMasquerade.ts'
import { BACKSTAGE_IDOL_SAGA } from './saga05BackstageIdol.ts'
import { VILLAINESS_100_DAYS_SAGA } from './saga06Villainess.ts'
import { MIDNIGHT_IZAKAYA_SAGA } from './saga07MidnightIzakaya.ts'
import { NEON_BANGKOK_SAGA } from './saga08NeonBangkok.ts'
import { LOTUS_PALACE_SAGA } from './saga09LotusPalace.ts'

export * from './astraAcademy.ts'

export interface RegisteredCatalogSaga {
  id: string
  spec: SagaSpec
  summary: CatalogSummaryItem
  episode: PublicCatalogEpisode
}

const CATALOG_SAGAS = new Map<string, RegisteredCatalogSaga>([
  [
    ASTRA_ACADEMY_ID,
    {
      id: ASTRA_ACADEMY_ID,
      spec: ASTRA_ACADEMY_SAGA,
      summary: ASTRA_ACADEMY_SUMMARY,
      episode: ASTRA_ACADEMY_PUBLIC_EPISODE,
    },
  ],
  [VELVET_CONTRACT_SAGA.id, VELVET_CONTRACT_SAGA],
  [RAIN_BUS_STOP_SAGA.id, RAIN_BUS_STOP_SAGA],
  [CRIMSON_MASQUERADE_SAGA.id, CRIMSON_MASQUERADE_SAGA],
  [BACKSTAGE_IDOL_SAGA.id, BACKSTAGE_IDOL_SAGA],
  [VILLAINESS_100_DAYS_SAGA.id, VILLAINESS_100_DAYS_SAGA],
  [MIDNIGHT_IZAKAYA_SAGA.id, MIDNIGHT_IZAKAYA_SAGA],
  [NEON_BANGKOK_SAGA.id, NEON_BANGKOK_SAGA],
  [LOTUS_PALACE_SAGA.id, LOTUS_PALACE_SAGA],
])

export function registerCatalogSaga(entry: RegisteredCatalogSaga): void {
  CATALOG_SAGAS.set(entry.id, entry)
}

export function getCatalogSagaById(id: string): SagaSpec | undefined {
  return CATALOG_SAGAS.get(id)?.spec
}

export function listCatalogSagaIds(): string[] {
  return [...CATALOG_SAGAS.keys()]
}

const SAGA_I18N = sagaI18NMap()
function sagaI18NMap() {
  return sagaI18n as Record<
    string,
    Record<
      string,
      {
        title?: string
        hook?: string
        trope?: string
        initialStatus?: string
        act1Header?: string
        act1Desc?: string
        act1LeadLine?: string
      }
    >
  >
}

export function listCatalogSagaSummaries(): CatalogSummaryItem[] {
  return [...CATALOG_SAGAS.values()].map((entry) => {
    const localized = SAGA_I18N[entry.id]
    return localized ? { ...entry.summary, localized } : entry.summary
  })
}

export function getCatalogSagaPublicEpisode(id: string): PublicCatalogEpisode | null {
  const entry = CATALOG_SAGAS.get(id)
  if (!entry) return null
  const localized = SAGA_I18N[id]
  return localized ? { ...entry.episode, localized } : entry.episode
}
