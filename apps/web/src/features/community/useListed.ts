import type { ListedStory } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchListed } from './listings.ts'

interface Listed {
  status: 'loading' | 'ready' | 'failed'
  stories: ListedStory[]
  next: string | null
}

const NOTHING_YET: Listed = { status: 'loading', stories: [], next: null }

/** Stories from other players in the language of the page, a page at a time. */
export function useListed() {
  const { i18n } = useTranslation()
  const locale = normalizeLocale(i18n.language)
  const [listed, setListed] = useState<Listed>(NOTHING_YET)

  useEffect(() => {
    let current = true
    setListed(NOTHING_YET)
    fetchListed(locale).then(
      (page) => current && setListed({ status: 'ready', ...page }),
      () => current && setListed({ ...NOTHING_YET, status: 'failed' }),
    )
    return () => {
      current = false
    }
  }, [locale])

  const { next } = listed
  const loadMore = useCallback(async () => {
    if (!next) return
    setListed((before) => ({ ...before, status: 'loading' }))
    try {
      const page = await fetchListed(locale, next)
      setListed((before) => ({
        status: 'ready',
        stories: [...before.stories, ...page.stories],
        next: page.next,
      }))
    } catch {
      setListed((before) => ({ ...before, status: 'failed' }))
    }
  }, [locale, next])

  return { ...listed, loadMore }
}
