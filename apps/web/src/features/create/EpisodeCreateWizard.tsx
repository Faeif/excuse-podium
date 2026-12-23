import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import {
  ALLOWED_CREATE_BACKDROPS,
  CREATE_TEXT_LIMITS,
  type EpisodeActivity,
  type StoryBlockNode,
  validateEpisodeReachability,
} from '@ep/contracts'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { ActivityPanel } from './ActivityPanel.tsx'
import { StoryBoardEditor } from './StoryBoardEditor.tsx'
import {
  deleteEpisode,
  fetchMyEpisodes,
  newDraftIdentity,
  publishDraft,
  type SavedEpisode,
  SaveRejected,
} from './savedEpisodes.ts'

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
const AVATAR_OPTIONS: readonly AssetId[] = [
  'avatar.m4-biz',
  'avatar.f4-chaotic',
  'avatar.x1-cat',
  'avatar.f1-creator',
  'avatar.m1-eng',
  'avatar.f2-cafe',
  'avatar.m2-street',
  'avatar.x2-bot',
]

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
  const [activity, setActivity] = useState<EpisodeActivity | null>(null)
  const [myEpisodes, setMyEpisodes] = useState<SavedEpisode[]>([])
  const [identity, setIdentity] = useState(newDraftIdentity)
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetchMyEpisodes()
      .then((library) => {
        if (!active) return
        setActivity(library)
        setMyEpisodes(library?.episodes.filter((episode) => episode.published) ?? [])
      })
      .catch(() => {
        if (active) setErrorMessage(t('wizard.errorMyEpisodes'))
      })
    return () => {
      active = false
    }
  }, [t])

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

  const handleDelete = async (id: string) => {
    if (confirmingDelete !== id) {
      setConfirmingDelete(id)
      return
    }
    setConfirmingDelete(null)
    setErrorMessage(null)
    try {
      await deleteEpisode(id)
      setMyEpisodes((prev) => prev.filter((episode) => episode.id !== id))
      if (identity.savedId === id) {
        setIdentity(newDraftIdentity())
        setPublishedLink(null)
      }
    } catch {
      setErrorMessage(t('wizard.errorDelete'))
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
      setMyEpisodes((prev) => [saved, ...prev.filter((e) => e.id !== saved.id)])
      setStatusMessage(t('wizard.publishedSuccess'))
    } catch (error) {
      const status = error instanceof SaveRejected ? error.status : 0
      setErrorMessage(t(PUBLISH_ERROR_COPY[status] ?? 'wizard.errorGeneric'))
    } finally {
      setPublishing(false)
    }
  }

  return (
    <Card variant="stage" className="flex flex-col gap-5 p-6">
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
        <div className="flex flex-col gap-4">
          <label htmlFor="draft-idea" className="flex flex-col gap-1.5">
            <span className="font-display text-label font-bold text-marquee">
              {t('wizard.ideaLabel')}
            </span>
            <TextArea
              id="draft-idea"
              rows={3}
              maxLength={CREATE_TEXT_LIMITS.idea}
              value={draft.idea}
              placeholder={t('wizard.ideaPlaceholder')}
              onChange={(e) => setDraft((prev) => ({ ...prev, idea: e.target.value }))}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="primary"
              disabled={generating || draft.idea.trim().length < 4}
              onClick={() => void handleGenerateDraft()}
            >
              {generating ? t('wizard.generating') : t('wizard.generateCta')}
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4 border-t-2 border-ink-soft pt-4 md:grid-cols-2">
            <label htmlFor="draft-title" className="flex flex-col gap-1">
              <span className="font-display text-small font-bold text-cream">
                {t('wizard.titleLabel')}
              </span>
              <Input
                id="draft-title"
                value={draft.title}
                maxLength={CREATE_TEXT_LIMITS.title}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              />
            </label>
            <label htmlFor="draft-tagline" className="flex flex-col gap-1">
              <span className="font-display text-small font-bold text-cream">
                {t('wizard.taglineLabel')}
              </span>
              <Input
                id="draft-tagline"
                value={draft.tagline}
                maxLength={CREATE_TEXT_LIMITS.tagline}
                onChange={(e) => setDraft((prev) => ({ ...prev, tagline: e.target.value }))}
              />
            </label>
          </div>
          <label htmlFor="draft-situation" className="flex flex-col gap-1">
            <span className="font-display text-small font-bold text-cream">
              {t('wizard.situationLabel')}
            </span>
            <TextArea
              id="draft-situation"
              rows={2}
              maxLength={CREATE_TEXT_LIMITS.situation}
              value={draft.situation}
              onChange={(e) => setDraft((prev) => ({ ...prev, situation: e.target.value }))}
            />
          </label>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-5">
          <div>
            <p className="mb-2 font-display text-label font-bold text-marquee">
              {t('wizard.backdropLabel')}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {ALLOWED_CREATE_BACKDROPS.map((bgId, index) => {
                const selected = draft.backdropAssetId === bgId
                return (
                  <Button
                    key={bgId}
                    variant="image"
                    aria-pressed={selected}
                    aria-label={`${t('wizard.backdropLabel')} ${index + 1}`}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, backdropAssetId: bgId }))}
                  >
                    {hasAsset(bgId) && (
                      <img
                        src={assetUrl(bgId, 768)}
                        alt=""
                        className="aspect-video w-full object-cover"
                      />
                    )}
                  </Button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-display text-title font-extrabold text-cream">
              {t('wizard.castHeading')}
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {draft.cast.map((member, idx) => (
                <Card key={member.id} variant="surface" className="flex flex-col gap-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Pill tone={member.role === 'lead' ? 'marquee' : 'logic'}>
                      {member.role === 'lead' ? t('wizard.castLead') : t('wizard.castBubble')}
                    </Pill>
                    {hasAsset(member.portraitAssetId as AssetId) && (
                      <img
                        src={assetUrl(member.portraitAssetId as AssetId, 256)}
                        alt={member.name}
                        className="size-12 rounded-pill border-2 border-marquee object-cover"
                      />
                    )}
                  </div>
                  <label htmlFor={`cast-name-${idx}`} className="flex flex-col gap-1">
                    <span className="text-micro font-bold text-cream-dim">
                      {t('wizard.castName')}
                    </span>
                    <Input
                      id={`cast-name-${idx}`}
                      value={member.name}
                      maxLength={CREATE_TEXT_LIMITS.name}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          cast: prev.cast.map((c, i) =>
                            i === idx ? { ...c, name: e.target.value } : c,
                          ),
                        }))
                      }
                    />
                  </label>
                  <label htmlFor={`cast-bio-${idx}`} className="flex flex-col gap-1">
                    <span className="text-micro font-bold text-cream-dim">
                      {t('wizard.castBio')}
                    </span>
                    <TextArea
                      id={`cast-bio-${idx}`}
                      rows={2}
                      maxLength={CREATE_TEXT_LIMITS.bio}
                      value={member.bio}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          cast: prev.cast.map((c, i) =>
                            i === idx ? { ...c, bio: e.target.value } : c,
                          ),
                        }))
                      }
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {AVATAR_OPTIONS.map((avId, index) => (
                      <Button
                        key={avId}
                        variant="image"
                        aria-pressed={member.portraitAssetId === avId}
                        aria-label={`${t('wizard.castAvatar')} ${index + 1}`}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            cast: prev.cast.map((c, i) =>
                              i === idx ? { ...c, portraitAssetId: avId } : c,
                            ),
                          }))
                        }
                        className="size-11"
                      >
                        {hasAsset(avId) && (
                          <img
                            src={assetUrl(avId, 256)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        )}
                      </Button>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <StoryBoardEditor
          blocks={draft.blocks}
          blockTitles={draft.blockTitles}
          onChange={(blocks, blockTitles) => setDraft((prev) => ({ ...prev, blocks, blockTitles }))}
        />
      )}

      {step === 4 && (
        <div className="flex flex-col gap-4">
          <h3 className="font-display text-title font-extrabold text-cream">
            {t('wizard.publishHeading')}
          </h3>
          <div
            className={`rounded-md border-2 p-4 ${
              validation.valid ? 'border-saved bg-ink text-saved' : 'border-onair bg-ink text-onair'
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

          <section className="border-t-2 border-ink-soft pt-4">
            <h4 className="font-display text-label font-bold text-marquee">
              {t('wizard.myEpisodesHeading')}
            </h4>
            {myEpisodes.length === 0 ? (
              <p className="mt-1 text-small text-cream-dim">{t('wizard.myEpisodesEmpty')}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                {myEpisodes.map((ep) => (
                  <li
                    key={ep.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-ink-soft bg-ink px-3 py-2"
                  >
                    <div className="min-w-0 wrap-anywhere">
                      <span className="font-display text-lead font-bold text-cream">
                        {ep.title ?? t('wizard.untitled')}
                      </span>
                      <p className="font-body text-body text-cream-dim">
                        {t('wizard.remixTotal', {
                          total: ep.remixCount ?? t('wizard.hiddenRemixes'),
                        })}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        size="sm"
                        variant={confirmingDelete === ep.id ? 'danger' : 'secondary'}
                        onClick={() => void handleDelete(ep.id)}
                      >
                        {t(
                          confirmingDelete === ep.id
                            ? 'wizard.deleteConfirm'
                            : 'wizard.deleteEpisode',
                        )}
                      </Button>
                      <Link href={ep.sharePath}>
                        <Button size="sm" variant="secondary">
                          {t('wizard.openEpisode')}
                        </Button>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {activity && <ActivityPanel activity={activity} />}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t-2 border-ink-soft pt-4">
        <Button
          variant="secondary"
          disabled={step === 1}
          onClick={() => onStepChange(Math.max(1, step - 1))}
        >
          {tCommon('common.prevStep')}
        </Button>
        <Button
          variant="primary"
          disabled={step === 4}
          onClick={() => onStepChange(Math.min(4, step + 1))}
        >
          {tCommon('common.nextStep')}
        </Button>
      </div>
    </Card>
  )
}
