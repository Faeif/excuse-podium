import { assetUrl, hasAsset } from '@ep/assets'
import type { CommentTargetKind, SocialCommentItem } from '@ep/contracts'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { useSession } from '../../lib/auth-client.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { IconChat, IconHeart, IconTrash } from '../../ui/ExploreIcons.tsx'
import { loginPath } from '../entry/returnPath.ts'
import {
  deleteComment,
  fetchComments,
  postComment,
  reportSocialItem,
  toggleCommentHeart,
  toggleCommentPin,
} from './socialApi.ts'

function formatRelative(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h`
  return `${Math.floor(hrs / 24)}d`
}

export function CommentSection({
  targetKind,
  targetId,
  compact = false,
}: {
  targetKind: CommentTargetKind
  targetId: string
  compact?: boolean
}) {
  const { t } = useTranslation()
  const { data: session } = useSession()
  const signedIn = Boolean(session?.user)

  const [sort, setSort] = useState<'top' | 'new'>('top')
  const [comments, setComments] = useState<SocialCommentItem[]>([])
  const [total, setTotal] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState('')
  const [isSpoiler, setIsSpoiler] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyDraft, setReplyDraft] = useState('')
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(() => new Set())
  const [reportedIds, setReportedIds] = useState<Set<string>>(() => new Set())

  const load = useCallback(
    async (cursor?: string | null) => {
      if (!cursor) setLoading(true)
      try {
        const res = await fetchComments({ targetKind, targetId, sort, cursor })
        setComments((prev) => (cursor ? [...prev, ...res.comments] : res.comments))
        setTotal(res.total)
        setNextCursor(res.nextCursor)
      } catch {
        // graceful empty state
      } finally {
        setLoading(false)
      }
    },
    [targetKind, targetId, sort],
  )

  useEffect(() => {
    void load(null)
  }, [load])

  async function onSubmit(e: FormEvent, parentId: string | null = null) {
    e.preventDefault()
    const body = (parentId ? replyDraft : draft).trim()
    if (!body || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const created = await postComment({
        targetKind,
        targetId,
        parentId,
        body,
        isSpoiler: parentId ? false : isSpoiler,
      })
      if (parentId) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === parentId
              ? { ...c, repliesCount: c.repliesCount + 1, replies: [...(c.replies ?? []), created] }
              : c,
          ),
        )
        setReplyDraft('')
        setReplyingTo(null)
      } else {
        setComments((prev) => [created, ...prev])
        setTotal((n) => n + 1)
        setDraft('')
        setIsSpoiler(false)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      setError(
        msg === 'CONTENT_REFUSED'
          ? t('social.comments.refused')
          : msg === 'RATE_LIMITED'
            ? t('social.comments.rateLimited')
            : t('social.comments.failed'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function onToggleHeart(item: SocialCommentItem, parentId: string | null) {
    if (!signedIn) return
    const nextOn = !item.isHearted
    const updateList = (list: SocialCommentItem[]) =>
      list.map((c) =>
        c.id === item.id
          ? { ...c, isHearted: nextOn, heartsCount: Math.max(0, c.heartsCount + (nextOn ? 1 : -1)) }
          : c,
      )
    setComments((prev) =>
      parentId
        ? prev.map((c) => (c.id === parentId ? { ...c, replies: updateList(c.replies ?? []) } : c))
        : updateList(prev),
    )
    try {
      await toggleCommentHeart(item.id, nextOn)
    } catch {
      void load(null)
    }
  }

  async function onDelete(id: string, parentId: string | null) {
    await deleteComment(id).catch(() => {})
    if (parentId) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === parentId
            ? {
                ...c,
                repliesCount: Math.max(0, c.repliesCount - 1),
                replies: (c.replies ?? []).filter((r) => r.id !== id),
              }
            : c,
        ),
      )
    } else {
      setComments((prev) => prev.filter((c) => c.id !== id))
      setTotal((n) => Math.max(0, n - 1))
    }
  }

  async function onPin(id: string) {
    const pinned = await toggleCommentPin(id).catch(() => null)
    if (pinned === null) return
    setComments((prev) =>
      prev.map((c) => ({ ...c, isPinned: c.id === id ? pinned : pinned ? false : c.isPinned })),
    )
  }

  async function onReport(id: string) {
    await reportSocialItem({ targetKind: 'comment', targetId: id, reason: 'spam' }).catch(() => {})
    setReportedIds((prev) => new Set(prev).add(id))
  }

  return (
    <section
      aria-labelledby={`comments-${targetId}`}
      className={`flex flex-col gap-4 ${compact ? 'pt-2' : 'rounded-card border-2 border-cream/15 bg-ink-soft/60 p-4 sm:p-5'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id={`comments-${targetId}`}
          className="flex items-center gap-2 font-display text-lead font-black text-cream"
        >
          <IconChat size={18} className="text-marquee" />
          <span>{t('social.comments.heading', { count: total })}</span>
        </h2>
        <div className="flex items-center gap-1 rounded-pill bg-ink p-0.5">
          {(['top', 'new'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSort(mode)}
              className={`cursor-pointer rounded-pill px-3 py-1 font-display text-micro font-bold transition-colors ${
                sort === mode ? 'bg-marquee text-ink' : 'text-cream-dim hover:text-cream'
              }`}
            >
              {t(`social.comments.sort.${mode}`)}
            </button>
          ))}
        </div>
      </div>

      {signedIn ? (
        <form onSubmit={(e) => void onSubmit(e, null)} className="flex flex-col gap-2">
          <textarea
            rows={compact ? 2 : 3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={600}
            placeholder={t('social.comments.placeholder')}
            className="w-full resize-none rounded-xl border border-cream/15 bg-ink px-3.5 py-2.5 text-body text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-caption text-cream-dim">
              <input
                type="checkbox"
                checked={isSpoiler}
                onChange={(e) => setIsSpoiler(e.target.checked)}
                className="accent-marquee"
              />
              {t('social.comments.spoilerToggle')}
            </label>
            <Button type="submit" size="sm" disabled={submitting || !draft.trim()}>
              {t('social.comments.submit')}
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-caption font-bold text-onair">
              {error}
            </p>
          )}
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cream/10 bg-ink p-3 text-small text-cream-dim">
          <span>{t('social.comments.signInPrompt')}</span>
          <Link
            href={loginPath(window.location.pathname)}
            className={buttonClass('secondary', 'sm')}
          >
            {t('inbox.signInCta', { ns: 'solo' })}
          </Link>
        </div>
      )}

      {loading ? (
        <p className="py-4 text-center text-caption text-cream-dim">{t('pages.catalog.loading')}</p>
      ) : comments.length === 0 ? (
        <p className="py-4 text-center text-small text-cream-dim">{t('social.comments.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {comments.map((comment) => {
            const blurred = comment.isSpoiler && !revealedSpoilers.has(comment.id)
            const avatarSrc = comment.author.avatarAssetId
              ? `/api/assets/${comment.author.avatarAssetId}`
              : comment.author.face && hasAsset(comment.author.face)
                ? assetUrl(comment.author.face, 128)
                : assetUrl('avatar.f1-creator', 128)
            const profileHref = comment.author.handle
              ? `/@${comment.author.handle}`
              : comment.author.creatorId
                ? `/c/${comment.author.creatorId}`
                : null

            return (
              <li
                key={comment.id}
                className="flex flex-col gap-2 rounded-xl border border-cream/10 bg-ink p-3.5"
              >
                <div className="flex items-start gap-2.5">
                  <img
                    src={avatarSrc}
                    alt=""
                    loading="lazy"
                    className="size-9 shrink-0 rounded-pill border border-cream/20 object-cover object-top"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-caption">
                      {profileHref ? (
                        <Link
                          href={profileHref}
                          className="font-display font-bold text-cream hover:text-marquee"
                        >
                          {comment.author.name}
                        </Link>
                      ) : (
                        <strong className="font-display font-bold text-cream">
                          {comment.author.name}
                        </strong>
                      )}
                      {comment.author.handle && (
                        <span className="text-micro text-cream-dim">@{comment.author.handle}</span>
                      )}
                      {comment.author.isCreator && (
                        <span className="rounded-pill bg-marquee/20 px-1.5 py-0.5 text-micro font-bold text-marquee">
                          {t('social.comments.creatorBadge')}
                        </span>
                      )}
                      {comment.author.endingsFound && comment.author.endingsFound > 0 ? (
                        <span className="rounded-pill bg-saved/20 px-1.5 py-0.5 text-micro font-bold text-saved">
                          {t('social.comments.finishedBadge', {
                            count: comment.author.endingsFound,
                          })}
                        </span>
                      ) : null}
                      {comment.isPinned && (
                        <span className="rounded-pill border border-marquee/40 px-1.5 py-0.5 text-micro font-bold text-marquee">
                          {t('social.comments.pinnedBadge')}
                        </span>
                      )}
                      <span className="text-micro text-cream-dim/70">
                        · {formatRelative(comment.createdAt)}
                      </span>
                    </div>

                    {blurred ? (
                      <button
                        type="button"
                        onClick={() => setRevealedSpoilers((prev) => new Set(prev).add(comment.id))}
                        className="mt-1.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-marquee/30 bg-ink-soft px-3 py-1.5 text-caption font-bold text-marquee"
                      >
                        {t('social.comments.revealSpoiler')}
                      </button>
                    ) : (
                      <p className="mt-1 text-body leading-relaxed whitespace-pre-wrap text-cream">
                        {comment.body}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-3 text-micro text-cream-dim">
                      <button
                        type="button"
                        disabled={!signedIn}
                        onClick={() => void onToggleHeart(comment, null)}
                        className={`inline-flex cursor-pointer items-center gap-1 font-bold transition-colors disabled:opacity-50 ${
                          comment.isHearted ? 'text-onair' : 'hover:text-cream'
                        }`}
                      >
                        <IconHeart size={13} filled={comment.isHearted} />
                        <span>{comment.heartsCount}</span>
                      </button>
                      {signedIn && (
                        <button
                          type="button"
                          onClick={() =>
                            setReplyingTo((cur) => (cur === comment.id ? null : comment.id))
                          }
                          className="cursor-pointer font-bold hover:text-cream"
                        >
                          {t('social.comments.reply')}
                        </button>
                      )}
                      {comment.canModerate && !comment.isMine && (
                        <button
                          type="button"
                          onClick={() => void onPin(comment.id)}
                          className="cursor-pointer font-bold hover:text-marquee"
                        >
                          {t(comment.isPinned ? 'social.comments.unpin' : 'social.comments.pin')}
                        </button>
                      )}
                      {comment.isMine && (
                        <button
                          type="button"
                          onClick={() => void onDelete(comment.id, null)}
                          aria-label={t('social.comments.delete')}
                          className="inline-flex cursor-pointer items-center gap-1 hover:text-onair"
                        >
                          <IconTrash size={12} />
                        </button>
                      )}
                      {signedIn && !comment.isMine && !reportedIds.has(comment.id) && (
                        <button
                          type="button"
                          onClick={() => void onReport(comment.id)}
                          className="cursor-pointer hover:text-onair"
                        >
                          {t('social.comments.report')}
                        </button>
                      )}
                    </div>

                    {replyingTo === comment.id && (
                      <form
                        onSubmit={(e) => void onSubmit(e, comment.id)}
                        className="mt-2.5 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          maxLength={600}
                          placeholder={t('social.comments.replyPlaceholder')}
                          className="min-h-9 flex-1 rounded-pill border border-cream/20 bg-ink-soft px-3 text-small text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
                        />
                        <Button type="submit" size="sm" disabled={submitting || !replyDraft.trim()}>
                          {t('social.comments.replySubmit')}
                        </Button>
                      </form>
                    )}

                    {/* 1-Level Replies */}
                    {comment.replies && comment.replies.length > 0 && (
                      <ul className="mt-2.5 flex flex-col gap-2 border-l-2 border-cream/10 pl-3">
                        {comment.replies.map((rep) => (
                          <li key={rep.id} className="flex flex-col gap-1 text-small">
                            <div className="flex items-center gap-1.5 text-caption">
                              <strong className="font-display font-bold text-cream">
                                {rep.author.name}
                              </strong>
                              {rep.author.handle && (
                                <span className="text-micro text-cream-dim">
                                  @{rep.author.handle}
                                </span>
                              )}
                              <span className="text-micro text-cream-dim/70">
                                · {formatRelative(rep.createdAt)}
                              </span>
                            </div>
                            <p className="text-cream/90">{rep.body}</p>
                            <div className="flex items-center gap-3 text-micro text-cream-dim">
                              <button
                                type="button"
                                disabled={!signedIn}
                                onClick={() => void onToggleHeart(rep, comment.id)}
                                className={`inline-flex cursor-pointer items-center gap-1 font-bold ${
                                  rep.isHearted ? 'text-onair' : 'hover:text-cream'
                                }`}
                              >
                                <IconHeart size={12} filled={rep.isHearted} />
                                <span>{rep.heartsCount}</span>
                              </button>
                              {rep.isMine && (
                                <button
                                  type="button"
                                  onClick={() => void onDelete(rep.id, comment.id)}
                                  className="cursor-pointer hover:text-onair"
                                >
                                  <IconTrash size={11} />
                                </button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {nextCursor && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void load(nextCursor)}
          className="self-center"
        >
          {t('social.comments.loadMore')}
        </Button>
      )}
    </section>
  )
}
