import type {
  CastPose,
  PropSlot,
  Stage3DPreset,
  StickmanEyeStyle,
  StickmanHair,
  StickmanOutfit,
} from '@ep/contracts'
import { color } from '@ep/tokens'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'wouter'
import {
  ALL_3D_PRESETS,
  ALL_BOX_STYLES,
  ALL_DEVICE_KINDS,
  ALL_PROPS,
  ALL_SKILLS,
  ALL_STICKMAN_EYES,
  ALL_STICKMAN_HAIR,
  ALL_STICKMAN_OUTFITS,
  ALL_TALK_MODES,
  buildLlmMarkdownSummary,
  DOCS_NAV_GROUPS,
  type DocsSectionId,
  FEATURED_SAGA_SKILLS,
  MCP_TOOL_CATALOG,
  type McpClientId,
  mcpClientSnippet,
  STARTER_PROMPTS,
  type ToolCategory,
  VALID_DOCS_SECTIONS,
} from '../features/studio/CreatorGuideData.ts'
import { DirectedScenePlayground } from '../features/studio/DirectedScenePlayground.tsx'
import { Pixel2DRenderer } from '../stage/renderers/Pixel2DRenderer.tsx'
import { Stickman2DRenderer } from '../stage/renderers/Stickman2DRenderer.tsx'
import { LazyThreeStage } from '../stage/three/LazyThreeStage.tsx'
import { Button, buttonClass } from '../ui/index.ts'
import { IconBolt, IconCopy } from '../ui/StudioIcons.tsx'

const POSES: readonly CastPose[] = ['neutral', 'roast-laugh', 'shocked-rage', 'facepalm-done']
const FLAT_SECTIONS = DOCS_NAV_GROUPS.flatMap((g) => g.items)

function useCopyText() {
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const copy = (id: string, text: string) => {
    if (!navigator.clipboard?.writeText) return
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedId(id)
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200)
      })
      .catch(() => undefined)
  }
  return { copiedId, copy }
}

/**
 * World-class 3-column Creator & MCP Documentation Portal (`/docs` & `/create/guide`).
 * Modeled on Mintlify, Stripe Docs (Copy for LLM / llms.txt), Supabase Docs, and Roblox Creator Hub.
 */
export function CreatorGuidePage() {
  const { t } = useTranslation('studio')
  const params = useParams<{ section?: string }>()
  const [location, setLocation] = useLocation()
  const basePath = location.startsWith('/docs') ? '/docs' : '/create/guide'
  const activeSection: DocsSectionId =
    params.section && VALID_DOCS_SECTIONS.has(params.section as DocsSectionId)
      ? (params.section as DocsSectionId)
      : 'overview'

  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const { copiedId, copy } = useCopyText()

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://ep-web-766whykjgq-as.a.run.app'

  // Cmd+K / Ctrl+K shortcut for instant docs search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((open) => !open)
      } else if (e.key === 'Escape') {
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const goSection = (id: DocsSectionId) => {
    setMobileNavOpen(false)
    setSearchOpen(false)
    setLocation(id === 'overview' ? basePath : `${basePath}/${id}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const currentIndex = FLAT_SECTIONS.findIndex((s) => s.id === activeSection)
  const prevItem = currentIndex > 0 ? FLAT_SECTIONS[currentIndex - 1] : null
  const nextItem =
    currentIndex >= 0 && currentIndex < FLAT_SECTIONS.length - 1
      ? FLAT_SECTIONS[currentIndex + 1]
      : null

  const tocItems = useMemo(() => getTocForSection(activeSection, t), [activeSection, t])

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const secHits = FLAT_SECTIONS.filter(
      (s) => s.id.includes(q) || t(s.labelKey).toLowerCase().includes(q),
    ).map((s) => ({ kind: 'page' as const, id: s.id, title: t(s.labelKey), sub: s.id }))
    const toolHits = MCP_TOOL_CATALOG.filter(
      (tool) => tool.name.toLowerCase().includes(q) || tool.summary.toLowerCase().includes(q),
    )
      .slice(0, 6)
      .map((tool) => ({
        kind: 'tool' as const,
        id: 'mcp-tools' as DocsSectionId,
        title: tool.name,
        sub: tool.summary,
      }))
    const skillHits = ALL_SKILLS.filter((sk) => sk.toLowerCase().includes(q))
      .slice(0, 5)
      .map((sk) => ({
        kind: 'skill' as const,
        id: 'skills' as DocsSectionId,
        title: sk,
        sub: t(`chat.skill.${sk}.about`),
      }))
    return [...secHits, ...toolHits, ...skillHits].slice(0, 12)
  }, [searchQuery, t])

  const activeNavMeta = FLAT_SECTIONS.find((s) => s.id === activeSection) ?? FLAT_SECTIONS[0]

  return (
    <div className="min-h-dvh bg-ink text-cream">
      {/* Sticky Top Docs Utility Bar (Mintlify / Stripe style) */}
      <div className="sticky top-0 z-30 border-b border-cream/10 bg-ink/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
          <div className="flex items-center gap-3 text-small">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="inline-flex min-h-9 items-center rounded-md border border-cream/15 px-2.5 text-cream lg:hidden"
            >
              ☰
            </button>
            <Link href="/create" className="text-cream-dim hover:text-marquee">
              ← {t('guide.backToCreate')}
            </Link>
            <span className="text-cream/25">/</span>
            <span className="font-semibold text-cream">{t('guide.docs.brand')}</span>
            {activeNavMeta && (
              <>
                <span className="text-cream/25 max-sm:hidden">/</span>
                <span className="text-marquee max-sm:hidden">{t(activeNavMeta.labelKey)}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex min-h-9 cursor-pointer items-center gap-3 rounded-md border border-cream/15 bg-ink-soft px-3 text-caption text-cream-dim transition hover:border-marquee/60 hover:text-cream"
            >
              <span>⌕ {t('guide.docs.searchTrigger')}</span>
              <kbd className="rounded bg-ink px-1.5 py-0.5 font-mono text-micro text-cream-dim max-sm:hidden">
                ⌘K
              </kbd>
            </button>
            <Link href="/create" className={`${buttonClass('primary', 'sm')} max-sm:hidden`}>
              {t('guide.docs.openStudio')}
            </Link>
          </div>
        </div>
      </div>

      {/* Main 3-Column Documentation Grid */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-[235px_minmax(0,1fr)] lg:px-6 xl:grid-cols-[235px_minmax(0,1fr)_210px]">
        {/* Left Navigation Tree */}
        <aside
          aria-label="Documentation Navigation"
          className={`${mobileNavOpen ? 'block' : 'hidden'} lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-3`}
        >
          <nav className="flex flex-col gap-5">
            {DOCS_NAV_GROUPS.map((group) => (
              <div key={group.id} className="flex flex-col gap-1">
                <p className="px-2.5 pb-1 text-micro font-bold tracking-wider text-cream-dim uppercase">
                  {t(group.labelKey)}
                </p>
                {group.items.map((item) => {
                  const isActive = activeSection === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => goSection(item.id)}
                      className={`flex min-h-9 w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-left text-small transition ${
                        isActive
                          ? 'bg-marquee/15 font-semibold text-marquee ring-1 ring-marquee/35'
                          : 'text-cream-dim hover:bg-cream/5 hover:text-cream'
                      }`}
                    >
                      <span className="truncate">{t(item.labelKey)}</span>
                      {item.badge && (
                        <span
                          className={`rounded-sm px-1.5 py-0.5 font-mono text-micro ${
                            isActive
                              ? 'bg-marquee text-ink font-bold'
                              : 'bg-cream/10 text-cream-dim'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>
        </aside>

        {/* Center Editorial Column */}
        <article className="mx-auto flex w-full max-w-[760px] min-w-0 flex-col gap-7">
          {/* Stripe-style LLM Action Strip */}
          <div className="flex flex-wrap items-center gap-2 border-b border-cream/10 pb-3 text-caption">
            <button
              type="button"
              onClick={() => copy('llm-page', buildLlmMarkdownSummary(origin))}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-cream/15 bg-ink-soft px-2.5 text-cream hover:border-marquee hover:text-marquee"
            >
              <IconCopy size={13} />
              <span>
                {copiedId === 'llm-page' ? t('guide.docs.copiedLlm') : t('guide.docs.copyForLlm')}
              </span>
            </button>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-cream/15 bg-ink-soft px-2.5 text-cream-dim hover:border-cream/40 hover:text-cream"
            >
              <span className="font-mono text-micro">M↓</span>
              <span>{t('guide.docs.viewLlmsTxt')}</span>
            </a>
            <button
              type="button"
              onClick={() => goSection('connect-mcp')}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-cream/15 bg-ink-soft px-2.5 text-cream-dim hover:border-cream/40 hover:text-cream"
            >
              <IconBolt size={13} />
              <span>{t('guide.nav.connectMcp')}</span>
            </button>
          </div>

          {activeSection === 'overview' && <OverviewSection onGo={goSection} />}
          {activeSection === 'connect-mcp' && (
            <ConnectMcpSection origin={origin} copiedId={copiedId} onCopy={copy} />
          )}
          {activeSection === 'visuals' && <VisualsSection onGo={goSection} />}
          {activeSection === 'mechanics' && <MechanicsSection />}
          {activeSection === 'saga-canvas' && <SagaCanvasSection onGo={goSection} />}
          {activeSection === 'playground' && (
            <>
              <DirectedScenePlayground />
              <PlaygroundSection copiedId={copiedId} onCopy={copy} />
            </>
          )}
          {activeSection === 'mcp-tools' && <McpToolsSection />}
          {activeSection === 'skills' && <SkillsSection />}
          {activeSection === 'prompts' && <PromptsSection copiedId={copiedId} onCopy={copy} />}

          {/* Clean Prev / Next Chapter Footer (Mintlify / Roblox Creator Hub pattern) */}
          <footer className="mt-4 grid grid-cols-1 gap-3 border-t border-cream/10 pt-6 sm:grid-cols-2">
            {prevItem ? (
              <button
                type="button"
                onClick={() => goSection(prevItem.id)}
                className="flex cursor-pointer flex-col items-start gap-1 rounded-card border border-cream/15 bg-ink-soft/60 p-4 text-left transition hover:border-marquee/60"
              >
                <span className="text-micro text-cream-dim">← {t('guide.docs.prevPage')}</span>
                <span className="text-label font-semibold text-cream">{t(prevItem.labelKey)}</span>
              </button>
            ) : (
              <span />
            )}
            {nextItem && (
              <button
                type="button"
                onClick={() => goSection(nextItem.id)}
                className="flex cursor-pointer flex-col items-end gap-1 rounded-card border border-cream/15 bg-ink-soft/60 p-4 text-right transition hover:border-marquee/60"
              >
                <span className="text-micro text-cream-dim">{t('guide.docs.nextPage')} →</span>
                <span className="text-label font-semibold text-cream">{t(nextItem.labelKey)}</span>
              </button>
            )}
          </footer>
        </article>

        {/* Right Rail: Numbered "On This Page" TOC (Mintlify pattern) */}
        <aside className="hidden xl:sticky xl:top-20 xl:block xl:self-start">
          <p className="mb-3 text-micro font-bold tracking-wider text-cream-dim uppercase">
            {t('guide.docs.onThisPage')}
          </p>
          <ol className="flex flex-col gap-2 border-l border-cream/10 pl-3 text-caption">
            {tocItems.map((entry, idx) => (
              <li key={entry.id}>
                <a
                  href={`#${entry.id}`}
                  className="flex items-baseline gap-2 text-cream-dim transition hover:text-marquee"
                >
                  <span className="font-mono text-micro text-cream/40">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{entry.label}</span>
                </a>
              </li>
            ))}
          </ol>
        </aside>
      </div>

      {/* Cmd+K Search Modal */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-24"
        >
          <button
            type="button"
            aria-label={t('guide.docs.closeSearch')}
            onClick={() => setSearchOpen(false)}
            className="fixed inset-0 cursor-default bg-ink/80 backdrop-blur-sm"
          />
          <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-card border border-cream/20 bg-ink shadow-stage">
            <div className="flex items-center gap-2 border-b border-cream/15 px-4 py-3">
              <span className="text-cream-dim">⌕</span>
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('guide.docs.searchPlaceholder')}
                className="w-full bg-transparent text-body text-cream placeholder:text-cream-dim focus:outline-none"
              />
              <Button size="sm" variant="ghost" onClick={() => setSearchOpen(false)}>
                ESC
              </Button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {searchQuery.trim() === '' ? (
                <div className="grid grid-cols-2 gap-1.5 p-2">
                  {FLAT_SECTIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => goSection(s.id)}
                      className="cursor-pointer rounded-md border border-cream/10 bg-ink-soft/60 px-3 py-2 text-left text-small text-cream hover:border-marquee"
                    >
                      {t(s.labelKey)}
                    </button>
                  ))}
                </div>
              ) : searchResults.length === 0 ? (
                <p className="p-4 text-center text-small text-cream-dim">
                  {t('guide.docs.noResults')}
                </p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {searchResults.map((hit) => (
                    <li key={`${hit.kind}-${hit.title}`}>
                      <button
                        type="button"
                        onClick={() => goSection(hit.id)}
                        className="flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-3 py-2 text-left hover:bg-cream/10"
                      >
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-marquee/20 px-1.5 py-0.5 font-mono text-micro text-marquee uppercase">
                            {hit.kind}
                          </span>
                          <strong className="font-mono text-small text-cream">{hit.title}</strong>
                        </div>
                        <span className="line-clamp-1 text-caption text-cream-dim">{hit.sub}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function getTocForSection(
  section: DocsSectionId,
  t: ReturnType<typeof useTranslation<'studio'>>['t'],
) {
  switch (section) {
    case 'overview':
      return [
        { id: 'quickstart-cards', label: t('guide.nav.groupStart') },
        { id: 'engine-flow', label: t('guide.nav.groupBuild') },
      ]
    case 'connect-mcp':
      return [
        { id: 'mcp-endpoint', label: t('guide.docs.connectEndpointLabel') },
        { id: 'mcp-clients', label: t('guide.docs.connectStepsTitle') },
      ]
    case 'visuals':
      return [
        { id: 'stickman-25d', label: t('guide.docs.visualsStickmanTitle') },
        { id: 'worlds-3d', label: t('guide.docs.visuals3dTitle') },
        { id: 'sandbox-sdk', label: t('guide.docs.visualsSandboxTitle') },
      ]
    case 'mechanics':
      return [
        { id: 'box-themes', label: t('guide.docs.mechanicsThemesTitle') },
        { id: 'bag-devices', label: t('guide.docs.mechanicsDevicesTitle') },
        { id: 'role-briefs', label: t('guide.docs.mechanicsRolesTitle') },
      ]
    case 'saga-canvas':
      return [
        { id: 'canvas-board', label: t('guide.docs.sagaCanvasBoardTitle') },
        { id: 'canvas-graph', label: t('guide.docs.sagaCanvasGraphTitle') },
        { id: 'canvas-mcp', label: t('guide.docs.sagaCanvasMcpTitle') },
      ]
    case 'playground':
      return [
        { id: 'live-stage', label: t('guide.docs.playgroundTitle') },
        { id: 'live-json', label: t('guide.docs.pgJsonTitle') },
      ]
    case 'mcp-tools':
      return [{ id: 'tools-list', label: t('guide.docs.toolsTitle') }]
    case 'skills':
      return [{ id: 'skills-grid', label: t('guide.docs.skillsTitle') }]
    case 'prompts':
      return [
        { id: 'master-prompt', label: t('guide.prompts.masterTitle') },
        { id: 'genre-starters', label: t('guide.prompts.startersHeading') },
      ]
  }
}

function SectionHeading({ tag, title, lead }: { tag: string; title: string; lead: string }) {
  return (
    <header className="flex flex-col gap-2">
      <span className="font-mono text-micro font-bold tracking-widest text-marquee uppercase">
        {tag}
      </span>
      <h1 className="text-heading font-bold tracking-tight text-cream md:text-display">{title}</h1>
      <p className="text-body leading-relaxed text-cream-dim">{lead}</p>
    </header>
  )
}

function OverviewSection({ onGo }: { onGo: (id: DocsSectionId) => void }) {
  const { t } = useTranslation('studio')
  return (
    <>
      <SectionHeading
        tag={t('guide.docs.overviewTag')}
        title={t('guide.docs.overviewTitle')}
        lead={t('guide.docs.overviewLead')}
      />

      {/* 3-Col Quickstart Bento Cards (Supabase / Stripe pattern) */}
      <section id="quickstart-cards" className="grid gap-4 md:grid-cols-3">
        {(
          [
            {
              to: 'connect-mcp' as const,
              icon: '⚡',
              title: t('guide.docs.cardQuickstartTitle'),
              body: t('guide.docs.cardQuickstartBody'),
            },
            {
              to: 'visuals' as const,
              icon: '🎬',
              title: t('guide.docs.cardVisualsTitle'),
              body: t('guide.docs.cardVisualsBody'),
            },
            {
              to: 'playground' as const,
              icon: '🧪',
              title: t('guide.docs.cardPlaygroundTitle'),
              body: t('guide.docs.cardPlaygroundBody'),
            },
          ] as const
        ).map((card) => (
          <button
            key={card.to}
            type="button"
            onClick={() => onGo(card.to)}
            className="flex cursor-pointer flex-col items-start gap-2 rounded-card border border-cream/15 bg-ink-soft/70 p-4 text-left transition hover:border-marquee"
          >
            <span className="text-title">{card.icon}</span>
            <h2 className="text-label font-bold text-cream">{card.title}</h2>
            <p className="text-small leading-relaxed text-cream-dim">{card.body}</p>
          </button>
        ))}
      </section>

      {/* Mintlify-style Callout */}
      <div className="rounded-card border border-logic/40 bg-logic/10 p-4 text-small leading-relaxed text-cream">
        <strong className="font-mono text-caption text-logic uppercase">NOTE — </strong>
        {t('guide.docs.architectureNote')}
      </div>

      {/* Engine Pipeline Summary Table */}
      <section id="engine-flow" className="flex flex-col gap-3">
        <h2 className="text-title font-bold text-cream">{t('guide.nav.groupBuild')}</h2>
        <div className="overflow-x-auto rounded-card border border-cream/15">
          <table className="w-full text-left text-small">
            <thead className="border-b border-cream/15 bg-ink-soft text-caption text-cream-dim">
              <tr>
                <th className="px-4 py-2.5">Layer</th>
                <th className="px-4 py-2.5">Capabilities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream/10">
              <tr>
                <td className="px-4 py-2.5 font-mono text-marquee">Actors (5)</td>
                <td className="px-4 py-2.5 text-cream-dim">
                  stickman-2d (10 outfits, 10 hair/hats, 15 props), pixel-2d (32×48), blocky-3d
                  (Roblox R6), portrait (PNGTuber/cutout), custom-2d (Sandbox)
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono text-marquee">3D Worlds (15)</td>
                <td className="px-4 py-2.5 text-cream-dim">
                  backyard-fence, voxel-meadow, bank-vault, toon-porch, donut-street, courtroom,
                  cyber-alley, dungeon, cafe, stage-arena + 5 more
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono text-marquee">Interactions (6)</td>
                <td className="px-4 py-2.5 text-cream-dim">
                  ask (+ timerSec, watchers), multi-outcome talk (7 modes), evidence, input, slider,
                  interactive canvas minigame
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono text-marquee">Multiplayer</td>
                <td className="px-4 py-2.5 text-cream-dim">
                  2P Asymmetric Co-op, 1v1 Duel, Party 3–16 & Social Deduction with private per-seat
                  roleBriefs on each phone
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function ConnectMcpSection({
  origin,
  copiedId,
  onCopy,
}: {
  origin: string
  copiedId: string | null
  onCopy: (id: string, text: string) => void
}) {
  const { t } = useTranslation('studio')
  const [client, setClient] = useState<McpClientId>('claude')
  const endpoint = `${origin}/api/mcp`
  const snippet = mcpClientSnippet(client, origin)

  return (
    <>
      <SectionHeading
        tag={t('guide.docs.connectTag')}
        title={t('guide.docs.connectTitle')}
        lead={t('guide.docs.connectLead')}
      />

      <section id="mcp-endpoint" className="flex flex-col gap-2">
        <p className="text-caption font-semibold text-cream-dim">
          {t('guide.docs.connectEndpointLabel')}
        </p>
        <div className="flex items-center justify-between gap-2 rounded-card border border-cream/15 bg-ink-soft px-4 py-3 font-mono text-small text-saved">
          <span className="truncate">{endpoint}</span>
          <Button size="sm" variant="secondary" onClick={() => onCopy('endpoint', endpoint)}>
            {copiedId === 'endpoint' ? t('guide.docs.copiedCode') : t('guide.docs.copyCode')}
          </Button>
        </div>
      </section>

      <section id="mcp-clients" className="flex flex-col gap-4">
        <h2 className="text-title font-bold text-cream">{t('guide.docs.connectStepsTitle')}</h2>
        <ol className="flex flex-col gap-2 rounded-card border border-cream/10 bg-ink-soft/50 p-4 text-small text-cream-dim">
          <li>{t('guide.docs.connectStep1')}</li>
          <li>{t('guide.docs.connectStep2')}</li>
          <li>{t('guide.docs.connectStep3')}</li>
        </ol>

        {/* Tabbed MCP Client Config Block */}
        <div className="overflow-hidden rounded-card border border-cream/15 bg-ink-soft">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream/10 px-3 py-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['claude', 'Claude Desktop'],
                  ['cursor', 'Cursor'],
                  ['antigravity', 'Antigravity'],
                  ['codex', 'Codex CLI'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setClient(id)}
                  className={`cursor-pointer rounded-md px-3 py-1 text-caption font-semibold transition ${
                    client === id
                      ? 'bg-marquee text-ink'
                      : 'text-cream-dim hover:bg-cream/10 hover:text-cream'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-micro text-cream-dim max-sm:hidden">
                {snippet.file}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onCopy(`cfg-${client}`, snippet.code)}
              >
                {copiedId === `cfg-${client}`
                  ? t('guide.docs.copiedCode')
                  : t('guide.docs.copyCode')}
              </Button>
            </div>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-small leading-relaxed text-cream">
            {snippet.code}
          </pre>
        </div>
      </section>
    </>
  )
}

function VisualsSection({ onGo }: { onGo: (id: DocsSectionId) => void }) {
  const { t } = useTranslation('studio')
  return (
    <>
      <SectionHeading
        tag={t('guide.docs.visualsTag')}
        title={t('guide.docs.visualsTitle')}
        lead={t('guide.docs.visualsLead')}
      />

      <section id="stickman-25d" className="flex flex-col gap-3">
        <h2 className="text-title font-bold text-cream">{t('guide.docs.visualsStickmanTitle')}</h2>
        <p className="text-body leading-relaxed text-cream-dim">
          {t('guide.docs.visualsStickmanBody')}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-card border border-cream/15 bg-ink-soft/60 p-3.5">
            <p className="mb-2 font-mono text-caption text-marquee">outfit (10)</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_STICKMAN_OUTFITS.map((o) => (
                <span
                  key={o}
                  className="rounded bg-ink px-2 py-0.5 font-mono text-micro text-cream"
                >
                  {o}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-card border border-cream/15 bg-ink-soft/60 p-3.5">
            <p className="mb-2 font-mono text-caption text-marquee">hair / hats / masks (10)</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_STICKMAN_HAIR.map((h) => (
                <span
                  key={h}
                  className="rounded bg-ink px-2 py-0.5 font-mono text-micro text-cream"
                >
                  {h}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="worlds-3d" className="flex flex-col gap-3">
        <h2 className="text-title font-bold text-cream">{t('guide.docs.visuals3dTitle')}</h2>
        <p className="text-body leading-relaxed text-cream-dim">{t('guide.docs.visuals3dBody')}</p>
        <div className="flex flex-wrap gap-2">
          {ALL_3D_PRESETS.map((preset) => (
            <span
              key={preset}
              className="rounded-md border border-logic/35 bg-logic/10 px-2.5 py-1 font-mono text-caption text-cream"
            >
              {preset}
            </span>
          ))}
        </div>
      </section>

      <section id="sandbox-sdk" className="flex flex-col gap-3">
        <h2 className="text-title font-bold text-cream">{t('guide.docs.visualsSandboxTitle')}</h2>
        <p className="text-body leading-relaxed text-cream-dim">
          {t('guide.docs.visualsSandboxBody')}
        </p>
        <pre className="overflow-x-auto rounded-card border border-cream/15 bg-ink-soft p-4 font-mono text-caption leading-relaxed text-saved">
          {`// Custom minigame (put_widget kind: "minigame")
function drawGame(ctx, state) {
  // state: { width, height, ms, t, leftMs, taps, pointer, knobs, finish }
  if (state.taps.length >= 3) state.finish('great', 100);
}`}
        </pre>
        <div>
          <Button onClick={() => onGo('playground')}>
            {t('guide.docs.cardPlaygroundTitle')} →
          </Button>
        </div>
      </section>
    </>
  )
}

function MechanicsSection() {
  const { t } = useTranslation('studio')
  return (
    <>
      <SectionHeading
        tag={t('guide.docs.mechanicsTag')}
        title={t('guide.docs.mechanicsTitle')}
        lead={t('guide.docs.mechanicsLead')}
      />

      <section id="box-themes" className="flex flex-col gap-3">
        <h2 className="text-title font-bold text-cream">{t('guide.docs.mechanicsThemesTitle')}</h2>
        <div className="flex flex-wrap gap-2">
          {ALL_BOX_STYLES.map((style) => (
            <span
              key={style}
              className="rounded-md border border-marquee/35 bg-marquee/10 px-2.5 py-1 font-mono text-caption text-marquee"
            >
              {style}
            </span>
          ))}
        </div>
      </section>

      <section id="bag-devices" className="flex flex-col gap-3">
        <h2 className="text-title font-bold text-cream">{t('guide.docs.mechanicsDevicesTitle')}</h2>
        <div className="flex flex-wrap gap-2">
          {ALL_DEVICE_KINDS.map((dev) => (
            <span
              key={dev}
              className="rounded-md border border-saved/35 bg-saved/10 px-2.5 py-1 font-mono text-caption text-saved"
            >
              {dev}
            </span>
          ))}
          {ALL_TALK_MODES.map((mode) => (
            <span
              key={mode}
              className="rounded-md border border-cream/20 bg-ink-soft px-2.5 py-1 font-mono text-caption text-cream-dim"
            >
              talk:{mode}
            </span>
          ))}
        </div>
      </section>

      <section
        id="role-briefs"
        className="flex flex-col gap-2 rounded-card border border-cream/15 bg-ink-soft/60 p-4"
      >
        <h2 className="text-label font-bold text-marquee">{t('guide.docs.mechanicsRolesTitle')}</h2>
        <p className="text-small leading-relaxed text-cream-dim">
          {t('guide.docs.mechanicsRolesBody')}
        </p>
      </section>
    </>
  )
}

function PlaygroundSection({
  copiedId,
  onCopy,
}: {
  copiedId: string | null
  onCopy: (id: string, text: string) => void
}) {
  const { t } = useTranslation('studio')
  const [style, setStyle] = useState<'stickman' | 'pixel' | 'blocky'>('stickman')
  const [pose, setPose] = useState<CastPose>('neutral')
  const [speaking, setSpeaking] = useState(false)
  const [outfit, setOutfit] = useState<StickmanOutfit>('police')
  const [hair, setHair] = useState<StickmanHair>('cop-cap')
  const [eyeStyle, setEyeStyle] = useState<StickmanEyeStyle>('cartoon')
  const [prop, setProp] = useState<PropSlot>('donut')
  const [stagePreset, setStagePreset] = useState<Stage3DPreset>('donut-street')

  const liveJson = useMemo(() => {
    const visual =
      style === 'stickman'
        ? {
            kind: 'stickman-2d',
            ink: color.ink,
            accent: color.logic,
            lineWidth: 5,
            headShape: 'circle',
            outfit,
            hair,
            eyeStyle,
            accessory: 'none',
            prop,
            style: 'clean',
          }
        : style === 'pixel'
          ? {
              kind: 'pixel-2d',
              palette: [color.logic, color['ink-soft'], color['cream-warm'], color.onair],
              archetype: 'detective',
              prop,
            }
          : {
              kind: 'blocky-3d',
              colors: {
                head: color.marquee,
                torso: color.logic,
                arms: color.drama,
                legs: color['ink-soft'],
              },
              face: 'smug',
              hat: 'crown',
              prop,
            }
    return JSON.stringify(
      {
        characterVisual: visual,
        stageVisual: {
          kind: 'stage-3d',
          preset: stagePreset,
          fog: 0.1,
          camera: 'wide',
          lighting: 'day',
        },
      },
      null,
      2,
    )
  }, [style, outfit, hair, eyeStyle, prop, stagePreset])

  return (
    <>
      <SectionHeading
        tag={t('guide.docs.playgroundTag')}
        title={t('guide.docs.playgroundTitle')}
        lead={t('guide.docs.playgroundLead')}
      />

      <div id="live-stage" className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        {/* Live 2.5D Hybrid Preview Canvas */}
        <div className="relative h-96 overflow-hidden rounded-card border border-cream/20 bg-ink-soft">
          <LazyThreeStage
            stageVisual={{
              kind: 'stage-3d',
              preset: stagePreset,
              fog: 0.1,
              camera: 'wide',
              lighting: 'day',
            }}
            actors={
              style === 'blocky'
                ? [
                    {
                      id: 'demo',
                      name: 'Demo',
                      pose,
                      isSpeaking: speaking,
                      slotIndex: 0,
                      slotCount: 1,
                      config: {
                        kind: 'blocky-3d',
                        colors: {
                          head: color.marquee,
                          torso: color.logic,
                          arms: color.drama,
                          legs: color['ink-soft'],
                        },
                        face: 'smug',
                        hat: 'crown',
                        prop,
                      },
                    },
                  ]
                : []
            }
            className="absolute inset-0"
          />
          {style === 'stickman' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[86%] items-end justify-center">
              <Stickman2DRenderer
                config={{
                  kind: 'stickman-2d',
                  ink: color.ink,
                  accent: color.logic,
                  lineWidth: 5,
                  headShape: 'circle',
                  outfit,
                  hair,
                  eyeStyle,
                  accessory: 'none',
                  prop,
                  style: 'clean',
                }}
                castName="Stickman Preview"
                pose={pose}
                isSpeaking={speaking}
                className="h-full w-72"
              />
            </div>
          )}
          {style === 'pixel' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[78%] items-end justify-center">
              <Pixel2DRenderer
                config={{
                  kind: 'pixel-2d',
                  palette: [color.logic, color['ink-soft'], color['cream-warm'], color.onair],
                  archetype: 'detective',
                  prop,
                }}
                castName="Pixel Preview"
                pose={pose}
                isSpeaking={speaking}
                className="h-full w-64"
              />
            </div>
          )}
        </div>

        {/* Controls Panel */}
        <div className="flex flex-col gap-3 rounded-card border border-cream/15 bg-ink-soft/70 p-4 text-small">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['stickman', 'Stickman 2.5D'],
                ['pixel', 'Pixel 32×48'],
                ['blocky', 'Blocky 3D'],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                size="sm"
                variant={style === id ? 'primary' : 'secondary'}
                onClick={() => setStyle(id)}
              >
                {label}
              </Button>
            ))}
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-caption text-cream-dim">{t('guide.docs.pgStage')}</span>
            <select
              value={stagePreset}
              onChange={(e) => setStagePreset(e.target.value as Stage3DPreset)}
              className="min-h-9 rounded-md border border-cream/20 bg-ink px-2.5 text-small text-cream"
            >
              {ALL_3D_PRESETS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>

          {style === 'stickman' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-caption text-cream-dim">{t('guide.docs.pgOutfit')}</span>
                  <select
                    value={outfit}
                    onChange={(e) => setOutfit(e.target.value as StickmanOutfit)}
                    className="min-h-9 rounded-md border border-cream/20 bg-ink px-2 text-small text-cream"
                  >
                    {ALL_STICKMAN_OUTFITS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-caption text-cream-dim">{t('guide.docs.pgHair')}</span>
                  <select
                    value={hair}
                    onChange={(e) => setHair(e.target.value as StickmanHair)}
                    className="min-h-9 rounded-md border border-cream/20 bg-ink px-2 text-small text-cream"
                  >
                    {ALL_STICKMAN_HAIR.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-caption text-cream-dim">{t('guide.docs.pgEyes')}</span>
                <select
                  value={eyeStyle}
                  onChange={(e) => setEyeStyle(e.target.value as StickmanEyeStyle)}
                  className="min-h-9 rounded-md border border-cream/20 bg-ink px-2 text-small text-cream"
                >
                  {ALL_STICKMAN_EYES.map((ey) => (
                    <option key={ey} value={ey}>
                      {ey}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-caption text-cream-dim">{t('guide.docs.pgProp')}</span>
            <select
              value={prop}
              onChange={(e) => setProp(e.target.value as PropSlot)}
              className="min-h-9 rounded-md border border-cream/20 bg-ink px-2 text-small text-cream"
            >
              {ALL_PROPS.map((pr) => (
                <option key={pr} value={pr}>
                  {pr}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap gap-1.5">
            {POSES.map((p) => (
              <Button
                key={p}
                size="sm"
                variant={pose === p ? 'primary' : 'secondary'}
                onClick={() => setPose(p)}
              >
                {p}
              </Button>
            ))}
            <Button
              size="sm"
              variant={speaking ? 'saved' : 'secondary'}
              onClick={() => setSpeaking((s) => !s)}
            >
              {speaking ? t('guide.playground.speakingOn') : t('guide.playground.speakingOff')}
            </Button>
          </div>
        </div>
      </div>

      {/* Live Exportable JSON Panel */}
      <section
        id="live-json"
        className="overflow-hidden rounded-card border border-cream/15 bg-ink-soft"
      >
        <div className="flex items-center justify-between border-b border-cream/10 px-4 py-2.5">
          <span className="font-mono text-caption text-marquee">{t('guide.docs.pgJsonTitle')}</span>
          <Button size="sm" variant="secondary" onClick={() => onCopy('live-json', liveJson)}>
            {copiedId === 'live-json' ? t('guide.docs.copiedCode') : t('guide.docs.copyCode')}
          </Button>
        </div>
        <pre className="overflow-x-auto p-4 font-mono text-caption leading-relaxed text-cream">
          {liveJson}
        </pre>
      </section>
    </>
  )
}

function McpToolsSection() {
  const { t } = useTranslation('studio')
  const [cat, setCat] = useState<'all' | ToolCategory>('all')
  const filtered =
    cat === 'all' ? MCP_TOOL_CATALOG : MCP_TOOL_CATALOG.filter((tool) => tool.category === cat)

  return (
    <>
      <SectionHeading
        tag={t('guide.docs.toolsTag')}
        title={t('guide.docs.toolsTitle')}
        lead={t('guide.docs.toolsLead')}
      />

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['all', t('guide.docs.toolsFilterAll')],
            ['saga', t('guide.docs.toolsFilterSaga')],
            ['media', t('guide.docs.toolsFilterMedia')],
            ['story', t('guide.docs.toolsFilterStory')],
            ['cast', t('guide.docs.toolsFilterCast')],
            ['scenes', t('guide.docs.toolsFilterScenes')],
            ['items', t('guide.docs.toolsFilterItems')],
            ['test', t('guide.docs.toolsFilterTest')],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            size="sm"
            variant={cat === id ? 'primary' : 'secondary'}
            onClick={() => setCat(id)}
          >
            {label}
          </Button>
        ))}
      </div>

      <section id="tools-list" className="flex flex-col gap-3">
        {filtered.map((tool) => (
          <div
            key={tool.name}
            className="flex flex-col gap-2 rounded-card border border-cream/15 bg-ink-soft/60 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <code className="font-mono text-label font-bold text-marquee">{tool.name}</code>
              <span className="rounded bg-cream/10 px-2 py-0.5 font-mono text-micro text-cream-dim uppercase">
                {tool.category}
              </span>
            </div>
            <p className="text-small leading-relaxed text-cream-dim">{tool.summary}</p>
            {tool.params.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tool.params.map((p) => (
                  <span
                    key={p.name}
                    className={`rounded px-2 py-0.5 font-mono text-micro ${
                      p.optional
                        ? 'border border-cream/15 text-cream-dim'
                        : 'border border-saved/40 bg-saved/10 text-saved'
                    }`}
                  >
                    {p.name}
                    {!p.optional ? ` · ${t('guide.docs.toolsRequired')}` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  )
}

function SagaCanvasSection({ onGo }: { onGo: (id: DocsSectionId) => void }) {
  const { t } = useTranslation('studio')
  return (
    <>
      <SectionHeading
        tag={t('guide.docs.sagaCanvasTag')}
        title={t('guide.docs.sagaCanvasTitle')}
        lead={t('guide.docs.sagaCanvasLead')}
      />
      <section
        id="canvas-board"
        className="flex flex-col gap-2 rounded-card border border-cream/15 bg-ink-soft/60 p-5"
      >
        <h2 className="text-lead font-bold text-marquee">{t('guide.docs.sagaCanvasBoardTitle')}</h2>
        <p className="text-small leading-relaxed text-cream-dim">
          {t('guide.docs.sagaCanvasBoardBody')}
        </p>
      </section>
      <section
        id="canvas-graph"
        className="flex flex-col gap-2 rounded-card border border-cream/15 bg-ink-soft/60 p-5"
      >
        <h2 className="text-lead font-bold text-saved">{t('guide.docs.sagaCanvasGraphTitle')}</h2>
        <p className="text-small leading-relaxed text-cream-dim">
          {t('guide.docs.sagaCanvasGraphBody')}
        </p>
      </section>
      <section
        id="canvas-mcp"
        className="flex flex-col gap-3 rounded-card border border-marquee/35 bg-ink-soft/75 p-5"
      >
        <h2 className="text-lead font-bold text-cream">{t('guide.docs.sagaCanvasMcpTitle')}</h2>
        <p className="text-small leading-relaxed text-cream-dim">
          {t('guide.docs.sagaCanvasMcpBody')}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant="primary" onClick={() => onGo('mcp-tools')}>
            {t('guide.nav.mcpTools')} →
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onGo('prompts')}>
            {t('guide.nav.prompts')} →
          </Button>
        </div>
      </section>
    </>
  )
}

function SkillsSection() {
  const { t } = useTranslation('studio')
  return (
    <>
      <SectionHeading
        tag={t('guide.docs.skillsTag')}
        title={t('guide.docs.skillsTitle')}
        lead={t('guide.docs.skillsLead')}
      />
      <section id="skills-grid" className="grid gap-3 sm:grid-cols-2">
        {ALL_SKILLS.map((skill) => {
          const isSaga = FEATURED_SAGA_SKILLS.has(skill)
          return (
            <div
              key={skill}
              className={`flex flex-col gap-1 rounded-card border p-3.5 ${
                isSaga ? 'border-marquee/50 bg-marquee/10' : 'border-cream/15 bg-ink-soft/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <code className="font-mono text-caption font-bold text-saved">{skill}</code>
                {isSaga && (
                  <span className="rounded-pill bg-marquee px-2 py-0.5 font-display text-micro font-black text-ink">
                    {t('guide.docs.skillsFeaturedSaga')}
                  </span>
                )}
              </div>
              <p className="text-small font-semibold text-cream">{t(`chat.skill.${skill}.name`)}</p>
              <p className="text-caption leading-relaxed text-cream-dim">
                {t(`chat.skill.${skill}.about`)}
              </p>
            </div>
          )
        })}
      </section>
    </>
  )
}

function PromptsSection({
  copiedId,
  onCopy,
}: {
  copiedId: string | null
  onCopy: (id: string, text: string) => void
}) {
  const { t } = useTranslation('studio')
  const masterText = t('guide.prompts.masterBody')
  return (
    <>
      <SectionHeading
        tag={t('guide.docs.promptsTag')}
        title={t('guide.docs.promptsTitle')}
        lead={t('guide.docs.promptsLead')}
      />

      <section
        id="master-prompt"
        className="flex flex-col gap-3 rounded-card border border-marquee/40 bg-ink-soft/80 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-label font-bold text-marquee">{t('guide.prompts.masterTitle')}</h2>
          <Button size="sm" onClick={() => onCopy('master', masterText)}>
            {copiedId === 'master' ? t('guide.prompts.copied') : t('guide.prompts.copy')}
          </Button>
        </div>
        <pre className="overflow-x-auto rounded-md bg-ink p-3.5 font-mono text-caption leading-relaxed whitespace-pre-wrap text-cream">
          {masterText}
        </pre>
      </section>

      <section id="genre-starters" className="grid gap-3 md:grid-cols-2">
        {STARTER_PROMPTS.map((item) => {
          const text = t(item.bodyKey)
          return (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-card border border-cream/15 bg-ink-soft/60 p-4"
            >
              <div className="flex flex-col gap-1.5">
                <span className="self-start rounded bg-cream/10 px-2 py-0.5 font-mono text-micro text-marquee">
                  {item.badge}
                </span>
                <h3 className="text-label font-bold text-cream">{t(item.titleKey)}</h3>
                <p className="text-caption leading-relaxed text-cream-dim">{text}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => onCopy(item.id, text)}>
                  {copiedId === item.id ? t('guide.prompts.copied') : t('guide.prompts.copy')}
                </Button>
                <Link href="/create" className={buttonClass('ghost', 'sm')}>
                  {t('guide.docs.openStudio')} →
                </Link>
              </div>
            </div>
          )
        })}
      </section>
    </>
  )
}
