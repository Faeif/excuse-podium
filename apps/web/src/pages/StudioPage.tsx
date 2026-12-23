import type { Locale } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams, useSearch } from 'wouter'
import { copyStory, fetchMyStory } from '../features/create/madeStories.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import { Studio } from '../features/studio/Studio.tsx'
import { type BlankCopy, blankStory } from '../features/studio/storyEdit.ts'
import { type Opening, readLocalDraft } from '../features/studio/useStudio.ts'
import { useSession } from '../lib/auth-client.ts'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

const NEW = 'new'

/** A story of one's own, a copy of a built-in one, or whatever was left on this device. */
async function open(
  id: string,
  copyOf: string | null,
  locale: Locale,
  copy: BlankCopy,
): Promise<Opening> {
  if (id !== NEW) {
    const saved = await fetchMyStory(id)
    return { story: saved.draft, saved }
  }
  if (copyOf) return { story: await copyStory(copyOf, locale), saved: null }
  const left = readLocalDraft()
  return { story: left ?? blankStory(locale, copy), saved: null, isBlank: !left }
}

export function StudioPage() {
  const { id } = useParams<{ id: string }>()
  const copyOf = new URLSearchParams(useSearch()).get('from')
  const { t, i18n } = useTranslation('studio')
  const [path, navigate] = useLocation()
  const { data: session, isPending } = useSession()
  const signedIn = Boolean(session?.user)
  const [opening, setOpening] = useState<Opening | 'loading' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const added = useRef<string | null>(null)
  const locale = normalizeLocale(i18n.language)
  const needsAccount = !signedIn && (id !== NEW || copyOf !== null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: the language only matters when opening
  useEffect(() => {
    // Saving a new story gives it an address, and it is already open here.
    if (isPending || needsAccount || added.current === id) return
    let current = true
    setOpening('loading')
    const copy = { scene: t('blank.scene'), lead: t('blank.lead'), meter: t('blank.meter') }
    open(id, copyOf, locale, copy).then(
      (next) => current && setOpening(next),
      () => current && setOpening('failed'),
    )
    return () => {
      current = false
    }
  }, [id, copyOf, isPending, needsAccount, attempt])

  if (needsAccount && !isPending) {
    return (
      <Notice text={t('open.signIn')}>
        <Link
          href={loginPath(copyOf ? `${path}?from=${copyOf}` : path)}
          className={buttonClass('primary', 'lg')}
        >
          {t('publish.signInCta')}
        </Link>
      </Notice>
    )
  }
  if (opening === 'failed') {
    return (
      <Notice text={t('open.failed')}>
        <Button onClick={() => setAttempt((count) => count + 1)}>{t('save.retry')}</Button>
      </Notice>
    )
  }
  if (opening === 'loading') return <Notice text={t('open.loading')} />
  return (
    <Studio
      key={opening.saved?.id ?? NEW}
      opening={opening}
      signedIn={signedIn}
      onAdded={(next) => {
        added.current = next
        navigate(`/create/${next}`, { replace: true })
      }}
    />
  )
}

function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <StageFrame>
      <div role="status" className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="font-display text-title font-bold text-cream">{text}</p>
        {children}
      </div>
    </StageFrame>
  )
}
