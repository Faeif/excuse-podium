import { assetUrl, hasAsset } from '@ep/assets'
import {
  ADDON_COINS,
  BUILD_PACKAGES,
  type BuildPackageId,
  type DisplayViewMode,
  quoteBuildCoins,
  type StoryBuildJobSnapshot,
  type StylePresetId,
  type VisualDna,
} from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { type ClipboardEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Redirect, useLocation, useSearch } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { analyzeReferenceFile, listBuildJobs, startBuildJob } from '../features/create/buildApi.ts'
import { loginPath } from '../features/entry/returnPath.ts'
import { keepIdea } from '../features/story-chat/chatLog.ts'
import { computeBuildPercent } from '../features/studio/BuildProgressTheater.tsx'
import { MyStories } from '../features/studio/MyStories.tsx'
import { useSession } from '../lib/auth-client.ts'
import { FieldHelpTip } from '../ui/FieldHelpTip.tsx'
import { ObsidianSelect } from '../ui/ObsidianSelect.tsx'
import {
  IconBolt,
  IconBookOpen,
  IconCoin,
  IconCube,
  IconFilm,
  IconImport,
  IconMapBranch,
  IconMessageCircle,
  IconPlus,
  IconSparkles,
  IconUpload,
  IconX,
} from '../ui/StudioIcons.tsx'

const CREATE_DRAFT_KEY = 'ep:create-hub:draft:v1'
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000

type GameplayStyle = 'story' | 'mystery-phone' | 'rpg-minigame' | 'party'
type ProceduralSubStyle = 'pixel-2d' | 'stickman-2d' | 'blocky-3d' | 'custom-rig'

interface SavedCreateDraft {
  kind: 'episode' | 'soul'
  buildMode: 'instant' | 'plan'
  genre: string
  audience: 'female' | 'male' | 'all'
  viewMode: DisplayViewMode
  gameplayStyle?: GameplayStyle
  proceduralSubStyle?: ProceduralSubStyle
  stylePreset: StylePresetId
  packageId: BuildPackageId
  prompt: string
  extraCast: number
  extraCgs: number
  refs: Array<{ assetId: string; url: string }>
  visualDna: VisualDna | null
  importText: string
  importPrologue: string
  updatedAt: number
}

function loadSavedCreateDraft(): Partial<SavedCreateDraft> {
  try {
    const raw = window.localStorage.getItem(CREATE_DRAFT_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<SavedCreateDraft>
    if (typeof parsed.updatedAt === 'number' && Date.now() - parsed.updatedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(CREATE_DRAFT_KEY)
      return {}
    }
    return parsed
  } catch {
    return {}
  }
}

function clearSavedCreateDraft(): void {
  try {
    window.localStorage.removeItem(CREATE_DRAFT_KEY)
  } catch {
    // ignore storage errors
  }
}

const GENRE_PILLS = [
  'romance',
  'romance-fantasy',
  'fantasy',
  'daily',
  'school',
  'comedy',
  'horror',
  'mystery',
  'action',
  'party',
] as const

const STYLE_CARDS: readonly { id: StylePresetId; img: string; packageDefault: BuildPackageId }[] = [
  { id: 'webtoon-sharp', img: '/studio/style-webtoon-sharp.webp', packageDefault: 'quick-2d' },
  { id: 'sepia-warm', img: '/studio/style-sepia-warm.webp', packageDefault: 'quick-2d' },
  { id: 'light-novel', img: '/studio/style-light-novel.webp', packageDefault: 'quick-2d' },
  { id: 'dark-gothic', img: '/studio/style-dark-gothic.webp', packageDefault: 'quick-2d' },
  { id: 'cinematic-real', img: '/studio/style-cinematic-real.webp', packageDefault: 'custom-ref' },
  { id: 'procedural-3d', img: '/studio/style-procedural-3d.webp', packageDefault: 'procedural' },
]

/**
 * Unified Calm Creation Hub (Base44/Lovable Launcher × Frontia 2-Step Quick Create).
 * Zero raw emojis, transparent fixed package pricing, Ctrl+V Vision Reference upload,
 * Prompt Importer modal, and Read-Only Reference Masterclasses.
 */
export function CreatePage() {
  const { t, i18n } = useTranslation('studio')
  const search = useSearch()
  const [, navigate] = useLocation()
  const { data: session } = useSession()
  const { catalog } = useCatalog()
  const locale = normalizeLocale(i18n.language)

  const remixOf = new URLSearchParams(search).get('remixOf')
  const urlKind = new URLSearchParams(search).get('kind')
  const [initialDraft] = useState<Partial<SavedCreateDraft>>(() => loadSavedCreateDraft())

  const [kind, setKind] = useState<'episode' | 'soul'>(
    urlKind === 'soul'
      ? 'soul'
      : urlKind === 'episode'
        ? 'episode'
        : (initialDraft.kind ?? 'episode'),
  )
  const [buildMode, setBuildMode] = useState<'instant' | 'plan'>(
    initialDraft.buildMode ?? 'instant',
  )
  const [mobileStep, setMobileStep] = useState<1 | 2>(1)
  const [genre, setGenre] = useState<string>(initialDraft.genre ?? 'romance')
  const [audience, setAudience] = useState<'female' | 'male' | 'all'>(
    initialDraft.audience ?? 'all',
  )
  const [viewMode, setViewMode] = useState<DisplayViewMode>(initialDraft.viewMode ?? 'drama')
  const [gameplayStyle, setGameplayStyle] = useState<GameplayStyle>(
    initialDraft.gameplayStyle ?? 'story',
  )
  const [proceduralSubStyle, setProceduralSubStyle] = useState<ProceduralSubStyle>(
    initialDraft.proceduralSubStyle ?? 'pixel-2d',
  )
  const [stylePreset, setStylePreset] = useState<StylePresetId>(
    initialDraft.stylePreset ?? 'webtoon-sharp',
  )
  const [packageId, setPackageId] = useState<BuildPackageId>(initialDraft.packageId ?? 'quick-2d')
  const [prompt, setPrompt] = useState(initialDraft.prompt ?? '')
  const [extraCast, setExtraCast] = useState(initialDraft.extraCast ?? 0)
  const [extraCgs, setExtraCgs] = useState(initialDraft.extraCgs ?? 0)

  const [refs, setRefs] = useState<Array<{ assetId: string; url: string; localUrl?: string }>>(
    initialDraft.refs ?? [],
  )
  const [visualDna, setVisualDna] = useState<VisualDna | null>(initialDraft.visualDna ?? null)
  const [analyzingRef, setAnalyzingRef] = useState(false)

  const [showImport, setShowImport] = useState(false)
  const [showBlankMenu, setShowBlankMenu] = useState(false)
  const blankMenuRef = useRef<HTMLDivElement>(null)
  const [importText, setImportText] = useState(initialDraft.importText ?? '')
  const [importPrologue, setImportPrologue] = useState(initialDraft.importPrologue ?? '')

  useEffect(() => {
    if (!showBlankMenu) return
    const onPointerDown = (e: MouseEvent) => {
      if (blankMenuRef.current && !blankMenuRef.current.contains(e.target as Node)) {
        setShowBlankMenu(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowBlankMenu(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [showBlankMenu])

  const [bottomTab, setBottomTab] = useState<'mine' | 'reference'>('mine')
  const [activeJobs, setActiveJobs] = useState<StoryBuildJobSnapshot[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [errMsg, setErrMsg] = useState<string | null>(null)
  const refInput = useRef<HTMLInputElement>(null)

  // Fetch in-progress AI build jobs once on sign-in, and ONLY poll while at least 1 job is actively running
  useEffect(() => {
    if (!session?.user) {
      setActiveJobs([])
      return
    }
    let alive = true
    void listBuildJobs().then((jobs) => {
      if (!alive) return
      setActiveJobs(jobs.filter((j) => j.status === 'queued' || j.status === 'running'))
    })
    return () => {
      alive = false
    }
  }, [session?.user])

  useEffect(() => {
    if (!session?.user || activeJobs.length === 0) return
    let alive = true
    const timer = window.setInterval(() => {
      void listBuildJobs().then((jobs) => {
        if (!alive) return
        setActiveJobs(jobs.filter((j) => j.status === 'queued' || j.status === 'running'))
      })
    }, 4000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [session?.user, activeJobs.length])

  // Zero-loss client-side draft persistence across route navigation, tab switches, and reloads
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const hasContent =
          prompt.trim().length > 0 || refs.length > 0 || importText.trim().length > 0
        if (!hasContent) {
          window.localStorage.removeItem(CREATE_DRAFT_KEY)
          return
        }
        const payload: SavedCreateDraft = {
          kind,
          buildMode,
          genre,
          audience,
          viewMode,
          gameplayStyle,
          proceduralSubStyle,
          stylePreset,
          packageId,
          prompt,
          extraCast,
          extraCgs,
          refs: refs.map(({ assetId, url }) => ({ assetId, url })),
          visualDna,
          importText,
          importPrologue,
          updatedAt: Date.now(),
        }
        window.localStorage.setItem(CREATE_DRAFT_KEY, JSON.stringify(payload))
      } catch {
        // ignore storage quota errors
      }
    }, 200)
    return () => window.clearTimeout(timer)
  }, [
    kind,
    buildMode,
    genre,
    audience,
    viewMode,
    gameplayStyle,
    proceduralSubStyle,
    stylePreset,
    packageId,
    prompt,
    extraCast,
    extraCgs,
    refs,
    visualDna,
    importText,
    importPrologue,
  ])

  const resetDraft = () => {
    clearSavedCreateDraft()
    setPrompt('')
    setRefs([])
    setVisualDna(null)
    setExtraCast(0)
    setExtraCgs(0)
    setImportText('')
    setImportPrologue('')
    setErrMsg(null)
  }

  const effectivePackageId: BuildPackageId =
    kind === 'soul' && packageId !== 'manual' && packageId !== 'quick-2d' ? 'quick-2d' : packageId

  const quotedCoins = quoteBuildCoins({
    packageId: effectivePackageId,
    extraCast: kind === 'soul' ? 0 : extraCast,
    extraCgs: kind === 'soul' ? 0 : extraCgs,
    customBackdrops: 0,
    includeCutscene: false,
    mode: buildMode === 'instant' ? 'instant' : 'planned',
    isSoulOnly: kind === 'soul',
  })

  const referenceEpisodes = (catalog?.items ?? []).slice(0, 6)

  const handleUploadRef = async (file: File | undefined) => {
    if (!file?.type.startsWith('image/')) return
    if (!session?.user) {
      navigate(loginPath('/create'))
      return
    }
    const localUrl = URL.createObjectURL(file)
    setAnalyzingRef(true)
    setErrMsg(null)
    try {
      const analyzed = await analyzeReferenceFile(file)
      setRefs((prev) => [
        ...prev.filter((x) => x.assetId !== analyzed.assetId).slice(-3),
        { assetId: analyzed.assetId, url: analyzed.url, localUrl },
      ])
      setVisualDna(analyzed.visualDna)
      setStylePreset('custom-ref')
      if (packageId === 'quick-2d') setPackageId('custom-ref')
    } catch {
      URL.revokeObjectURL(localUrl)
      setErrMsg(t('v4.launcher.refError'))
    } finally {
      setAnalyzingRef(false)
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
    if (file) {
      e.preventDefault()
      void handleUploadRef(file)
    }
  }

  const pickRandomPrompt = () => {
    const bucket = kind === 'soul' ? 'soul' : genre
    const rawMap = t('v4.launcher.samplesByGenre', { returnObjects: true })
    const rawGenrePool =
      rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)
        ? (rawMap as Record<string, unknown>)[bucket]
        : undefined
    const genrePool = Array.isArray(rawGenrePool)
      ? rawGenrePool.map(String).filter((s) => s.length > 20)
      : []
    const rawFallback = t('v4.launcher.samples', { returnObjects: true })
    const pool =
      genrePool.length > 0 ? genrePool : Array.isArray(rawFallback) ? rawFallback.map(String) : []
    const others = pool.filter((p) => p !== prompt)
    setPrompt(others[Math.floor(Math.random() * others.length)] ?? pool[0] ?? '')
  }

  const handleStart = async () => {
    if (!prompt.trim()) return
    if (!session?.user) {
      keepIdea({ text: prompt.trim() })
      navigate(loginPath('/create'))
      return
    }
    setErrMsg(null)

    if (buildMode === 'plan') {
      keepIdea({ text: prompt.trim() })
      navigate('/create/new?idea=1&mode=plan')
      return
    }

    setSubmitting(true)
    try {
      const res = await startBuildJob({
        idempotencyKey: `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        mode: 'instant',
        packageId: effectivePackageId,
        isSoulOnly: kind === 'soul',
        locale,
        genre,
        audience,
        viewMode: kind === 'soul' ? 'chat-rp' : viewMode,
        ...(kind === 'episode' ? { gameplayStyle } : {}),
        ...(kind === 'episode' &&
        (stylePreset === 'procedural-3d' || effectivePackageId === 'procedural')
          ? { proceduralSubStyle }
          : {}),
        stylePreset,
        prompt: prompt.trim(),
        referenceAssetIds: refs.map((r) => r.assetId),
        ...(visualDna ? { visualDna } : {}),
        extraCast: kind === 'soul' ? 0 : extraCast,
        extraCgs: kind === 'soul' ? 0 : extraCgs,
        customBackdrops: 0,
        includeCutscene: false,
      })
      if (!res.ok) {
        setErrMsg(
          res.code === 'INSUFFICIENT_COINS'
            ? t('v4.launcher.needCoins', { coins: res.required ?? quotedCoins })
            : t('v4.launcher.startFailed'),
        )
        return
      }
      clearSavedCreateDraft()
      navigate(`/create/${res.job.storyId}?job=${encodeURIComponent(res.job.id)}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleImportSubmit = async () => {
    if (importText.trim().length < 20) return
    if (!session?.user) {
      navigate(loginPath('/create'))
      return
    }
    setSubmitting(true)
    setErrMsg(null)
    try {
      const res = await startBuildJob({
        idempotencyKey: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        mode: 'prompt_import',
        packageId: 'manual',
        isSoulOnly: false,
        locale,
        genre,
        audience,
        viewMode,
        stylePreset,
        prompt: importText.trim().slice(0, 7000),
        ...(importPrologue.trim() ? { prologueHint: importPrologue.trim().slice(0, 4000) } : {}),
        referenceAssetIds: [],
        extraCast: 0,
        extraCgs: 0,
        customBackdrops: 0,
        includeCutscene: false,
      })
      if (!res.ok) {
        setErrMsg(t('v4.launcher.startFailed'))
        return
      }
      clearSavedCreateDraft()
      navigate(`/create/${res.job.storyId}?job=${encodeURIComponent(res.job.id)}`)
    } finally {
      setSubmitting(false)
    }
  }

  if (remixOf) return <Redirect to={`/create/new?from=${encodeURIComponent(remixOf)}`} replace />

  return (
    <div className="min-h-dvh bg-ink font-sans text-cream">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pt-8 pb-28 sm:px-6 sm:pb-12">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-heading font-semibold tracking-tight text-cream">
              {t('v4.launcher.heading')}
            </h1>
            <p className="mt-1 text-small text-cream/55">{t('v4.launcher.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill bg-cream/[0.06] px-3.5 py-2 text-caption font-medium text-cream/85 transition-colors hover:bg-cream/[0.12]"
            >
              <IconImport size={15} />
              {t('v4.launcher.importBtn')}
            </button>
            <div ref={blankMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={showBlankMenu}
                aria-haspopup="menu"
                onClick={() => setShowBlankMenu((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill bg-cream/[0.08] px-3.5 py-2 text-caption font-medium text-cream transition-colors hover:bg-cream/[0.15]"
              >
                <IconPlus size={15} />
                <span>{t('v4.launcher.blankBtn')}</span>
                <span aria-hidden="true" className="text-micro text-cream/60">
                  ▾
                </span>
              </button>
              {showBlankMenu && (
                <div
                  role="menu"
                  className="absolute right-0 z-40 mt-2 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-card border border-cream/15 bg-ink-soft p-2 shadow-xl sm:right-auto sm:left-0"
                >
                  <Link
                    role="menuitem"
                    href="/create/new"
                    onClick={() => setShowBlankMenu(false)}
                    className="flex items-start gap-2.5 rounded-md p-2.5 text-left transition-colors hover:bg-cream/[0.08]"
                  >
                    <IconMapBranch size={16} className="mt-0.5 shrink-0 text-marquee" />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-caption font-semibold text-cream">
                        {t('v7.createMenu.episodeTitle')}
                      </span>
                      <span className="text-micro text-cream/60">
                        {t('v7.createMenu.episodeDesc')}
                      </span>
                    </span>
                  </Link>
                  <Link
                    role="menuitem"
                    href="/create/new?kind=soul"
                    onClick={() => setShowBlankMenu(false)}
                    className="flex items-start gap-2.5 rounded-md p-2.5 text-left transition-colors hover:bg-cream/[0.08]"
                  >
                    <IconMessageCircle size={16} className="mt-0.5 shrink-0 text-marquee" />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-caption font-semibold text-cream">
                        {t('v7.createMenu.soulTitle')}
                      </span>
                      <span className="text-micro text-cream/60">
                        {t('v7.createMenu.soulDesc')}
                      </span>
                    </span>
                  </Link>
                </div>
              )}
            </div>
            <Link
              href="/docs"
              className="inline-flex items-center gap-1.5 rounded-pill bg-cream/[0.04] px-3.5 py-2 text-caption text-cream/60 transition-colors hover:text-cream"
            >
              {t('v4.launcher.mcpBtn')}
            </Link>
          </div>
        </header>

        {/* Prompt Importer Drawer (Frontia 05_prompt_import.png) */}
        {showImport && (
          <section className="flex flex-col gap-4 rounded-card border border-cream/[0.1] bg-cream/[0.03] p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-lead font-semibold text-cream">{t('v4.import.heading')}</h2>
                <FieldHelpTip text={t('v4.import.help')} />
              </div>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="cursor-pointer text-caption text-cream/55 hover:text-cream"
              >
                {t('close')}
              </button>
            </div>
            <textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              maxLength={7000}
              placeholder={t('v4.import.promptPlaceholder')}
              className="w-full rounded-md bg-ink/80 p-3.5 text-small text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
            />
            <textarea
              rows={3}
              value={importPrologue}
              onChange={(e) => setImportPrologue(e.target.value)}
              maxLength={4000}
              placeholder={t('v4.import.prologuePlaceholder')}
              className="w-full rounded-md bg-ink/80 p-3.5 text-small text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <span className="font-mono text-micro text-cream/45 tabular-nums">
                {importText.length} / 7,000
              </span>
              <button
                type="button"
                disabled={importText.trim().length < 20 || submitting}
                onClick={() => void handleImportSubmit()}
                className="cursor-pointer rounded-pill bg-cream px-5 py-2.5 text-small font-semibold text-ink disabled:opacity-40"
              >
                {t('v4.import.submit')}
              </button>
            </div>
          </section>
        )}

        {/* Primary Unified AI Creation Composer */}
        <section className="flex flex-col gap-5 rounded-card border border-cream/[0.1] bg-cream/[0.03] p-5 sm:p-6">
          {/* Top Switch Row: Episode vs Soul & Instant vs Plan First */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-pill bg-ink p-1">
              <button
                type="button"
                onClick={() => {
                  setKind('episode')
                  if (viewMode === 'chat-rp') setViewMode('drama')
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-caption font-medium transition-colors ${
                  kind === 'episode'
                    ? 'bg-cream/[0.14] text-cream'
                    : 'text-cream/55 hover:text-cream'
                }`}
              >
                <IconMapBranch size={14} />
                {t('v4.launcher.kindEpisode')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind('soul')
                  setViewMode('chat-rp')
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-caption font-medium transition-colors ${
                  kind === 'soul' ? 'bg-cream/[0.14] text-cream' : 'text-cream/55 hover:text-cream'
                }`}
              >
                <IconMessageCircle size={14} />
                {t('v4.launcher.kindSoul')}
              </button>
            </div>

            <div className="inline-flex rounded-pill bg-ink p-1">
              <button
                type="button"
                onClick={() => setBuildMode('instant')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-caption font-medium transition-colors ${
                  buildMode === 'instant' ? 'bg-marquee text-ink' : 'text-cream/55 hover:text-cream'
                }`}
              >
                <IconBolt size={14} />
                {t('v4.launcher.modeInstant')}
              </button>
              <button
                type="button"
                onClick={() => setBuildMode('plan')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-caption font-medium transition-colors ${
                  buildMode === 'plan'
                    ? 'bg-cream/[0.14] text-cream'
                    : 'text-cream/55 hover:text-cream'
                }`}
              >
                <IconSparkles size={14} />
                {t('v4.launcher.modePlan')}
              </button>
            </div>
          </div>

          {/* Step 1 block (always shown on desktop, Step 1 on mobile) */}
          <div className={`flex flex-col gap-4 ${mobileStep === 2 ? 'hidden sm:flex' : 'flex'}`}>
            {/* Genre Pills (Soul hides Episode-only Party genre) */}
            <div className="flex flex-col gap-2">
              <span className="text-caption font-medium text-cream/70">
                {kind === 'soul' ? t('v6.createSoulToneLabel') : t('v4.launcher.genreLabel')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {GENRE_PILLS.filter((g) => (kind === 'soul' ? g !== 'party' : true)).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenre(g)}
                    className={`cursor-pointer rounded-pill px-3 py-1.5 text-caption font-medium transition-colors ${
                      genre === g
                        ? 'bg-cream text-ink'
                        : 'bg-cream/[0.05] text-cream/70 hover:bg-cream/[0.1] hover:text-cream'
                    }`}
                  >
                    {t(`v4.genres.${g}`)}
                  </button>
                ))}
              </div>
            </div>

            {/* Audience Preference */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-caption text-cream/60">{t('v4.launcher.audienceLabel')}</span>
              {(['female', 'male', 'all'] as const).map((aud) => (
                <button
                  key={aud}
                  type="button"
                  onClick={() => setAudience(aud)}
                  className={`cursor-pointer rounded-pill px-3 py-1 text-micro font-medium transition-colors ${
                    audience === aud
                      ? 'bg-cream/[0.16] text-cream ring-1 ring-cream/40'
                      : 'bg-cream/[0.04] text-cream/55 hover:text-cream'
                  }`}
                >
                  {t(`v4.audience.${aud}`)}
                </button>
              ))}
            </div>

            {/* Main Prompt Input + Paste/Upload Ref */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-caption font-medium text-cream/80">
                  {t('v4.launcher.promptLabel')}
                  <FieldHelpTip text={t('v4.launcher.promptHelp')} />
                </span>
                <div className="flex items-center gap-2">
                  {(prompt.trim().length > 0 || refs.length > 0) && (
                    <button
                      type="button"
                      onClick={resetDraft}
                      className="cursor-pointer rounded-pill bg-cream/[0.04] px-2.5 py-1 text-micro text-cream/55 hover:bg-cream/[0.1] hover:text-cream"
                    >
                      {t('v4.launcher.resetDraft')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => refInput.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-pill bg-cream/[0.06] px-2.5 py-1 text-micro text-cream/80 hover:bg-cream/[0.12]"
                  >
                    <IconUpload size={12} />
                    {analyzingRef ? t('v4.launcher.analyzingRef') : t('v4.launcher.uploadRef')}
                  </button>
                  <button
                    type="button"
                    onClick={pickRandomPrompt}
                    className="cursor-pointer rounded-pill bg-cream/[0.06] px-2.5 py-1 text-micro text-cream/80 hover:bg-cream/[0.12]"
                  >
                    {t('v4.launcher.randomSample')}
                  </button>
                </div>
              </div>
              <input
                ref={refInput}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadRef(e.target.files?.[0])}
                className="hidden"
              />
              <div className="relative">
                <textarea
                  rows={5}
                  value={prompt}
                  maxLength={2500}
                  onPaste={handlePaste}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    kind === 'soul'
                      ? t('v6.createSoulPromptPlaceholder')
                      : t('v4.launcher.promptPlaceholder')
                  }
                  className="w-full rounded-md bg-ink/85 p-3.5 pb-7 text-body leading-relaxed text-cream placeholder:text-cream/35 focus:ring-1 focus:ring-cream/30 focus:outline-none"
                />
                <span className="pointer-events-none absolute right-3 bottom-2 font-mono text-micro text-cream/40 tabular-nums">
                  {prompt.length} / 2,500
                </span>
              </div>

              {/* Extracted VisualDNA & Instant Preview Strip */}
              {(refs.length > 0 || visualDna) && (
                <div className="flex flex-wrap items-center gap-3 rounded-md border border-cream/[0.08] bg-ink/70 p-2.5">
                  {refs.map((r) => (
                    <div key={r.assetId} className="group relative size-14 shrink-0">
                      <img
                        src={r.localUrl ?? r.url}
                        alt=""
                        className="size-full rounded-sm object-cover object-top ring-1 ring-marquee/60"
                      />
                      <button
                        type="button"
                        aria-label={t('close')}
                        onClick={() =>
                          setRefs((prev) => prev.filter((item) => item.assetId !== r.assetId))
                        }
                        className="absolute -top-1.5 -right-1.5 flex size-4 cursor-pointer items-center justify-center rounded-pill bg-ink text-cream ring-1 ring-cream/30 hover:bg-onair"
                      >
                        <IconX size={10} />
                      </button>
                    </div>
                  ))}
                  {visualDna && (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-caption font-medium text-cream">
                        {visualDna.artStyle}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        {visualDna.palette.map((hex) => (
                          <span
                            key={hex}
                            style={{ backgroundColor: hex }}
                            className="size-3.5 rounded-pill ring-1 ring-cream/25"
                          />
                        ))}
                        <span className="truncate text-micro text-cream/55">
                          {visualDna.lighting}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Step 2 block (always shown on desktop, Step 2 on mobile) */}
          <div
            className={`flex flex-col gap-4 border-t border-cream/[0.08] pt-4 ${mobileStep === 1 ? 'hidden sm:flex' : 'flex'}`}
          >
            {/* Unified 6 Real Episode Format Presets (Zero Conflict between View, Gameplay, and 3D Style!) */}
            {kind === 'episode' && (
              <div className="flex flex-col gap-2">
                <span className="text-caption font-medium text-cream/75">
                  {t('v4.launcher.gameplayLabel')}
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(
                    [
                      {
                        id: 'anime-vn',
                        icon: IconFilm,
                        vm: 'drama' as const,
                        gs: 'story' as const,
                        lock3d: false,
                      },
                      {
                        id: 'mystery-escape',
                        icon: IconMapBranch,
                        vm: 'drama' as const,
                        gs: 'mystery-phone' as const,
                        lock3d: false,
                      },
                      {
                        id: 'rpg-battle',
                        icon: IconSparkles,
                        vm: 'drama' as const,
                        gs: 'rpg-minigame' as const,
                        lock3d: false,
                      },
                      {
                        id: 'viral-shorts',
                        icon: IconCube,
                        vm: 'game-stage' as const,
                        gs: 'story' as const,
                        lock3d: true,
                      },
                      {
                        id: 'party-social',
                        icon: IconMessageCircle,
                        vm: 'game-stage' as const,
                        gs: 'party' as const,
                        lock3d: false,
                      },
                      {
                        id: 'webtoon',
                        icon: IconBookOpen,
                        vm: 'novel' as const,
                        gs: 'story' as const,
                        lock3d: false,
                      },
                    ] as const
                  ).map((preset) => {
                    const Icon = preset.icon
                    const active =
                      (preset.lock3d && stylePreset === 'procedural-3d') ||
                      (!preset.lock3d &&
                        stylePreset !== 'procedural-3d' &&
                        viewMode === preset.vm &&
                        gameplayStyle === preset.gs)
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setViewMode(preset.vm)
                          setGameplayStyle(preset.gs)
                          if (preset.lock3d) {
                            setStylePreset('procedural-3d')
                            setPackageId('procedural')
                          } else if (stylePreset === 'procedural-3d') {
                            setStylePreset('webtoon-sharp')
                            setPackageId('quick-2d')
                          }
                        }}
                        className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left transition-colors ${
                          active
                            ? 'bg-cream/[0.14] text-cream ring-1 ring-marquee'
                            : 'bg-cream/[0.04] text-cream/70 hover:bg-cream/[0.08] hover:text-cream'
                        }`}
                      >
                        <Icon size={15} className="shrink-0 text-marquee" />
                        <span className="truncate text-caption font-medium">
                          {t(`v6.epFormat.${preset.id}.title`)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* 6 Bespoke Purist Option B Visual Style Cards */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-caption font-medium text-cream/75">
                  {t('v4.launcher.styleLabel')}
                </span>
                <FieldHelpTip text={t('v4.launcher.styleHelp')} />
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                {STYLE_CARDS.filter((card) => kind !== 'soul' || card.id !== 'procedural-3d').map(
                  (card) => {
                    const active = stylePreset === card.id
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          setStylePreset(card.id)
                          setPackageId(kind === 'soul' ? 'quick-2d' : card.packageDefault)
                        }}
                        className={`group relative aspect-[3/4] cursor-pointer overflow-hidden rounded-md text-left transition-all ${
                          active
                            ? 'ring-2 ring-marquee'
                            : 'opacity-80 ring-1 ring-cream/10 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={card.img}
                          alt=""
                          loading="lazy"
                          className="absolute inset-0 size-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                        />
                        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink via-ink/70 to-transparent px-2 pt-6 pb-2 text-micro font-semibold text-cream">
                          {t(`v4.styles.${card.id}`)}
                        </span>
                      </button>
                    )
                  },
                )}
              </div>
            </div>

            {/* Frontia/Purist-Style Portrait Reference Upload Card (shown prominently for Cinematic Real or Custom Ref) */}
            {(stylePreset === 'cinematic-real' ||
              stylePreset === 'custom-ref' ||
              packageId === 'custom-ref') && (
              <div className="flex flex-col gap-2 rounded-md border border-cream/[0.08] bg-ink/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-caption font-medium text-cream">
                      {t('v4.launcher.refCardTitle')}
                    </p>
                    <p className="text-micro text-cream/55">{t('v4.launcher.refCardHint')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {refs.map((r) => (
                    <div
                      key={r.assetId}
                      className="relative aspect-[3/4] w-20 overflow-hidden rounded-md ring-1 ring-marquee/60"
                    >
                      <img
                        src={r.localUrl ?? r.url}
                        alt=""
                        className="size-full object-cover object-top"
                      />
                    </div>
                  ))}
                  {refs.length < 4 && (
                    <button
                      type="button"
                      disabled={analyzingRef}
                      onClick={() => refInput.current?.click()}
                      className="flex aspect-[3/4] w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-cream/25 bg-cream/[0.03] text-micro text-cream/65 transition-colors hover:border-marquee hover:text-cream"
                    >
                      <IconPlus size={16} />
                      <span>{analyzingRef ? '...' : t('v4.launcher.uploadRef')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Procedural Sub-Style Picker (Episode only — hidden for 1:1 Soul Chat) */}
            {kind === 'episode' &&
              (stylePreset === 'procedural-3d' || effectivePackageId === 'procedural') && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-ink/60 px-3 py-2">
                  <span className="text-caption text-cream/65">
                    {t('v4.launcher.proceduralLabel')}
                  </span>
                  {(['pixel-2d', 'stickman-2d', 'blocky-3d', 'custom-rig'] as const).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setProceduralSubStyle(sub)}
                      className={`cursor-pointer rounded-pill px-2.5 py-1 text-micro font-medium transition-colors ${
                        proceduralSubStyle === sub
                          ? 'bg-marquee text-ink'
                          : 'bg-cream/[0.06] text-cream/70 hover:text-cream'
                      }`}
                    >
                      {t(`v4.launcher.procedural.${sub}`)}
                    </button>
                  ))}
                </div>
              )}

            {/* Package Tier & Transparent Dynamic Quote — strictly separated for Episode vs Soul */}
            {buildMode === 'instant' &&
              (kind === 'soul' ? (
                <div className="flex flex-col gap-3 rounded-md bg-ink/70 p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['manual', 'v4.launcher.soulPkgFree', 0],
                        ['quick-2d', 'v4.launcher.soulPkgArt', 50],
                      ] as const
                    ).map(([pkg, labelKey, coins]) => (
                      <button
                        key={pkg}
                        type="button"
                        onClick={() => setPackageId(pkg)}
                        className={`cursor-pointer rounded-pill px-3 py-1 text-caption font-medium transition-colors ${
                          effectivePackageId === pkg
                            ? 'bg-marquee text-ink'
                            : 'bg-cream/[0.06] text-cream/70 hover:text-cream'
                        }`}
                      >
                        {t(labelKey)} · {coins}
                      </button>
                    ))}
                  </div>
                  <p className="text-caption text-cream/75">{t('v4.launcher.soulPkgDesc')}</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-md bg-ink/70 p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['procedural', 'quick-2d', 'custom-ref', 'epic-saga'] as const).map((pkg) => (
                      <button
                        key={pkg}
                        type="button"
                        onClick={() => setPackageId(pkg)}
                        className={`cursor-pointer rounded-pill px-3 py-1 text-caption font-medium transition-colors ${
                          effectivePackageId === pkg
                            ? 'bg-marquee text-ink'
                            : 'bg-cream/[0.06] text-cream/70 hover:text-cream'
                        }`}
                      >
                        {t(`v4.packages.${pkg}`)} · {BUILD_PACKAGES[pkg].baseCoins}
                      </button>
                    ))}
                  </div>

                  {/* Crystal-clear summary of what is ALREADY included in this package */}
                  <p className="text-caption text-cream/85">
                    {t('v4.launcher.packageIncludes', {
                      nodes: BUILD_PACKAGES[effectivePackageId].targetNodes,
                      cast: BUILD_PACKAGES[effectivePackageId].includedCast + extraCast,
                      cgs: BUILD_PACKAGES[effectivePackageId].includedCgs + extraCgs,
                    })}
                  </p>

                  {/* Clearly labeled OPTIONAL extras beyond what the package already includes */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cream/[0.07] pt-2.5 text-micro text-cream/60">
                    <span className="inline-flex items-center gap-1">
                      {t('v4.launcher.optionalAddons')}
                      <FieldHelpTip text={t('v4.launcher.addonsHelp')} />
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span>
                          {t('v4.launcher.extraCast')} (+{ADDON_COINS.extraCast})
                        </span>
                        <div className="w-20">
                          <ObsidianSelect
                            ariaLabel={t('v4.launcher.extraCast')}
                            compact
                            value={String(extraCast)}
                            options={[0, 1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => ({
                              value: String(n),
                              label: `+${n}`,
                            }))}
                            onChange={(v) => setExtraCast(Number(v))}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span>
                          {t('v4.launcher.extraCg')} (+{ADDON_COINS.extraCg})
                        </span>
                        <div className="w-20">
                          <ObsidianSelect
                            ariaLabel={t('v4.launcher.extraCg')}
                            compact
                            value={String(extraCgs)}
                            options={[0, 1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => ({
                              value: String(n),
                              label: `+${n}`,
                            }))}
                            onChange={(v) => setExtraCgs(Number(v))}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
          </div>

          {errMsg && <p className="text-caption text-onair">{errMsg}</p>}

          {/* Footer Bar: Privacy Note + Fixed-Price Action CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-caption text-cream/45">
              {kind === 'soul' ? t('v4.launcher.soulPrivateNotice') : t('v4.launcher.privateNote')}
            </span>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              {mobileStep === 1 && (
                <button
                  type="button"
                  disabled={!prompt.trim()}
                  onClick={() => setMobileStep(2)}
                  className="h-11 flex-1 cursor-pointer rounded-pill bg-cream px-5 text-small font-semibold text-ink disabled:opacity-40 sm:hidden"
                >
                  {t('v4.launcher.nextStep')} →
                </button>
              )}
              {mobileStep === 2 && (
                <button
                  type="button"
                  onClick={() => setMobileStep(1)}
                  className="h-11 cursor-pointer rounded-pill bg-cream/[0.08] px-4 text-small text-cream sm:hidden"
                >
                  ←
                </button>
              )}
              <button
                type="button"
                disabled={!prompt.trim() || submitting}
                onClick={() => void handleStart()}
                className={`h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee px-6 text-small font-semibold text-ink transition-opacity hover:opacity-95 disabled:opacity-40 sm:inline-flex sm:flex-none ${
                  mobileStep === 1 ? 'hidden sm:inline-flex' : 'inline-flex'
                }`}
              >
                <span>
                  {submitting
                    ? t('v4.launcher.creating')
                    : buildMode === 'plan'
                      ? t('v4.launcher.startPlan')
                      : kind === 'soul'
                        ? t('v4.launcher.createSoulNow')
                        : t('v4.launcher.createNow')}
                </span>
                {buildMode === 'instant' && (
                  <span className="inline-flex items-center gap-1 rounded-pill bg-ink/15 px-2.5 py-0.5 font-mono text-caption font-bold tabular-nums">
                    <IconCoin size={13} />
                    {quotedCoins}
                  </span>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Active In-Progress AI Builds Card (visible even if creator navigated away mid-build) */}
        {activeJobs.length > 0 && (
          <section className="flex flex-col gap-2.5 rounded-panel border border-marquee/35 bg-marquee/[0.06] p-4">
            <div className="flex items-center gap-2 text-small font-semibold text-marquee">
              <IconSparkles size={16} className="animate-pulse" />
              <span>{t('v4.job.activeBuildsHeading')}</span>
            </div>
            <div className="flex flex-col gap-2">
              {activeJobs.map((job) => {
                const pct = computeBuildPercent(job)
                return (
                  <Link
                    key={job.id}
                    href={`/create/${job.storyId}?job=${encodeURIComponent(job.id)}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-ink/80 p-3 transition-colors hover:bg-ink"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-caption">
                        <span className="font-medium text-cream">
                          {t(`v4.packages.${job.packageId}`)} · {t(`v4.job.stage_${job.stage}`)}
                        </span>
                        <span className="font-mono text-micro text-marquee tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-pill bg-cream/[0.1]">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full rounded-pill bg-gradient-to-r from-onair via-chaos to-marquee transition-[width] duration-500"
                        />
                      </div>
                    </div>
                    <span className="shrink-0 rounded-pill bg-marquee px-3 py-1 text-micro font-semibold text-ink">
                      {t('v4.job.viewProgress')} →
                    </span>
                  </Link>
                )
              })}
            </div>
          </section>
        )}

        {/* Bottom Clean Shelf: My Projects | Reference Masterclasses */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2 border-b border-cream/[0.08] pb-2">
            <button
              type="button"
              onClick={() => setBottomTab('mine')}
              className={`cursor-pointer rounded-pill px-3.5 py-1.5 text-small font-medium transition-colors ${
                bottomTab === 'mine'
                  ? 'bg-cream/[0.12] text-cream'
                  : 'text-cream/55 hover:text-cream'
              }`}
            >
              {t('v4.launcher.tabMine')}
            </button>
            <button
              type="button"
              onClick={() => setBottomTab('reference')}
              className={`cursor-pointer rounded-pill px-3.5 py-1.5 text-small font-medium transition-colors ${
                bottomTab === 'reference'
                  ? 'bg-cream/[0.12] text-cream'
                  : 'text-cream/55 hover:text-cream'
              }`}
            >
              {t('v4.launcher.tabRef')} ({referenceEpisodes.length})
            </button>
          </div>

          {bottomTab === 'mine' ? (
            session?.user ? (
              <MyStories />
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-card bg-cream/[0.03] py-10 text-center">
                <p className="text-small text-cream/65">{t('v4.launcher.signInShelf')}</p>
                <Link
                  href={loginPath('/create')}
                  className="rounded-pill bg-cream px-5 py-2 text-caption font-semibold text-ink"
                >
                  {t('publish.signInCta')}
                </Link>
              </div>
            )
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {referenceEpisodes.map((item) => {
                const bg = hasAsset(item.primaryBackdropId)
                  ? assetUrl(item.primaryBackdropId, 512)
                  : undefined
                const title = pickLocale(i18n.language, item.titleTh, item.titleEn)
                return (
                  <Link
                    key={item.id}
                    href={`/create/new?from=${encodeURIComponent(item.id)}`}
                    className="group flex flex-col gap-2"
                  >
                    <div className="relative aspect-[3/4] overflow-hidden rounded-md bg-ink-soft ring-1 ring-cream/10 transition-all group-hover:ring-marquee/60">
                      {bg && (
                        <img
                          src={bg}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                      <span className="absolute top-2 left-2 rounded-pill bg-ink/80 px-2 py-0.5 text-micro text-cream/85 backdrop-blur-sm">
                        {t('v4.launcher.refBadge')}
                      </span>
                    </div>
                    <span className="line-clamp-2 text-caption font-medium text-cream/85 group-hover:text-cream">
                      {title}
                    </span>
                  </Link>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
