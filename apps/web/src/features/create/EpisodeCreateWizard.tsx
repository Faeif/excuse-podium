import {
  ALLOWED_CREATE_BACKDROPS,
  type StoryBlockNode,
  validateEpisodeReachability,
} from '@ep/contracts'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { CastStep } from './CastStep.tsx'
import { DraftPreview } from './DraftPreview.tsx'
import { StoryBoardEditor } from './StoryBoardEditor.tsx'
import { StoryStep } from './StoryStep.tsx'
import { newDraftIdentity, publishDraft, SaveRejected } from './savedEpisodes.ts'

export interface DraftCastMember {
  id: string
  name: string
  role: 'lead' | 'bubble'
  bio: string
  portraitAssetId: string
}

export interface CreateDraftState {
  idea: string
  title: string
  tagline: string
  situation: string
  backdropAssetId: string
  cast: DraftCastMember[]
  blocks: StoryBlockNode[]
  blockTitles: Record<string, string>
}

const DRAFT_STORAGE_KEY = 'ep.create.draft.v1'
function buildDefaultDraft(t: (key: string) => string, initialTitle?: string): CreateDraftState {
  return {
    idea: '',
    title: initialTitle ?? t('wizard.defaults.title'),
    tagline: t('wizard.defaults.tagline'),
    situation: t('wizard.defaults.situation'),
    backdropAssetId: ALLOWED_CREATE_BACKDROPS[0],
    cast: [
      {
        id: 'lead-host',
        name: t('wizard.defaults.leadName'),
        role: 'lead',
        bio: t('wizard.defaults.leadBio'),
        portraitAssetId: 'avatar.m4-biz',
      },
      {
        id: 'sidekick-hype',
        name: t('wizard.defaults.hypeName'),
        role: 'bubble',
        bio: t('wizard.defaults.hypeBio'),
        portraitAssetId: 'avatar.f4-chaotic',
      },
      {
        id: 'sidekick-cat',
        name: t('wizard.defaults.catName'),
        role: 'bubble',
        bio: t('wizard.defaults.catBio'),
        portraitAssetId: 'avatar.x1-cat',
      },
    ],
    blocks: [
      { id: 'intro', kind: 'narrator', nextBlockIds: ['scene-1'] },
      { id: 'scene-1', kind: 'scene', nextBlockIds: ['branch-1'], inputMode: 'simultaneous_clip' },
      { id: 'branch-1', kind: 'branch', nextBlockIds: ['ending-saved', 'ending-busted'] },
      { id: 'ending-saved', kind: 'ending', nextBlockIds: [] },
      { id: 'ending-busted', kind: 'ending', nextBlockIds: [] },
    ],
    blockTitles: {
      intro: t('wizard.defaults.blockIntro'),
      'scene-1': t('wizard.defaults.blockScene'),
      'branch-1': t('wizard.defaults.blockBranch'),
      'ending-saved': t('wizard.defaults.blockEndingSaved'),
      'ending-busted': t('wizard.defaults.blockEndingBusted'),
    },
  }
}

// The server may try three writers for up to 10 seconds each.
const DRAFT_TIMEOUT_MS = 35_000
const DRAFT_ERROR_COPY: Record<
  number,
  | 'wizard.errorDraftAuth'
  | 'wizard.errorDisabled'
  | 'wizard.errorSafety'
  | 'wizard.errorDraftLimit'
  | 'wizard.errorDraftUnavailable'
> = {
  401: 'wizard.errorDraftAuth',
  403: 'wizard.errorDisabled',
  422: 'wizard.errorSafety',
  429: 'wizard.errorDraftLimit',
  503: 'wizard.errorDraftUnavailable',
}

const PUBLISH_ERROR_COPY: Record<
  number,
  'wizard.errorAuth' | 'wizard.errorDisabled' | 'wizard.errorSafety' | 'wizard.errorFull'
> = {
  401: 'wizard.errorAuth',
  403: 'wizard.errorDisabled',
  409: 'wizard.errorFull',
  422: 'wizard.errorSafety',
}

export interface EpisodeCreateWizardProps {
  step: number
  onStepChange: (step: number) => void
  remixTitle?: string
  directorNotes: string[]
}

export function EpisodeCreateWizard({
  step,
  onStepChange,
  remixTitle,
  directorNotes,
}: EpisodeCreateWizardProps) {
  const { t, i18n } = useTranslation('create')
  const { t: tCommon } = useTranslation()
  const isEn = i18n.language.startsWith('en')

  const [draft, setDraft] = useState<CreateDraftState>(() => {
    const tr = (k: string) => t(k as never)
    if (typeof window !== 'undefined' && !remixTitle) {
      try {
        const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY)
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<CreateDraftState>
          if (parsed.title && Array.isArray(parsed.blocks) && Array.isArray(parsed.cast)) {
            return { ...buildDefaultDraft(tr), ...parsed }
          }
        }
      } catch {
        // Ignore corrupted local draft
      }
    }
    return buildDefaultDraft(tr, remixTitle)
  })
  const [generating, setGenerating] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [publishedLink, setPublishedLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [identity, setIdentity] = useState(newDraftIdentity)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const timer = setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
      } catch {
        // Ignore quota errors
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [draft])

  const validation = useMemo(() => validateEpisodeReachability(draft.blocks), [draft.blocks])

  const handleGenerateDraft = async () => {
    if (draft.idea.trim().length < 4) return
    setGenerating(true)
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      const res = await fetch('/api/create/draft', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          idea: draft.idea.trim(),
          locale: isEn ? 'en' : 'th',
        }),
        signal: AbortSignal.timeout(DRAFT_TIMEOUT_MS),
      })
      if (!res.ok) {
        setErrorMessage(t(DRAFT_ERROR_COPY[res.status] ?? 'wizard.errorGeneric'))
        return
      }
      const data = (await res.json()) as Partial<CreateDraftState>
      setDraft((prev) => ({
        ...prev,
        title: data.title ?? prev.title,
        tagline: data.tagline ?? prev.tagline,
        situation: data.situation ?? prev.situation,
        backdropAssetId: data.backdropAssetId ?? prev.backdropAssetId,
        cast: data.cast ?? prev.cast,
        blocks: data.blocks ?? prev.blocks,
        blockTitles: data.blockTitles ?? prev.blockTitles,
      }))
      setIdentity(newDraftIdentity())
      setPublishedLink(null)
      setStatusMessage(t('wizard.draftReady'))
    } catch {
      setErrorMessage(t('wizard.errorGeneric'))
    } finally {
      setGenerating(false)
    }
  }

  const handlePublish = async () => {
    if (!validation.valid) return
    setPublishing(true)
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      const saved = await publishDraft({
        draft,
        identity,
        locale: isEn ? 'en' : 'th',
        directorNotes,
      })
      setIdentity((prev) => ({ ...prev, savedId: saved.id }))
      setPublishedLink(saved.sharePath)
      setStatusMessage(t('wizard.publishedSuccess'))
    } catch (error) {
      const status = error instanceof SaveRejected ? error.status : 0
      setErrorMessage(t(PUBLISH_ERROR_COPY[status] ?? 'wizard.errorGeneric'))
    } finally {
      setPublishing(false)
    }
  }

  const showPreview = step === 1 || step === 4

  return (
    <div className={`grid grid-cols-1 gap-6 ${showPreview ? 'lg:grid-cols-[1.9fr_1fr]' : ''}`}>
      <div className="flex min-w-0 flex-col gap-5">
        {statusMessage && (
          <div
            role="status"
            className="rounded-md border-2 border-saved bg-ink px-4 py-2.5 font-display text-small font-bold text-saved"
          >
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-md border-2 border-onair bg-ink px-4 py-2.5 font-display text-small font-bold text-onair"
          >
            {errorMessage}
          </div>
        )}

        {step === 1 && (
          <StoryStep
            draft={draft}
            generating={generating}
            onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
            onGenerate={() => void handleGenerateDraft()}
          />
        )}

        {step === 2 && (
          <CastStep
            cast={draft.cast}
            onChange={(cast) => setDraft((prev) => ({ ...prev, cast }))}
          />
        )}

        {step === 3 && (
          <StoryBoardEditor
            blocks={draft.blocks}
            blockTitles={draft.blockTitles}
            onChange={(blocks, blockTitles) =>
              setDraft((prev) => ({ ...prev, blocks, blockTitles }))
            }
          />
        )}

        {step === 4 && (
          <Card variant="stage" className="flex flex-col gap-4 p-6">
            <h3 className="font-display text-title font-extrabold text-cream">
              {t('wizard.publishHeading')}
            </h3>
            <div
              className={`rounded-md border-2 p-4 ${
                validation.valid
                  ? 'border-saved bg-ink text-saved'
                  : 'border-onair bg-ink text-onair'
              }`}
            >
              <p className="font-display text-label font-extrabold">
                {validation.valid
                  ? t('wizard.validationOk', { count: validation.reachableEndings.length })
                  : t('wizard.validationErrors', { count: validation.errors.length })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="lg"
                disabled={!validation.valid || publishing}
                onClick={() => void handlePublish()}
              >
                {publishing ? t('wizard.publishing') : t('wizard.publishCta')}
              </Button>

              {publishedLink && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const full = `${window.location.origin}${publishedLink}`
                      void navigator.clipboard?.writeText(full)
                      setCopied(true)
                      setTimeout(() => setCopied(false), 1800)
                    }}
                  >
                    {copied ? t('wizard.copiedLink') : t('wizard.copyShareLink')}
                  </Button>
                  <Link href={publishedLink}>
                    <Button variant="saved">{t('wizard.openEpisode')}</Button>
                  </Link>
                </>
              )}
            </div>

            <Link
              href="/episodes/mine"
              className="inline-flex min-h-11 items-center self-start font-display text-label font-bold text-marquee underline"
            >
              {t('wizard.myEpisodesHeading')}
            </Link>
          </Card>
        )}

        <div className="flex items-center justify-between gap-3 border-t-2 border-ink-soft pt-4">
          <Button
            variant="secondary"
            disabled={step === 1}
            onClick={() => onStepChange(Math.max(1, step - 1))}
          >
            {tCommon('common.prevStep')}
          </Button>
          {step < 4 && (
            <Button variant="primary" onClick={() => onStepChange(Math.min(4, step + 1))}>
              {tCommon('common.nextStep')}
            </Button>
          )}
        </div>
      </div>
      {showPreview && <DraftPreview draft={draft} onEditCast={() => onStepChange(2)} />}
    </div>
  )
}
