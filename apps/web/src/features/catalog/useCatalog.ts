import type { CatalogListResponse } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { fetchCatalogList } from './catalogApi.ts'

type CatalogState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; catalog: CatalogListResponse }

export function useCatalog(): CatalogState {
  const [state, setState] = useState<CatalogState>({ status: 'loading' })
  useEffect(() => {
    let active = true
    fetchCatalogList().then(
      (catalog) => active && setState({ status: 'ready', catalog }),
      () => active && setState({ status: 'error' }),
    )
    return () => {
      active = false
    }
  }, [])
  return state
}
