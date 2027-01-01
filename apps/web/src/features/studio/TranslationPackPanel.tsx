import type { CreatedStory, SavedStory } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconCheck, IconCoin, IconSparkles } from '../../ui/StudioIcons.tsx'

const ALL_LOCALES = [
  { code: 'th', label: 'TH' },
  { code: 'en', label: 'EN' },
  { code: 'ja', label: 'JA' },
  { code: 'ko', label: 'KO' },
  { code: 'zh-TW', label: 'ZH-TW' },
  { code: 'es', label: 'ES' },
  { code: 'pt-BR', label: 'PT-BR' },
  { code: 'vi', label: 'VI' },
  { code: 'id', label: 'ID' },
] as const

interface SavedTranslationItem {
  locale: string
  title: string
  tagline: string
  payload: {
    synopsis?: string
    openingLine?: string
  }
  source: string
  updatedAt: string
}

/**
 * Optional Multi-Language Localization Panel:
 * - Default = 0 coins (publish in original language; platform can auto-translate popular hits later)
 * - Optional AI Localization: 15 coins/language or 60 coins bundle for all 8 other languages
 * - Free ($0) manual inspection & editing of every language translation!
 */
export function TranslationPackPanel({
  story,
  saved,
  signedIn,
  persist,
}: {
  story: CreatedStory
  saved: SavedStory | null
  signedIn: boolean
  persist: () => Promise<SavedStory | null>
}) {
  const { t } = useTranslation('studio')
  const [items, setItems] = useState<SavedTranslationItem[]>([])
  const [selectedToTranslate, setSelectedToTranslate] = useState<string[]>([])
  const [inspectLocale, setInspectLocale] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editTagline, setEditTagline] = useState('')
  const [editSynopsis, setEditSynopsis] = useState('')
  const [editOpening, setEditOpening] = useState('')
  const [translating, setTranslating] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const otherLocales = ALL_LOCALES.filter((l) => l.code !== story.locale)

  const loadTranslations = useCallback(async (storyId: string) => {
    try {
      const res = await fetch(`/api/my-stories/${encodeURIComponent(storyId)}/translations`, {
        credentials: 'include',
      })
      if (!res.ok) return
      const data = (await res.json()) as { items?: SavedTranslationItem[] }
      if (Array.isArray(data.items)) setItems(data.items)
    } catch {
      // ignore transient network errors
    }
  }, [])

  useEffect(() => {
    if (signedIn && saved?.id) {
      void loadTranslations(saved.id)
    }
  }, [signedIn, saved?.id, loadTranslations])

  const openInspector = (loc: string) => {
    setInspectLocale(loc)
    setStatusMsg(null)
    const found = items.find((x) => x.locale === loc)
    setEditTitle(found?.title ?? '')
    setEditTagline(found?.tagline ?? '')
    setEditSynopsis(found?.payload?.synopsis ?? '')
    setEditOpening(found?.payload?.openingLine ?? '')
  }

  const toggleLocale = (code: string) => {
    setSelectedToTranslate((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code],
    )
  }

  const runAiTranslate = async (locales: string[]) => {
    if (!signedIn || locales.length === 0 || translating) return
    setTranslating(true)
    setStatusMsg(null)
    try {
      const current = await persist()
      if (!current) {
        setStatusMsg(t('v6.i18nSaveFirst'))
        return
      }
      const res = await fetch(`/api/my-stories/${encodeURIComponent(current.id)}/translate`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locales }),
      })
      if (res.status === 402) {
        const body = (await res.json().catch(() => ({}))) as { required?: number }
        setStatusMsg(t('v4.launcher.needCoins', { coins: body.required ?? 15 }))
        return
      }
      if (!res.ok) {
        setStatusMsg(t('v6.i18nTranslateError'))
        return
      }
      const data = (await res.json()) as {
        translated?: Array<{ locale: string }>
        coinsCharged?: number
      }
      await loadTranslations(current.id)
      setSelectedToTranslate([])
      setStatusMsg(
        t('v6.i18nTranslateDone', {
          count: data.translated?.length ?? 0,
          coins: data.coinsCharged ?? 0,
        }),
      )
      if (data.translated?.[0]?.locale) {
        openInspector(data.translated[0].locale)
      }
    } finally {
      setTranslating(false)
    }
  }

  const saveManualEdit = async () => {
    if (!signedIn || !inspectLocale || !editTitle.trim() || savingEdit) return
    setSavingEdit(true)
    setStatusMsg(null)
    try {
      const current = await persist()
      if (!current) return
      const res = await fetch(
        `/api/my-stories/${encodeURIComponent(current.id)}/translations/${encodeURIComponent(inspectLocale)}`,
        {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: editTitle.trim(),
            tagline: editTagline.trim(),
            synopsis: editSynopsis.trim(),
            openingLine: editOpening.trim(),
          }),
        },
      )
      if (!res.ok) {
        setStatusMsg(t('v6.i18nTranslateError'))
        return
      }
      await loadTranslations(current.id)
      setStatusMsg(t('v6.i18nManualSaved', { locale: inspectLocale.toUpperCase() }))
    } finally {
      setSavingEdit(false)
    }
  }

  const quoteCoins = Math.min(60, selectedToTranslate.length * 15)

  return (
    <div className="flex flex-col gap-3 rounded-card border border-cream/[0.1] bg-cream/[0.025] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-small font-semibold text-cream">{t('v6.i18nHeading')}</h3>
          <p className="mt-0.5 text-micro text-cream/55">{t('v6.i18nSubtitle')}</p>
        </div>
        <button
          type="button"
          disabled={!signedIn || translating}
          onClick={() => void runAiTranslate(otherLocales.map((l) => l.code))}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill bg-marquee/15 px-3 py-1.5 text-micro font-semibold text-marquee transition-colors hover:bg-marquee/25 disabled:opacity-40"
        >
          <IconSparkles size={13} />
          <span>{translating ? t('v6.i18nTranslating') : t('v6.i18nAllBundleBtn')}</span>
          <span className="inline-flex items-center gap-0.5 rounded-pill bg-ink/50 px-1.5 py-0.5 font-mono text-micro tabular-nums">
            <IconCoin size={11} />
            60
          </span>
        </button>
      </div>

      {/* 9-Language Status & Click-to-Inspect Pills */}
      <div className="flex flex-wrap gap-1.5">
        {ALL_LOCALES.map((loc) => {
          const isSource = loc.code === story.locale
          const savedItem = items.find((x) => x.locale === loc.code)
          const selected = selectedToTranslate.includes(loc.code)
          const inspecting = inspectLocale === loc.code
          return (
            <div key={loc.code} className="inline-flex items-center rounded-pill bg-ink/80 p-0.5">
              {!isSource && (
                <button
                  type="button"
                  onClick={() => toggleLocale(loc.code)}
                  title={t('v6.i18nSelectForAi')}
                  className={`cursor-pointer rounded-pill px-2 py-1 text-micro font-medium transition-colors ${
                    selected
                      ? 'bg-marquee text-ink'
                      : savedItem
                        ? 'text-saved hover:bg-cream/[0.08]'
                        : 'text-cream/65 hover:text-cream'
                  }`}
                >
                  {savedItem ? (
                    <span className="inline-flex items-center gap-1">
                      <IconCheck size={11} />
                      {loc.label}
                    </span>
                  ) : (
                    loc.label
                  )}
                </button>
              )}
              {isSource && (
                <span className="rounded-pill bg-cream/[0.12] px-2.5 py-1 text-micro font-semibold text-cream">
                  {loc.label} · {t('v6.i18nSourceBadge')}
                </span>
              )}
              {!isSource && (
                <button
                  type="button"
                  onClick={() => openInspector(loc.code)}
                  className={`cursor-pointer rounded-pill px-2 py-1 text-micro transition-colors ${
                    inspecting
                      ? 'bg-cream/[0.16] text-cream'
                      : 'text-cream/45 hover:bg-cream/[0.08] hover:text-cream'
                  }`}
                >
                  {savedItem ? t('v6.i18nInspect') : t('v6.i18nEditManual')}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {selectedToTranslate.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-ink/70 px-3 py-2">
          <span className="text-micro text-cream/75">
            {t('v6.i18nSelectedCount', { count: selectedToTranslate.length })}
          </span>
          <button
            type="button"
            disabled={!signedIn || translating}
            onClick={() => void runAiTranslate(selectedToTranslate)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill bg-marquee px-3 py-1 text-micro font-semibold text-ink hover:opacity-95 disabled:opacity-45"
          >
            <IconSparkles size={12} />
            {t('v6.i18nTranslateSelected', { coins: quoteCoins })}
          </button>
        </div>
      )}

      {/* Free ($0) Language Inspector & Manual Editor */}
      {inspectLocale && (
        <div className="flex flex-col gap-2.5 rounded-md border border-cream/[0.1] bg-ink/75 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption font-semibold text-cream">
              {t('v6.i18nInspectTitle', { locale: inspectLocale.toUpperCase() })}
            </span>
            <button
              type="button"
              onClick={() => setInspectLocale(null)}
              className="cursor-pointer text-micro text-cream/55 hover:text-cream"
            >
              {t('close')}
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder={story.title || t('v4.publish.titleField')}
              className="h-9 rounded-sm bg-cream/[0.04] px-2.5 text-caption text-cream placeholder:text-cream/35 focus:outline-none"
            />
            <input
              value={editTagline}
              onChange={(e) => setEditTagline(e.target.value)}
              placeholder={story.tagline || t('v4.publish.taglineField')}
              className="h-9 rounded-sm bg-cream/[0.04] px-2.5 text-caption text-cream placeholder:text-cream/35 focus:outline-none"
            />
          </div>
          <textarea
            rows={2}
            value={editSynopsis}
            onChange={(e) => setEditSynopsis(e.target.value)}
            placeholder={story.synopsis || t('v6.i18nSynopsisPlaceholder')}
            className="w-full rounded-sm bg-cream/[0.04] p-2.5 text-caption text-cream placeholder:text-cream/35 focus:outline-none"
          />
          <textarea
            rows={2}
            value={editOpening}
            onChange={(e) => setEditOpening(e.target.value)}
            placeholder={t('v6.i18nOpeningPlaceholder')}
            className="w-full rounded-sm bg-cream/[0.04] p-2.5 text-caption text-cream placeholder:text-cream/35 focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!signedIn || !editTitle.trim() || savingEdit}
              onClick={() => void saveManualEdit()}
              className="cursor-pointer rounded-pill bg-cream/[0.14] px-3.5 py-1.5 text-micro font-semibold text-cream hover:bg-cream/[0.22] disabled:opacity-40"
            >
              {savingEdit ? t('save.saving') : t('v6.i18nSaveManualBtn')}
            </button>
          </div>
        </div>
      )}

      {statusMsg && <p className="text-micro text-marquee">{statusMsg}</p>}
    </div>
  )
}
