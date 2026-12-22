import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { TurnResponse, TurnStamp } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import i18n from '../app/i18n.ts'
import { stages } from '../content.ts'
import type { SonioxToken } from '../voice/sonioxClient.ts'
import { CastRig } from './CastRig.tsx'

export interface ShowtimeScoreChip {
  playerId: string
  displayName: string
  totalScore: number
  mysteryHidden: boolean
  active?: boolean
}

export interface FloatingReaction {
  id: string
  label: string
  count: number
}

export interface ShowtimeStageProps {
  stageId?: string
  stageTitle: string
  defendantName: string
  defendantSeat: number
  durationSeconds: number
  believabilityPole: number
  playbackMs: number
  phase?: 'replay' | 'verdict'
  tokens: readonly SonioxToken[]
  result: TurnResponse
  castNamesById?: Record<string, string>
  castPortraitsById?: Record<string, string>
  jurorNamesById?: Record<string, string>
  isCastSpeaking?: boolean
  getVoiceRmsLevel?: () => number
  scoreChips: readonly ShowtimeScoreChip[]
  reactions: readonly FloatingReaction[]
  onNext?: () => void
}

const DEFAULT_CAST_NAMES: Record<string, string> = Object.fromEntries(
  stages.flatMap((s) => Object.entries(s.text.cast).map(([id, meta]) => [id, meta.name])),
)

export function resolveCastName(castId: string, overrides?: Record<string, string>): string {
  return overrides?.[castId] ?? DEFAULT_CAST_NAMES[castId] ?? i18n.t('roles.mc')
}

export function poleToSavedPercent(believabilityPole: number): number {
  const clamped = Math.max(-100, Math.min(100, believabilityPole))
  return Math.round(((clamped + 100) / 200) * 100)
}

export function getActiveTokenIndex(tokens: readonly SonioxToken[], playbackMs: number): number {
  let lo = 0
  let hi = tokens.length - 1
  let candidate = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const tok = tokens[mid]
    if (tok && tok.startMs <= playbackMs) {
      candidate = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  if (candidate < 0) return -1
  for (let i = candidate; i >= Math.max(0, candidate - 1); i--) {
    const tok = tokens[i]
    if (tok && playbackMs >= tok.startMs && playbackMs <= Math.max(tok.endMs, tok.startMs + 250)) {
      return i
    }
  }
  return -1
}

export function computeTokenHighlights(
  tokens: readonly SonioxToken[],
  mustWords: readonly string[],
  bannedWords: readonly string[],
): Array<'none' | 'must' | 'banned'> {
  const joined = tokens
    .map((t) => t.text)
    .join('')
    .toLowerCase()
  const marks: Array<'none' | 'must' | 'banned'> = tokens.map(() => 'none')
  const spans: Array<{ start: number; end: number }> = []
  let cursor = 0
  for (const t of tokens) {
    spans.push({ start: cursor, end: cursor + t.text.length })
    cursor += t.text.length
  }

  const markMatches = (words: readonly string[], kind: 'must' | 'banned') => {
    for (const rawWord of words) {
      const needle = rawWord.trim().toLowerCase()
      if (!needle) continue
      let from = 0
      while (from < joined.length) {
        const idx = joined.indexOf(needle, from)
        if (idx === -1) break
        const end = idx + needle.length
        for (let i = 0; i < spans.length; i++) {
          const sp = spans[i]
          if (sp && sp.start < end && sp.end > idx) {
            marks[i] = kind
          }
        }
        from = end
      }
    }
  }

  markMatches(mustWords, 'must')
  markMatches(bannedWords, 'banned')
  return marks
}

export function formatScoreChipValue(
  chip: Pick<ShowtimeScoreChip, 'totalScore' | 'mysteryHidden'>,
): string {
  return chip.mysteryHidden ? '???' : String(Math.round(chip.totalScore))
}

function resolveStageBackground(stageId: string | undefined): string | null {
  if (!stageId) return null
  const bgAsset = `stage.${stageId}.bg` as AssetId
  return hasAsset(bgAsset) ? assetUrl(bgAsset, 1280) : null
}

const STAMP_CONFIG: Record<
  TurnStamp,
  {
    headlineKey:
      | 'stage.showtime.stampSavedHeadline'
      | 'stage.showtime.stampCapHeadline'
      | 'stage.showtime.stampChaosHeadline'
    subKey:
      | 'stage.showtime.stampSavedSub'
      | 'stage.showtime.stampCapSub'
      | 'stage.showtime.stampChaosSub'
    badgeClass: string
  }
> = {
  saved: {
    headlineKey: 'stage.showtime.stampSavedHeadline',
    subKey: 'stage.showtime.stampSavedSub',
    badgeClass: 'border-ink bg-saved text-ink',
  },
  cap: {
    headlineKey: 'stage.showtime.stampCapHeadline',
    subKey: 'stage.showtime.stampCapSub',
    badgeClass: 'border-ink bg-onair text-cream',
  },
  chaos: {
    headlineKey: 'stage.showtime.stampChaosHeadline',
    subKey: 'stage.showtime.stampChaosSub',
    badgeClass: 'border-ink bg-chaos text-ink',
  },
}

export function ShowtimeStage({
  stageId,
  stageTitle,
  defendantName,
  defendantSeat,
  durationSeconds,
  believabilityPole,
  playbackMs,
  phase,
  tokens,
  result,
  castNamesById,
  castPortraitsById,
  jurorNamesById = {},
  isCastSpeaking = false,
  getVoiceRmsLevel,
  scoreChips,
  reactions,
  onNext,
}: ShowtimeStageProps) {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion()
  const savedPct = poleToSavedPercent(believabilityPole)
  const capPct = 100 - savedPct
  const activeIdx = getActiveTokenIndex(tokens, playbackMs)
  const highlights = computeTokenHighlights(tokens, result.matchedMustWords, result.hitBannedWords)
  const lastTokenEnd = tokens.length > 0 ? Math.max(...tokens.map((t) => t.endMs)) : 0
  let runningOffset = 0
  const keyedTokens = tokens.map((tok, i) => {
    const offset = runningOffset
    runningOffset += tok.text.length
    return { tok, offset, mark: highlights[i] ?? 'none', isActive: i === activeIdx }
  })
  const effectivePhase: 'replay' | 'verdict' =
    phase ?? (tokens.length === 0 || playbackMs > lastTokenEnd ? 'verdict' : 'replay')

  const firstBannedIdx = highlights.indexOf('banned')
  const snipeStartMs = firstBannedIdx >= 0 ? (tokens[firstBannedIdx]?.startMs ?? 0) : 0
  const primarySnipe = result.snipedHits[0]
  const snipeRevealed =
    Boolean(primarySnipe) && (effectivePhase === 'verdict' || playbackMs >= snipeStartMs)

  const leadReply = result.replies[0]
  const sideReplies = result.replies.slice(1)
  const stampMeta = STAMP_CONFIG[result.stamp]
  const stageBgUrl = resolveStageBackground(stageId)

  return (
    <motion.section
      aria-label={t('stage.showtime.stageAria')}
      animate={snipeRevealed && !reducedMotion ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.35 }}
      className="relative flex min-h-full w-full flex-col justify-between overflow-hidden bg-ink p-5 text-cream motion-reduce:transform-none"
    >
      {stageBgUrl && (
        <img
          src={stageBgUrl}
          alt={stageTitle}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/25 to-ink/90" />

      {/* Top Bar: Episode + Live Believability Pole */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-display text-title font-black italic tracking-tight text-marquee">
            {t('app.wordmark')}
          </span>
          <span className="rounded-pill border-2 border-cream bg-ink-soft px-3 py-1 font-display text-caption font-bold text-cream">
            {stageTitle}
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-pill border-2 border-cream bg-ink-soft px-3 py-1">
          <span className="rounded-pill bg-onair px-2 py-0.5 font-display text-micro font-extrabold text-cream">
            {t('stage.showtime.poleCap')}
          </span>
          <div
            title={t('stage.showtime.poleTitle')}
            className="flex h-3 w-40 overflow-hidden rounded-pill border-2 border-ink bg-ink"
          >
            <div
              className="h-full bg-onair transition-all duration-normal motion-reduce:transition-none"
              style={{ width: `${capPct}%` }}
            />
            <div
              className="h-full bg-saved transition-all duration-normal motion-reduce:transition-none"
              style={{ width: `${savedPct}%` }}
            />
          </div>
          <span className="rounded-pill bg-saved px-2 py-0.5 font-display text-micro font-extrabold text-ink">
            {t('stage.showtime.poleSaved')}
          </span>
          <span className="font-display text-caption font-bold text-cream">
            {t('stage.showtime.poleSummary', { pct: savedPct })}
          </span>
        </div>

        <span className="rounded-pill bg-onair px-3 py-1 font-display text-caption font-extrabold text-cream">
          {t('stage.showtime.onAir')}
        </span>
      </header>

      {/* Middle: Side CastRigs + Roasts (Verdict) + Lead CastRig + Floating Reactions */}
      <div className="relative z-10 my-4 grid grid-cols-3 items-end gap-4">
        <div className="min-w-0 flex flex-col items-center gap-2">
          {effectivePhase === 'verdict' && sideReplies[0] && (
            <>
              <div className="w-full rounded-card border-3 border-ink bg-paper p-3 text-ink shadow-offset-chaos">
                <span className="inline-block rounded-pill bg-chaos px-2 py-0.5 font-display text-micro font-extrabold text-ink">
                  {resolveCastName(sideReplies[0].castId, castNamesById)}
                </span>
                <p className="mt-1 break-words font-display text-body font-bold text-ink">
                  “{sideReplies[0].line}”
                </p>
              </div>
              <CastRig
                stageId={stageId}
                castId={sideReplies[0].castId}
                castName={resolveCastName(sideReplies[0].castId, castNamesById)}
                pose={sideReplies[0].pose}
                portraitUrl={castPortraitsById?.[sideReplies[0].castId]}
                size="sm"
              />
            </>
          )}
        </div>

        <div className="min-w-0 flex flex-col items-center justify-end gap-2">
          {leadReply && (
            <CastRig
              stageId={stageId}
              castId={leadReply.castId}
              castName={resolveCastName(leadReply.castId, castNamesById)}
              pose={leadReply.pose}
              portraitUrl={castPortraitsById?.[leadReply.castId]}
              isSpeaking={isCastSpeaking && effectivePhase === 'verdict'}
              getVoiceRmsLevel={getVoiceRmsLevel}
              size="md"
            />
          )}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {reactions.slice(0, 6).map((r) => (
              <span
                key={r.id}
                className="rounded-pill border-2 border-ink bg-marquee px-3 py-1 font-display text-label font-extrabold text-ink shadow-offset-onair"
              >
                {r.label} x{r.count}
              </span>
            ))}
          </div>
        </div>

        <div className="min-w-0 flex flex-col items-center gap-2">
          {effectivePhase === 'verdict' && sideReplies[1] && (
            <>
              <div className="w-full rounded-card border-3 border-ink bg-paper p-3 text-ink shadow-offset-drama">
                <span className="inline-block rounded-pill bg-drama px-2 py-0.5 font-display text-micro font-extrabold text-ink">
                  {resolveCastName(sideReplies[1].castId, castNamesById)}
                </span>
                <p className="mt-1 break-words font-display text-body font-bold text-ink">
                  “{sideReplies[1].line}”
                </p>
              </div>
              <CastRig
                stageId={stageId}
                castId={sideReplies[1].castId}
                castName={resolveCastName(sideReplies[1].castId, castNamesById)}
                pose={sideReplies[1].pose}
                portraitUrl={castPortraitsById?.[sideReplies[1].castId]}
                size="sm"
              />
            </>
          )}
        </div>
      </div>

      {/* Center Verdict Dialogue + Word-Pop Subtitles + SNIPED + Stamp */}
      <div
        aria-live="polite"
        className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {snipeRevealed && primarySnipe ? (
            <div className="rounded-pill border-3 border-ink bg-marquee px-4 py-1 font-display text-label font-black text-ink shadow-offset-onair">
              {t('stage.showtime.snipedBanner', {
                bonus: primarySnipe.bonusPoints,
                juror: jurorNamesById[primarySnipe.thrownByPlayerId] ?? t('roles.jury'),
              })}
            </div>
          ) : (
            <span />
          )}

          {effectivePhase === 'verdict' && result.challengeBonus !== null && (
            <motion.p
              initial={reducedMotion ? false : { y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className={`rounded-pill border-3 border-ink px-4 py-1 font-display text-label font-black ${
                result.challengeBonus > 0 ? 'bg-saved text-ink' : 'bg-ink-soft text-cream'
              }`}
            >
              {result.challengeBonus > 0
                ? t('stage.showtime.challengeDone', { points: result.challengeBonus })
                : t('stage.showtime.challengeMissed')}
            </motion.p>
          )}

          {effectivePhase === 'verdict' && (
            <motion.div
              initial={reducedMotion ? false : { scale: 2, rotate: -14, opacity: 0 }}
              animate={{ scale: 1, rotate: 4, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 20 }}
              className={`rounded-card border-3 px-4 py-1 text-center shadow-stage ${stampMeta.badgeClass}`}
            >
              <p className="font-display text-heading font-black leading-none">
                {t(stampMeta.headlineKey)}
              </p>
              <p className="font-display text-micro font-bold">{t(stampMeta.subKey)}</p>
            </motion.div>
          )}
        </div>

        <div className="rounded-card border-3 border-logic bg-paper p-4 text-ink shadow-stage">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-pill bg-logic px-3 py-0.5 font-display text-caption font-bold text-cream">
              {effectivePhase === 'verdict' && leadReply
                ? t('stage.showtime.verdictBy', {
                    castName: resolveCastName(leadReply.castId, castNamesById),
                  })
                : t('stage.showtime.listeningClip', { defendantName })}
            </span>
            {effectivePhase === 'verdict' && (
              <span className="rounded-pill bg-ink px-3 py-0.5 font-display text-caption font-extrabold text-marquee">
                {result.aiScore} / 1000
              </span>
            )}
          </div>

          {effectivePhase === 'verdict' && leadReply && (
            <p className="mt-2 break-words font-display text-heading font-black text-ink">
              “{leadReply.line}”
            </p>
          )}

          {/* Word-Pop Transcript Strip (continuous Thai without broken spacing) */}
          <div className="mt-3 max-h-40 overflow-y-auto break-words rounded-md bg-ink p-3 text-body text-cream">
            {keyedTokens.length > 0 ? (
              keyedTokens.map(({ tok, offset, mark, isActive }) => (
                <span
                  key={`${offset}-${tok.startMs}-${tok.endMs}`}
                  className={`inline rounded-sm transition-colors motion-reduce:transition-none ${
                    mark === 'banned'
                      ? 'bg-onair px-1 font-bold text-cream'
                      : mark === 'must'
                        ? 'bg-saved px-1 font-bold text-ink'
                        : isActive
                          ? 'bg-marquee px-1 font-bold text-ink'
                          : 'text-cream-dim'
                  }`}
                >
                  {tok.text}
                </span>
              ))
            ) : (
              <span className="text-cream-dim">“{result.transcript}”</span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Score Chips (with ??? Mystery Reveal) + Next CTA */}
      <footer className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {scoreChips.map((chip) => (
            <span
              key={chip.playerId}
              className={`rounded-pill border-2 border-ink px-3 py-1 font-display text-label font-extrabold ${
                chip.mysteryHidden
                  ? 'bg-ink-soft text-marquee'
                  : chip.active
                    ? 'bg-logic text-cream'
                    : 'bg-marquee text-ink'
              }`}
            >
              {chip.displayName} {formatScoreChipValue(chip)}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-small text-cream-dim">
            {t('stage.showtime.footerMeta', {
              defendantName,
              seat: defendantSeat,
              seconds: durationSeconds.toFixed(1),
            })}
          </span>
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="min-h-11 cursor-pointer rounded-pill border-3 border-ink bg-marquee px-5 py-2 font-display text-label font-extrabold text-ink shadow-offset-onair transition-transform duration-fast ease-pop motion-reduce:transition-none hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-cream active:translate-x-press active:translate-y-press active:shadow-none"
            >
              {t('stage.showtime.nextCta')}
            </button>
          )}
        </div>
      </footer>
    </motion.section>
  )
}
