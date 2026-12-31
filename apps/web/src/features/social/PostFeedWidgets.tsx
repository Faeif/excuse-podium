import { assetUrl, hasAsset } from '@ep/assets'
import { type CreatorPostItem, type ListedStory, type PostKind, resolveBcp47 } from '@ep/contracts'
import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { useSession } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import {
  IconChat,
  IconCheck,
  IconFilm,
  IconHeart,
  IconPlus,
  IconSearch,
  IconSend,
  IconTrash,
  IconX,
} from '../../ui/ExploreIcons.tsx'
import { useCatalog } from '../catalog/useCatalog.ts'
import { CommentSection } from './CommentSection.tsx'
import {
  createPost,
  deletePost,
  reportSocialItem,
  togglePostHeart,
  uploadSocialImage,
} from './socialApi.ts'

const POST_KINDS: readonly PostKind[] = ['update', 'release', 'teaser']

interface PickedStory {
  kind: 'catalog' | 'story'
  id: string
  title: string
  backdrop?: string | undefined
}

export function PostComposer({
  onCreated,
  ownStories = [],
}: {
  onCreated: (post: CreatorPostItem) => void
  ownStories?: readonly ListedStory[]
}) {
  const { t, i18n } = useTranslation()
  const { catalog } = useCatalog()
  const [body, setBody] = useState('')
  const [kind, setKind] = useState<PostKind>('update')
  const [media, setMedia] = useState<Array<{ assetId: string; url: string }>>([])
  const [uploading, setUploading] = useState(false)
  const [attached, setAttached] = useState<PickedStory | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onPickFile(file: File | undefined) {
    if (!file || media.length >= 2) return
    setUploading(true)
    setError(null)
    try {
      const up = await uploadSocialImage(file, 'post-image')
      setMedia((prev) => [...prev, { assetId: up.assetId, url: up.url }].slice(0, 2))
    } catch {
      setError(t('social.posts.uploadFailed'))
    } finally {
      setUploading(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!body.trim() || posting) return
    setPosting(true)
    setError(null)
    try {
      const post = await createPost({
        body: body.trim(),
        kind,
        mediaAssetIds: media.map((m) => m.assetId),
        ...(attached ? { attachedStoryKind: attached.kind, attachedStoryId: attached.id } : {}),
      })
      onCreated(post)
      setBody('')
      setMedia([])
      setAttached(null)
    } catch {
      setError(t('social.posts.postFailed'))
    } finally {
      setPosting(false)
    }
  }

  return (
    <>
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="flex flex-col gap-3 rounded-card border-2 border-cream/15 bg-ink-soft p-4"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {POST_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`cursor-pointer rounded-pill border px-2.5 py-1 font-display text-micro font-bold transition-colors ${
                kind === k
                  ? 'border-marquee bg-marquee text-ink'
                  : 'border-cream/15 bg-ink text-cream-dim hover:text-cream'
              }`}
            >
              {t(`social.posts.kinds.${k}`)}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={500}
          placeholder={t('social.posts.placeholder')}
          className="w-full resize-none rounded-xl border border-cream/15 bg-ink px-3.5 py-2.5 text-body text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
        />

        {media.length > 0 && (
          <div className="flex gap-2">
            {media.map((m) => (
              <div
                key={m.assetId}
                className="relative size-24 overflow-hidden rounded-lg border border-cream/20"
              >
                <img src={m.url} alt="" className="size-full object-cover" />
                <button
                  type="button"
                  onClick={() => setMedia((prev) => prev.filter((x) => x.assetId !== m.assetId))}
                  aria-label={t('common.close')}
                  className="absolute top-1 right-1 flex size-6 cursor-pointer items-center justify-center rounded-pill bg-ink/85 text-cream"
                >
                  <IconX size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {attached && (
          <div className="flex items-center gap-2.5 rounded-xl border border-marquee/40 bg-ink px-3 py-2">
            {attached.backdrop && hasAsset(attached.backdrop) && (
              <img
                src={assetUrl(attached.backdrop, 256)}
                alt=""
                className="size-10 shrink-0 rounded-md object-cover"
              />
            )}
            <span className="min-w-0 flex-1 truncate font-display text-caption font-bold text-cream">
              {attached.title}
            </span>
            <button
              type="button"
              onClick={() => setAttached(null)}
              aria-label={t('social.posts.storyPickerClear')}
              className="cursor-pointer rounded-pill p-1 text-cream-dim hover:text-onair"
            >
              <IconX size={14} />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-pill border border-cream/20 bg-ink px-3 text-caption font-bold text-cream-dim hover:border-marquee hover:text-cream">
              <IconPlus size={14} />
              <span>{uploading ? t('social.posts.uploading') : t('social.posts.addImage')}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploading || media.length >= 2}
                onChange={(e) => void onPickFile(e.target.files?.[0])}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-pill border px-3 text-caption font-bold transition-colors ${
                attached
                  ? 'border-marquee bg-marquee/15 text-marquee'
                  : 'border-cream/20 bg-ink text-cream-dim hover:border-marquee hover:text-cream'
              }`}
            >
              <IconFilm size={14} />
              <span>{t('social.posts.attachStory')}</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-micro text-cream-dim">{body.length}/500</span>
            <Button type="submit" size="sm" disabled={posting || !body.trim()}>
              {t('social.posts.submit')}
            </Button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-caption font-bold text-onair">
            {error}
          </p>
        )}
      </form>

      {pickerOpen && (
        <StoryPickerModal
          ownStories={ownStories}
          catalogItems={catalog?.items ?? []}
          language={i18n.language}
          selectedId={attached?.id ?? null}
          onSelect={(item) => {
            setAttached(item)
            setPickerOpen(false)
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </>
  )
}

function StoryPickerModal({
  ownStories,
  catalogItems,
  language,
  selectedId,
  onSelect,
  onClose,
}: {
  ownStories: readonly ListedStory[]
  catalogItems: readonly {
    id: string
    titleTh: string
    titleEn: string
    primaryBackdropId: string
  }[]
  language: string
  selectedId: string | null
  onSelect: (picked: PickedStory | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'mine' | 'catalog'>(ownStories.length > 0 ? 'mine' : 'catalog')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const filtered = useMemo<PickedStory[]>(() => {
    const q = query.trim().toLowerCase()
    const list: PickedStory[] =
      tab === 'mine'
        ? ownStories.map((s) => ({
            kind: 'story',
            id: s.slug,
            title: s.title,
            backdrop: s.backdrop,
          }))
        : catalogItems.map((c) => ({
            kind: 'catalog',
            id: c.id,
            title: pickLocale(language, c.titleTh, c.titleEn),
            backdrop: c.primaryBackdropId,
          }))
    if (!q) return list.slice(0, 60)
    return list.filter((x) => x.title.toLowerCase().includes(q) || x.id.toLowerCase().includes(q))
  }, [tab, ownStories, catalogItems, language, query])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('social.posts.storyPickerTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
    >
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative z-10 flex max-h-[80vh] w-full max-w-lg flex-col gap-3 rounded-card border-2 border-cream/20 bg-ink-soft p-4 shadow-offset-onair">
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lead font-black text-cream">
            {t('social.posts.storyPickerTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="cursor-pointer rounded-pill p-1.5 text-cream-dim hover:bg-ink hover:text-cream"
          >
            <IconX size={16} />
          </button>
        </header>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <IconSearch
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-cream-dim"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('social.posts.storyPickerSearch')}
              className="min-h-10 w-full rounded-pill border border-cream/20 bg-ink pr-3 pl-9 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
            />
          </div>
          {selectedId && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="cursor-pointer text-caption font-bold text-onair hover:underline"
            >
              {t('social.posts.storyPickerClear')}
            </button>
          )}
        </div>

        <div className="flex gap-1.5">
          {(['mine', 'catalog'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`cursor-pointer rounded-pill px-3 py-1 font-display text-caption font-bold transition-colors ${
                tab === k ? 'bg-marquee text-ink' : 'bg-ink text-cream-dim hover:text-cream'
              }`}
            >
              {t(k === 'mine' ? 'social.posts.storyPickerMine' : 'social.posts.storyPickerCatalog')}
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
          {filtered.map((item) => {
            const active = item.id === selectedId
            return (
              <button
                key={`${item.kind}:${item.id}`}
                type="button"
                onClick={() => onSelect(item)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2 text-left transition-colors ${
                  active
                    ? 'border-marquee bg-marquee/15'
                    : 'border-cream/10 bg-ink hover:border-cream/35'
                }`}
              >
                {item.backdrop && hasAsset(item.backdrop) ? (
                  <img
                    src={assetUrl(item.backdrop, 256)}
                    alt=""
                    loading="lazy"
                    className="h-11 w-16 shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <div className="h-11 w-16 shrink-0 rounded-md bg-ink-soft" />
                )}
                <span className="min-w-0 flex-1 truncate font-display text-small font-bold text-cream">
                  {item.title}
                </span>
                {active && <IconCheck size={16} className="shrink-0 text-marquee" />}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function PostCard({
  post,
  onDeleted,
  onUpdated,
}: {
  post: CreatorPostItem
  onDeleted: (id: string) => void
  onUpdated: (next: CreatorPostItem) => void
}) {
  const { t, i18n } = useTranslation()
  const { data: session } = useSession()
  const signedIn = Boolean(session?.user)
  const [showReplies, setShowReplies] = useState(false)
  const [reported, setReported] = useState(false)
  const [copied, setCopied] = useState(false)

  const avatarSrc = post.author.avatarAssetId
    ? `/api/assets/${post.author.avatarAssetId}`
    : post.author.face && hasAsset(post.author.face)
      ? assetUrl(post.author.face, 128)
      : assetUrl('avatar.f1-creator', 128)
  const profileHref = post.author.handle
    ? `/@${post.author.handle}`
    : post.author.creatorId
      ? `/c/${post.author.creatorId}`
      : '/feed'

  async function onHeart() {
    if (!signedIn) return
    const nextOn = !post.isHearted
    onUpdated({
      ...post,
      isHearted: nextOn,
      heartsCount: Math.max(0, post.heartsCount + (nextOn ? 1 : -1)),
    })
    try {
      await togglePostHeart(post.id, nextOn)
    } catch {
      onUpdated(post)
    }
  }

  function onShare() {
    const url = `${window.location.origin}/feed?post=${encodeURIComponent(post.id)}`
    void navigator.clipboard?.writeText(url).catch(() => {})
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <article className="flex flex-col gap-3 rounded-card border-2 border-cream/15 bg-ink-soft p-4">
      <header className="flex items-start justify-between gap-3">
        <Link href={profileHref} className="flex min-w-0 items-center gap-2.5">
          <img
            src={avatarSrc}
            alt=""
            loading="lazy"
            className="size-11 shrink-0 rounded-pill border-2 border-marquee/60 object-cover object-top"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <strong className="truncate font-display text-lead font-black text-cream hover:text-marquee">
                {post.author.name}
              </strong>
              {post.author.handle && (
                <span className="text-caption text-cream-dim">@{post.author.handle}</span>
              )}
              <span className="rounded-pill bg-marquee/15 px-2 py-0.5 text-micro font-bold text-marquee">
                {t(`social.posts.kinds.${post.kind}`)}
              </span>
            </div>
            <time className="text-micro text-cream-dim">
              {new Date(post.createdAt).toLocaleDateString(resolveBcp47(i18n.language))}
            </time>
          </div>
        </Link>

        {post.isMine && (
          <button
            type="button"
            onClick={() => void deletePost(post.id).then(() => onDeleted(post.id))}
            aria-label={t('social.comments.delete')}
            className="cursor-pointer rounded-pill p-1.5 text-cream-dim hover:bg-onair/15 hover:text-onair"
          >
            <IconTrash size={14} />
          </button>
        )}
      </header>

      <p className="text-body leading-relaxed whitespace-pre-wrap text-cream">{post.body}</p>

      {post.mediaUrls.length > 0 && (
        <div
          className={`grid gap-2 ${post.mediaUrls.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}
        >
          {post.mediaUrls.map((url) => (
            <img
              key={url}
              src={url}
              alt=""
              loading="lazy"
              className="max-h-96 w-full rounded-xl border border-cream/10 object-cover"
            />
          ))}
        </div>
      )}

      {post.attachedStory && (
        <Link
          href={post.attachedStory.href}
          className="group relative isolate flex items-center gap-3 overflow-hidden rounded-xl border-2 border-cream/15 bg-ink p-3 transition-colors hover:border-marquee"
        >
          {post.attachedStory.backdrop && hasAsset(post.attachedStory.backdrop) && (
            <img
              src={assetUrl(post.attachedStory.backdrop, 512)}
              alt=""
              loading="lazy"
              className="size-16 shrink-0 rounded-lg object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-label font-black text-cream group-hover:text-marquee">
              {post.attachedStory.title}
            </p>
            {post.attachedStory.tagline && (
              <p className="line-clamp-1 text-caption text-cream-dim">
                {post.attachedStory.tagline}
              </p>
            )}
          </div>
          <span className="shrink-0 rounded-pill bg-marquee px-3 py-1 font-display text-micro font-black text-ink">
            {t('social.posts.playCardCta')}
          </span>
        </Link>
      )}

      <footer className="flex items-center gap-5 border-t border-cream/10 pt-2.5 text-caption text-cream-dim">
        <button
          type="button"
          disabled={!signedIn}
          onClick={() => void onHeart()}
          className={`inline-flex cursor-pointer items-center gap-1.5 font-bold transition-colors disabled:opacity-50 ${
            post.isHearted ? 'text-onair' : 'hover:text-cream'
          }`}
        >
          <IconHeart size={15} filled={post.isHearted} />
          <span>{post.heartsCount}</span>
        </button>
        <button
          type="button"
          onClick={() => setShowReplies((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1.5 font-bold hover:text-cream"
        >
          <IconChat size={15} />
          <span>{post.repliesCount}</span>
        </button>
        <button
          type="button"
          onClick={onShare}
          className="inline-flex cursor-pointer items-center gap-1.5 font-bold hover:text-cream"
        >
          {copied ? <IconCheck size={14} className="text-saved" /> : <IconSend size={14} />}
          {copied && <span className="text-micro text-saved">{t('social.posts.shareCopied')}</span>}
        </button>
        {signedIn && !post.isMine && !reported && (
          <button
            type="button"
            onClick={() => {
              void reportSocialItem({ targetKind: 'post', targetId: post.id, reason: 'spam' })
              setReported(true)
            }}
            className="ml-auto cursor-pointer text-micro hover:text-onair"
          >
            {t('social.comments.report')}
          </button>
        )}
      </footer>

      {showReplies && <CommentSection targetKind="post" targetId={post.id} compact />}
    </article>
  )
}
