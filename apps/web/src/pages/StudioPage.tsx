import {
  CatalogSeasonId,
  defaultSoulConfig,
  type Locale,
  PromptWeek,
  StoryMood,
} from '@ep/contracts'
import { type BlankCopy, blankStory, nextPartOf } from '@ep/contracts/story-edit'
import { normalizeLocale } from '@ep/i18n'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams, useSearch } from 'wouter'
import { copyStory, fetchMyStory } from '../features/create/madeStories.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import {
  forgetChat,
  forgetIdea,
  isAboutAnother,
  readChat,
  readIdea,
} from '../features/story-chat/chatLog.ts'
import { Studio } from '../features/studio/Studio.tsx'
import { readLocalDraft, withUnsaved } from '../features/studio/unsavedDraft.ts'
import type { Opening } from '../features/studio/useStudio.ts'
import { useSession } from '../lib/auth-client.ts'
import { Bone, Bones } from '../ui/Bones.tsx'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

const NEW = 'new'

/** A story of one's own, a copy of a built-in one, or whatever was left on this device. */
async function open(
  id: string,
  {
    copyOf,
    partOf,
    promptWeek,
    genre,
    mood,
    kind,
  }: {
    copyOf: string | null
    partOf: string | null
    promptWeek: string | null
    genre: string | null
    mood: string | null
    kind: string | null
  },
  hasIdea: boolean,
  locale: Locale,
  copy: BlankCopy,
): Promise<Opening> {
  if (id !== NEW) {
    return withUnsaved(await fetchMyStory(id))
  }
  const validWeek = PromptWeek.safeParse(promptWeek).data
  const validGenre = CatalogSeasonId.safeParse(genre).data
  const validMood = StoryMood.safeParse(mood).data
  const wantsSoul = kind === 'soul'
  const isFresh =
    hasIdea || copyOf !== null || partOf !== null || validWeek !== undefined || wantsSoul
  const left = isFresh ? null : readLocalDraft()
  if (isFresh || (!left && isAboutAnother(readChat(NEW)))) forgetChat(NEW)
  if (partOf) {
    const { draft, slug } = await fetchMyStory(partOf)
    return { story: nextPartOf(draft, slug, copy), saved: null }
  }
  if (copyOf) return { story: await copyStory(copyOf, locale), saved: null }
  if (wantsSoul) {
    const base = blankStory(locale, copy)
    return {
      story: {
        ...base,
        format: 'chat-rp',
        soulConfig: defaultSoulConfig(),
        presentation: {
          viewMode: 'chat-rp',
          isSoulOnly: true,
          castLayout: 'focus',
          hudPreset: 'clean',
          showStatusToast: false,
          reduceProtagonistSpeech: true,
          enableDice: false,
          protagonistMode: 'custom',
          storyAiTier: 'balanced',
        },
      },
      saved: null,
      isBlank: true,
    }
  }
  if (validWeek) {
    const base = blankStory(locale, copy)
    return {
      story: {
        ...base,
        promptWeek: validWeek,
        ...(validGenre && { genre: validGenre }),
        ...(validMood && { mood: validMood }),
      },
      saved: null,
      isBlank: false,
    }
  }
  return { story: left ?? blankStory(locale, copy), saved: null, isBlank: !left }
}

export function StudioPage() {
  const { id } = useParams<{ id: string }>()
  const query = new URLSearchParams(useSearch())
  const copyOf = query.get('from')
  const partOf = query.get('partOf')
  const promptWeek = query.get('promptWeek')
  const genre = query.get('genre')
  const mood = query.get('mood')
  const kind = query.get('kind')
  // Kept from the first look at it: once the story has an address, the idea is used up.
  const [idea] = useState(() => (id === NEW && query.has('idea') ? readIdea() : null))
  const { t, i18n } = useTranslation('studio')
  const [path, navigate] = useLocation()
  const { data: session, isPending } = useSession()
  const signedIn = Boolean(session?.user)
  const [opening, setOpening] = useState<Opening | 'loading' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const added = useRef<string | null>(null)
  const locale = normalizeLocale(i18n.language)
  const needsAccount =
    !signedIn && (id !== NEW || copyOf !== null || partOf !== null || idea !== null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: the language only matters when opening
  useEffect(() => {
    // Saving a new story gives it an address, and it is already open here.
    if (isPending || needsAccount || added.current === id) return
    let current = true
    setOpening('loading')
    const copy = { scene: t('blank.scene'), lead: t('blank.lead'), meter: t('blank.meter') }
    open(id, { copyOf, partOf, promptWeek, genre, mood, kind }, idea !== null, locale, copy).then(
      (next) => {
        if (!current) return
        forgetIdea()
        setOpening(next)
      },
      () => current && setOpening('failed'),
    )
    return () => {
      current = false
    }
  }, [id, copyOf, partOf, promptWeek, genre, mood, kind, isPending, needsAccount, attempt])

  if (needsAccount && !isPending) {
    return (
      <Notice text={t('open.signIn')}>
        <Link
          href={loginPath(query.size > 0 ? `${path}?${query}` : path)}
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
  if (opening === 'loading') return <StudioBones label={t('open.loading')} />
  return (
    <Studio
      key={opening.saved?.id ?? NEW}
      opening={opening}
      signedIn={signedIn}
      idea={idea}
      onAdded={(next) => {
        added.current = next
        navigate(`/create/${next}`, { replace: true })
      }}
    />
  )
}

/** The workplace before the story is in it. */
function StudioBones({ label }: { label: string }) {
  return (
    <Bones label={label} className="flex h-dvh flex-col gap-3 bg-ink p-3">
      <Bone className="h-12 shrink-0" />
      <span className="flex min-h-0 flex-1 gap-3">
        <Bone className="w-16 max-md:hidden" />
        <Bone className="flex-1" />
        <Bone className="w-80 max-lg:hidden" />
      </span>
    </Bones>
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
