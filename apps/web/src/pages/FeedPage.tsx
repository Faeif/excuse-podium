import type { CreatorPostItem } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { loginPath } from '../features/entry/returnPath.ts'
import { PostCard, PostComposer } from '../features/social/PostFeedWidgets.tsx'
import { fetchPosts } from '../features/social/socialApi.ts'
import { useSession } from '../lib/auth-client.ts'
import { RowBones } from '../ui/Bones.tsx'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

/** X-style Creator Devlog & Community Updates Feed (/feed). */
export function FeedPage() {
  const { t } = useTranslation()
  const { data: session } = useSession()
  const signedIn = Boolean(session?.user)

  const [scope, setScope] = useState<'latest' | 'following'>('latest')
  const [posts, setPosts] = useState<CreatorPostItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(
    async (cursor?: string | null) => {
      if (!cursor) setLoading(true)
      try {
        const res = await fetchPosts({ scope, cursor })
        setPosts((prev) => (cursor ? [...prev, ...res.posts] : res.posts))
        setNextCursor(res.nextCursor)
      } catch {
        // graceful empty
      } finally {
        setLoading(false)
      }
    },
    [scope],
  )

  useEffect(() => {
    void load(null)
  }, [load])

  return (
    <StageFrame>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 py-2">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-display font-black text-cream italic">
              {t('social.feed.heading')}
            </h1>
            <p className="text-small text-cream-dim">{t('social.feed.subtitle')}</p>
          </div>
          <div className="flex gap-1 rounded-pill bg-ink-soft p-1">
            {(['latest', 'following'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setScope(tab)}
                className={`cursor-pointer rounded-pill px-3.5 py-1.5 font-display text-caption font-bold transition-colors ${
                  scope === tab ? 'bg-marquee text-ink' : 'text-cream-dim hover:text-cream'
                }`}
              >
                {t(`social.feed.tabs.${tab}`)}
              </button>
            ))}
          </div>
        </header>

        {signedIn ? (
          <PostComposer onCreated={(post) => setPosts((prev) => [post, ...prev])} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-cream/15 bg-ink-soft p-4">
            <p className="text-small text-cream-dim">{t('social.feed.signInToPost')}</p>
            <Link href={loginPath('/feed')} className={buttonClass('primary', 'sm')}>
              {t('inbox.signInCta', { ns: 'solo' })}
            </Link>
          </div>
        )}

        {loading ? (
          <RowBones label={t('social.feed.heading')} count={3} className="grid gap-3" />
        ) : posts.length === 0 ? (
          <p className="py-12 text-center text-lead text-cream-dim">{t('social.feed.empty')}</p>
        ) : (
          <div className="flex flex-col gap-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onUpdated={(next) =>
                  setPosts((prev) => prev.map((p) => (p.id === next.id ? next : p)))
                }
              />
            ))}
          </div>
        )}

        {nextCursor && (
          <Button variant="secondary" onClick={() => void load(nextCursor)} className="self-center">
            {t('social.comments.loadMore')}
          </Button>
        )}
      </div>
    </StageFrame>
  )
}
