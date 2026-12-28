import { CaseList, type CasePoster } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useTranslation } from 'react-i18next'
import { useLoaded } from '../creators/useLoaded.ts'

const REQUEST_TIMEOUT_MS = 8_000

async function fetchCases(locale: string): Promise<CasePoster[]> {
  const response = await fetch(`/api/cases?locale=${locale}`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`cases ${response.status}`)
  return CaseList.parse(await response.json()).cases
}

/** The cases of the game in the player's language; `failed` when they could not be loaded. */
export function useCases() {
  const { i18n } = useTranslation()
  const locale = normalizeLocale(i18n.language)
  const [cases] = useLoaded<CasePoster[]>(() => fetchCases(locale), locale)
  return cases
}
