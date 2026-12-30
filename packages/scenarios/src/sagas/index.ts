import type { CatalogSummaryItem, PublicCatalogEpisode, SagaSpec } from '@ep/contracts'
import {
  ASTRA_ACADEMY_ID,
  ASTRA_ACADEMY_PUBLIC_EPISODE,
  ASTRA_ACADEMY_SAGA,
  ASTRA_ACADEMY_SUMMARY,
} from './astraAcademy.ts'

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

export function listCatalogSagaSummaries(): CatalogSummaryItem[] {
  return [...CATALOG_SAGAS.values()].map((entry) => entry.summary)
}

export function getCatalogSagaPublicEpisode(id: string): PublicCatalogEpisode | null {
  return CATALOG_SAGAS.get(id)?.episode ?? null
}
