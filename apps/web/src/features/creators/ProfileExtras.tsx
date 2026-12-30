import { assetUrl, hasAsset } from '@ep/assets'
import type {
  CreatorPage as Creator,
  CreatorHomeLayout,
  CreatorLetterItem,
  CreatorPlaylistItem,
} from '@ep/contracts'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { useSession } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import { IconCheck, IconPlus, IconSend, IconTrash, IconX } from '../../ui/ExploreIcons.tsx'
import { useCatalog } from '../catalog/useCatalog.ts'
import {
  createCreatorPlaylist,
  deleteCreatorLetter,
  deleteCreatorPlaylist,
  fetchCreatorLetters,
  fetchCreatorPlaylists,
  replyCreatorLetter,
  sendCreatorLetter,
} from '../social/socialApi.ts'

/** Khui-style Safe External Link confirmation modal ("Leaving Excuse Podium"). */
export function ExternalLinkModal({ url, onClose }: { url: string; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('social.profile.leavingModal.title')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
    >
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative z-10 flex w-full max-w-md flex-col gap-4 rounded-card border-2 border-cream/20 bg-ink-soft p-5 shadow-offset-onair">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lead font-black text-cream">
            {t('social.profile.leavingModal.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="cursor-pointer rounded-pill p-1 text-cream-dim hover:text-cream"
          >
            <IconX size={16} />
          </button>
        </div>
        <p className="text-small text-cream-dim">{t('social.profile.leavingModal.desc')}</p>
        <div className="truncate rounded-xl border border-cream/15 bg-ink px-3.5 py-2.5 font-mono text-caption text-cream">
          {url}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onClose}>
            {t('social.profile.leavingModal.goBack')}
          </Button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-pill bg-marquee px-4 font-display text-label font-black text-ink transition-opacity hover:opacity-90"
          >
            {t('social.profile.leavingModal.visit')}
          </a>
        </div>
      </div>
    </div>
  )
}

/** Khui-style "Send a letter to <name>" fan-mail bar + modal + owner inbox/replies. */
export function LetterBoxSection({
  creator,
  compact = false,
}: {
  creator: Creator
  compact?: boolean
}) {
  const { t } = useTranslation()
  const { data: session } = useSession()
  const signedIn = Boolean(session?.user)
  const [letters, setLetters] = useState<CreatorLetterItem[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [sentNotice, setSentNotice] = useState(false)
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    fetchCreatorLetters(creator.id)
      .then((res) => active && setLetters(res))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [creator.id])

  const avatarSrc = creator.avatarAssetId
    ? `/api/assets/${creator.avatarAssetId}`
    : hasAsset(creator.face)
      ? assetUrl(creator.face, 128)
      : assetUrl('avatar.f1-creator', 128)

  async function onSend(e: FormEvent) {
    e.preventDefault()
    if (!body.trim() || sending) return
    setSending(true)
    try {
      const created = await sendCreatorLetter(creator.id, { body: body.trim() })
      setLetters((prev) => [created, ...prev])
      setBody('')
      setModalOpen(false)
      setSentNotice(true)
      window.setTimeout(() => setSentNotice(false), 2600)
    } finally {
      setSending(false)
    }
  }

  async function onReply(letterId: string) {
    const replyBody = (replyDrafts[letterId] ?? '').trim()
    if (!replyBody) return
    const updated = await replyCreatorLetter(letterId, { replyBody, isPublic: true })
    setLetters((prev) =>
      prev.map((l) =>
        l.id === letterId
          ? {
              ...l,
              replyBody: updated.replyBody,
              repliedAt: updated.repliedAt,
              isPublic: updated.isPublic,
            }
          : l,
      ),
    )
    setReplyDrafts((prev) => ({ ...prev, [letterId]: '' }))
  }

  return (
    <div className="flex flex-col gap-3">
      {!creator.isMine && (
        <button
          type="button"
          onClick={() => signedIn && setModalOpen(true)}
          disabled={!signedIn}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-card border-2 border-cream/15 bg-ink-soft px-4 py-3 text-left transition-colors hover:border-marquee disabled:cursor-not-allowed disabled:opacity-60"
        >
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={avatarSrc}
              alt=""
              className="size-10 shrink-0 rounded-pill border-2 border-marquee/60 object-cover object-top"
            />
            <span className="truncate font-display text-small font-bold text-cream-dim">
              {sentNotice
                ? t('social.profile.letter.sent')
                : t('social.profile.letter.cta', { name: creator.name })}
            </span>
          </div>
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-pill bg-marquee text-ink">
            <IconSend size={15} />
          </span>
        </button>
      )}

      {!compact && letters.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-caption font-bold text-cream-dim">
            {t('social.profile.letter.inboxHeading', { count: letters.length })}
          </h3>
          {letters.slice(0, 6).map((letter) => (
            <div
              key={letter.id}
              className="flex flex-col gap-2 rounded-xl border border-cream/15 bg-ink-soft p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="font-display text-caption font-bold text-marquee">
                  {letter.senderName}
                </strong>
                {letter.isMine && (
                  <button
                    type="button"
                    onClick={() =>
                      void deleteCreatorLetter(letter.id).then(() =>
                        setLetters((prev) => prev.filter((x) => x.id !== letter.id)),
                      )
                    }
                    aria-label={t('social.comments.delete')}
                    className="cursor-pointer text-cream-dim hover:text-onair"
                  >
                    <IconTrash size={13} />
                  </button>
                )}
              </div>
              <p className="text-small text-cream">{letter.body}</p>
              {letter.replyBody ? (
                <div className="rounded-lg border-l-2 border-marquee bg-ink px-3 py-2 text-caption text-cream-dim">
                  <strong className="mr-1.5 text-cream">{creator.name}:</strong>
                  {letter.replyBody}
                </div>
              ) : (
                creator.isMine && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={400}
                      value={replyDrafts[letter.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [letter.id]: e.target.value }))
                      }
                      placeholder={t('social.profile.letter.replyPlaceholder')}
                      className="min-h-9 flex-1 rounded-pill border border-cream/15 bg-ink px-3 text-caption text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
                    />
                    <Button size="sm" onClick={() => void onReply(letter.id)}>
                      {t('social.profile.letter.replySubmit')}
                    </Button>
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('social.profile.letter.modalTitle', { name: creator.name })}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setModalOpen(false)}
            className="absolute inset-0 cursor-default"
          />
          <form
            onSubmit={(e) => void onSend(e)}
            className="relative z-10 flex w-full max-w-md flex-col gap-3 rounded-card border-2 border-cream/20 bg-ink-soft p-5 shadow-offset-onair"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lead font-black text-cream">
                {t('social.profile.letter.modalTitle', { name: creator.name })}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t('common.close')}
                className="cursor-pointer rounded-pill p-1 text-cream-dim hover:text-cream"
              >
                <IconX size={16} />
              </button>
            </div>
            <textarea
              rows={4}
              maxLength={400}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t('social.profile.letter.placeholder')}
              className="w-full resize-none rounded-xl border border-cream/20 bg-ink p-3 text-body text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
            />
            <div className="flex items-center justify-between">
              <span className="font-mono text-micro text-cream-dim">{body.length}/400</span>
              <Button type="submit" size="sm" disabled={sending || !body.trim()}>
                {t('social.profile.letter.submit')}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

/** Khui-style Playlists tab with 3-image bento collage cards + owner Create Playlist modal. */
export function PlaylistsTab({ creator }: { creator: Creator }) {
  const { t, i18n } = useTranslation()
  const { catalog } = useCatalog()
  const [playlists, setPlaylists] = useState<CreatorPlaylistItem[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [picked, setPicked] = useState<Array<{ kind: 'catalog' | 'story'; id: string }>>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchCreatorPlaylists(creator.id)
      .then((res) => active && setPlaylists(res))
      .catch(() => {})
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [creator.id])

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const created = await createCreatorPlaylist(creator.id, {
      title: title.trim(),
      visibility,
      items: picked,
    })
    setPlaylists((prev) => [created, ...prev])
    setTitle('')
    setPicked([])
    setCreating(false)
  }

  function togglePick(kind: 'catalog' | 'story', id: string) {
    setPicked((prev) =>
      prev.some((x) => x.kind === kind && x.id === id)
        ? prev.filter((x) => !(x.kind === kind && x.id === id))
        : [...prev, { kind, id }].slice(0, 20),
    )
  }

  const expanded = playlists.find((p) => p.id === expandedId) ?? null

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-heading font-black text-cream">
          {t('social.profile.playlists.heading')}
        </h2>
        {creator.isMine && (
          <Button size="sm" onClick={() => setCreating(true)} className="gap-1.5">
            <IconPlus size={14} />
            {t('social.profile.playlists.create')}
          </Button>
        )}
      </div>

      {loading ? (
        <p className="py-8 text-center text-caption text-cream-dim">{t('pages.catalog.loading')}</p>
      ) : playlists.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-card border border-cream/10 bg-ink-soft/60 py-12 text-center">
          <p className="text-lead text-cream-dim">{t('social.profile.playlists.empty')}</p>
          {creator.isMine && (
            <Button size="sm" onClick={() => setCreating(true)}>
              {t('social.profile.playlists.create')}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {playlists.map((pl) => {
            const imgs = pl.previewBackdrops
            return (
              <div key={pl.id} className="group flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedId(expandedId === pl.id ? null : pl.id)}
                  className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl border-2 border-cream/15 bg-ink-soft transition-colors hover:border-marquee"
                >
                  <div className="grid size-full grid-cols-2 gap-0.5">
                    <div className="h-full bg-ink">
                      {imgs[0] && hasAsset(imgs[0]) && (
                        <img
                          src={assetUrl(imgs[0], 512)}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      )}
                    </div>
                    <div className="grid grid-rows-2 gap-0.5">
                      {(
                        [
                          ['top-right', imgs[1]],
                          ['bottom-right', imgs[2]],
                        ] as const
                      ).map(([slot, bg]) => (
                        <div key={slot} className="bg-ink">
                          {bg && hasAsset(bg) && (
                            <img
                              src={assetUrl(bg, 256)}
                              alt=""
                              loading="lazy"
                              className="size-full object-cover"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  <span className="absolute right-2 bottom-2 rounded-pill bg-ink/85 px-2 py-0.5 font-mono text-micro font-bold text-cream">
                    {pl.itemsCount}
                  </span>
                </button>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-display text-small font-black text-cream">
                    {pl.title}
                  </p>
                  {pl.isMine && (
                    <button
                      type="button"
                      onClick={() =>
                        void deleteCreatorPlaylist(pl.id).then(() =>
                          setPlaylists((prev) => prev.filter((x) => x.id !== pl.id)),
                        )
                      }
                      aria-label={t('social.comments.delete')}
                      className="cursor-pointer text-cream-dim hover:text-onair"
                    >
                      <IconTrash size={13} />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {expanded && (
        <div className="flex flex-col gap-2 rounded-card border border-marquee/40 bg-ink-soft p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lead font-black text-cream">{expanded.title}</h3>
            <button
              type="button"
              onClick={() => setExpandedId(null)}
              aria-label={t('common.close')}
              className="cursor-pointer text-cream-dim hover:text-cream"
            >
              <IconX size={15} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(expanded.items ?? []).map((item) => (
              <Link
                key={`${item.kind}:${item.id}`}
                href={item.href}
                className="flex items-center gap-3 rounded-xl border border-cream/15 bg-ink p-2.5 hover:border-marquee"
              >
                {item.backdrop && hasAsset(item.backdrop) && (
                  <img
                    src={assetUrl(item.backdrop, 256)}
                    alt=""
                    className="h-11 w-16 shrink-0 rounded-md object-cover"
                  />
                )}
                <span className="truncate font-display text-small font-bold text-cream">
                  {item.title}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {creating && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setCreating(false)}
            className="absolute inset-0 cursor-default"
          />
          <form
            onSubmit={(e) => void onCreate(e)}
            className="relative z-10 flex max-h-[82vh] w-full max-w-lg flex-col gap-3 rounded-card border-2 border-cream/20 bg-ink-soft p-5 shadow-offset-onair"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lead font-black text-cream">
                {t('social.profile.playlists.create')}
              </h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                aria-label={t('common.close')}
                className="cursor-pointer text-cream-dim hover:text-cream"
              >
                <IconX size={16} />
              </button>
            </div>
            <input
              type="text"
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('social.profile.playlists.titlePlaceholder')}
              className="min-h-11 rounded-xl border border-cream/20 bg-ink px-3.5 text-body text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
            />
            <div className="flex gap-2">
              {(['public', 'private'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVisibility(v)}
                  className={`cursor-pointer rounded-pill px-3 py-1 font-display text-caption font-bold ${
                    visibility === v ? 'bg-marquee text-ink' : 'bg-ink text-cream-dim'
                  }`}
                >
                  {t(`social.profile.playlists.${v}`)}
                </button>
              ))}
            </div>
            <p className="font-display text-caption font-bold text-cream-dim">
              {t('social.profile.playlists.pickStories')} ({picked.length})
            </p>
            <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
              {creator.stories.map((s) => {
                const on = picked.some((x) => x.kind === 'story' && x.id === s.slug)
                return (
                  <button
                    key={s.slug}
                    type="button"
                    onClick={() => togglePick('story', s.slug)}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-small ${
                      on
                        ? 'border-marquee bg-marquee/15 text-cream'
                        : 'border-cream/10 bg-ink text-cream-dim'
                    }`}
                  >
                    <span className="truncate">{s.title}</span>
                    {on && <IconCheck size={14} className="text-marquee" />}
                  </button>
                )
              })}
              {(catalog?.items ?? []).slice(0, 24).map((c) => {
                const on = picked.some((x) => x.kind === 'catalog' && x.id === c.id)
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => togglePick('catalog', c.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-small ${
                      on
                        ? 'border-marquee bg-marquee/15 text-cream'
                        : 'border-cream/10 bg-ink text-cream-dim'
                    }`}
                  >
                    <span className="truncate">
                      {pickLocale(i18n.language, c.titleTh, c.titleEn)}
                    </span>
                    {on && <IconCheck size={14} className="text-marquee" />}
                  </button>
                )
              })}
            </div>
            <Button type="submit" disabled={!title.trim()}>
              {t('social.profile.playlists.create')}
            </Button>
          </form>
        </div>
      )}
    </section>
  )
}

/** Owner Manage Home sheet (Khui AI-inspired section toggles). */
export function ManageHomeModal({
  layout,
  onSave,
  onClose,
}: {
  layout: CreatorHomeLayout
  onSave: (next: CreatorHomeLayout) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<CreatorHomeLayout>(layout)
  const keys: Array<keyof CreatorHomeLayout> = [
    'showLetters',
    'showPinned',
    'showPopular',
    'showPosts',
  ]
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
    >
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative z-10 flex w-full max-w-md flex-col gap-3 rounded-card border-2 border-cream/20 bg-ink-soft p-5 shadow-offset-onair">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lead font-black text-cream">
            {t('social.profile.manageHome')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="cursor-pointer text-cream-dim hover:text-cream"
          >
            <IconX size={16} />
          </button>
        </div>
        {keys.map((key) => (
          <label
            key={key}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-cream/15 bg-ink px-3.5 py-2.5"
          >
            <span className="text-small font-bold text-cream">
              {t(`social.profile.manageHomeSections.${key}`)}
            </span>
            <input
              type="checkbox"
              checked={draft[key]}
              onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.checked }))}
              className="size-4 accent-marquee"
            />
          </label>
        ))}
        <Button onClick={() => onSave(draft)}>{t('creator.form.save', { ns: 'create' })}</Button>
      </div>
    </div>
  )
}
