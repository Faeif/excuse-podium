import { assetUrl, hasAsset } from '@ep/assets'
import type { CreatorPostItem, PostKind } from '@ep/contracts'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { useSession } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import { IconChat, IconHeart, IconPlus, IconTrash, IconX } from '../../ui/ExploreIcons.tsx'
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

export function PostComposer({ onCreated }: { onCreated: (post: CreatorPostItem) => void }) {
  const { t, i18n } = useTranslation()
  const { catalog } = useCatalog()
  const [body, setBody] = useState('')
  const [kind, setKind] = useState<PostKind>('update')
  const [media, setMedia] = useState<Array<{ assetId: string; url: string }>>([])
  const [uploading, setUploading] = useState(false)
  const [attachedId, setAttachedId] = useState('')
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
        ...(attachedId ? { attachedStoryKind: 'catalog', attachedStoryId: attachedId } : {}),
      })
      onCreated(post)
      setBody('')
      setMedia([])
      setAttachedId('')
    } catch {
      setError(t('social.posts.postFailed'))
    } finally {
      setPosting(false)
    }
  }

  return (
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
          <select
            value={attachedId}
            onChange={(e) => setAttachedId(e.target.value)}
            aria-label={t('social.posts.attachStory')}
            className="min-h-9 max-w-52 rounded-pill border border-cream/20 bg-ink px-3 text-caption text-cream focus-visible:border-marquee focus-visible:outline-none"
          >
            <option value="">{t('social.posts.attachStory')}</option>
            {(catalog?.items ?? []).slice(0, 40).map((item) => (
              <option key={item.id} value={item.id}>
                {pickLocale(i18n.language, item.titleTh, item.titleEn)}
              </option>
            ))}
          </select>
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
  const { t } = useTranslation()
  const { data: session } = useSession()
  const signedIn = Boolean(session?.user)
  const [showReplies, setShowReplies] = useState(false)
  const [reported, setReported] = useState(false)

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
              {new Date(post.createdAt).toLocaleDateString()}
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
