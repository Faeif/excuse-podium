import { assetUrl, hasAsset } from '@ep/assets'
import { interpolateUserToken, parseDirectedSceneScript, type StoryMediaAsset } from '@ep/contracts'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconCopy, IconPlay, IconRefresh } from '../../ui/StudioIcons.tsx'
import { DirectedSceneEditor } from './DirectedSceneEditor.tsx'

const DEMO_CAST = [
  { id: 'luna', name: 'Luna', portrait: 'cast.astra.luna.neutral' },
  { id: 'caspian', name: 'Caspian', portrait: 'cast.astra.caspian.neutral' },
  { id: 'mirelle', name: 'Mirelle', portrait: 'cast.astra.mirelle.neutral' },
] as const

const DEMO_MEDIA: StoryMediaAsset[] = [
  {
    id: 'bg-arena',
    name: 'AstraArena',
    bucket: 'backdrop',
    assetId: 'backdrop.astra-arena-day',
    aiVisible: true,
  },
  {
    id: 'bg-antique',
    name: 'AntiqueShop',
    bucket: 'backdrop',
    assetId: 'backdrop.antique-shop',
    aiVisible: true,
  },
  {
    id: 'bg-airport',
    name: 'AirportGate',
    bucket: 'backdrop',
    assetId: 'backdrop.airport-gate',
    aiVisible: true,
  },
]

const PRESETS = [
  {
    id: 'drama',
    label: 'Drama Scene',
    script: [
      '{bg::AstraArena}',
      'Warm sunlight cuts across the stone courtyard as the bell tolls.',
      'Luna::"Wait — {user}, did you really think I would not notice?"',
      'Caspian_smirk::"Relax. Every contract has a loophole if you know where to look."',
      '{user}::"Then let us settle this before the council arrives."',
    ].join('\n'),
  },
  {
    id: 'mystery',
    label: 'Mystery Reveal',
    script: [
      '{bg::AntiqueShop}',
      'Dust hangs motionless beneath the brass lamp.',
      'Mirelle::"The clock stopped at 11:42 — exactly when the vault opened."',
      '{user}::"Only three people had the key."',
      'Caspian::"And one of them is standing right behind you."',
    ].join('\n'),
  },
  {
    id: 'farewell',
    label: 'Airport Twist',
    script: [
      '{bg::AirportGate}',
      'Boarding call echoes across Terminal 4.',
      'Luna::"{user}, if you cross that gate, there is no turning back."',
      '{user}::"Then come with me."',
    ].join('\n'),
  },
] as const

/**
 * Interactive Frontia-style Directed-Scene DSL Playground embedded in `/docs/playground`.
 * Compiles 1-line = 1-frame scripts via `@ep/contracts/directedSceneDsl` in <1ms and renders
 * a live clickable iPhone stage with real Excuse Podium backdrops and character portraits.
 */
export function DirectedScenePlayground() {
  const { t } = useTranslation('studio')
  const [script, setScript] = useState<string>(PRESETS[0].script)
  const [playerName, setPlayerName] = useState('Mint')
  const [frameIdx, setFrameIdx] = useState(0)
  const [copied, setCopied] = useState(false)

  const parsed = useMemo(
    () =>
      parseDirectedSceneScript(script, {
        cast: DEMO_CAST.map((c) => ({ id: c.id, name: c.name })),
        mediaAssets: DEMO_MEDIA,
        playerName: playerName || 'You',
      }),
    [script, playerName],
  )

  const playableFrames = parsed.lines
  const clampedIdx = Math.min(frameIdx, Math.max(0, playableFrames.length - 1))
  const currentFrame = playableFrames[clampedIdx]

  const activeBackdropId = parsed.backdrop ?? DEMO_MEDIA[0]?.assetId ?? 'backdrop.astra-arena-day'

  const activeSpeaker = useMemo(() => {
    if (!currentFrame?.who) return null
    return DEMO_CAST.find((c) => c.id === currentFrame.who) ?? null
  }, [currentFrame])

  const insertChip = (snippet: string) => {
    setScript((prev) => `${prev.trimEnd()}\n${snippet}`)
  }

  const copyScript = () => {
    if (!navigator.clipboard?.writeText) return
    void navigator.clipboard.writeText(script).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    })
  }

  return (
    <section className="flex flex-col gap-4 rounded-card border border-cream/[0.12] bg-ink-soft/45 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lead font-semibold text-cream">
            Directed-Scene Script Playground (1 line = 1 frame)
          </h2>
          <p className="text-caption text-cream-dim">{t('v6.atHint')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setScript(p.script)
                setFrameIdx(0)
              }}
              className="cursor-pointer rounded-pill border border-cream/15 bg-ink px-3 py-1 text-micro font-medium text-cream/80 transition hover:border-marquee hover:text-marquee"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_280px]">
        {/* Left: Live Editor + 1-Click Insert Chips */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-micro text-cream/65">
              <span>{`{user}`}:</span>
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value.slice(0, 24))}
                className="h-7 w-28 rounded-sm border border-cream/15 bg-ink px-2 text-micro text-cream focus:border-marquee focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap items-center gap-1">
              {DEMO_MEDIA.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => insertChip(`{bg::${m.name}}`)}
                  className="cursor-pointer rounded-sm bg-cream/[0.06] px-2 py-1 font-mono text-micro text-marquee hover:bg-cream/[0.12]"
                >
                  + {`{bg::${m.name}}`}
                </button>
              ))}
              {DEMO_CAST.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => insertChip(`${c.name}::"..."`)}
                  className="cursor-pointer rounded-sm bg-cream/[0.06] px-2 py-1 font-mono text-micro text-cream/80 hover:bg-cream/[0.12]"
                >
                  + {c.name}
                </button>
              ))}
            </div>
          </div>

          <DirectedSceneEditor
            value={script}
            cast={DEMO_CAST.map((c) => ({ id: c.id, name: c.name }))}
            mediaAssets={DEMO_MEDIA}
            onChange={setScript}
            onCursorFrameChange={(idx) => setFrameIdx(idx)}
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-micro text-cream/55">
              {t('v6.frameCount', { count: playableFrames.length })}
            </span>
            <button
              type="button"
              onClick={copyScript}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-marquee px-3 py-1.5 text-caption font-semibold text-ink hover:opacity-90"
            >
              <IconCopy size={13} />
              {copied ? t('v6.copiedScript') : t('v6.copyScript')}
            </button>
          </div>
        </div>

        {/* Right: Live Clickable iPhone Preview Stage */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setFrameIdx((i) => (playableFrames.length > 0 ? (i + 1) % playableFrames.length : 0))
            }
            className="relative flex h-[480px] w-[264px] cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border-4 border-cream/25 bg-ink text-left shadow-stage"
          >
            {/* Backdrop */}
            {hasAsset(activeBackdropId) && (
              <img
                src={assetUrl(activeBackdropId)}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/45 via-transparent to-ink/90" />

            {/* Top frame pill */}
            <div className="relative z-10 flex items-center justify-between px-4 pt-3 text-micro font-semibold text-cream">
              <span className="rounded-pill bg-ink/75 px-2.5 py-0.5 backdrop-blur-sm">
                {clampedIdx + 1} / {Math.max(1, playableFrames.length)}
              </span>
              <span className="rounded-pill bg-ink/75 px-2 py-0.5 text-marquee backdrop-blur-sm">
                0ms Live
              </span>
            </div>

            {/* Active Character Cutout */}
            {activeSpeaker && (
              <div className="pointer-events-none relative z-10 flex flex-1 items-end justify-center overflow-hidden">
                <img
                  src={assetUrl(activeSpeaker.portrait)}
                  alt={activeSpeaker.name}
                  className="max-h-72 object-contain drop-shadow"
                />
              </div>
            )}

            {/* Dialogue / Narration Box */}
            <div className="relative z-20 mx-3 mb-4 rounded-card border border-cream/15 bg-ink/88 p-3.5 backdrop-blur-md">
              {activeSpeaker && (
                <p className="mb-1 text-micro font-bold text-marquee">{activeSpeaker.name}</p>
              )}
              <p className="text-caption leading-relaxed text-cream">
                {currentFrame
                  ? interpolateUserToken(currentFrame.say, playerName || 'You')
                  : t('v4.preview.emptyLine')}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFrameIdx(0)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-cream/[0.07] px-2.5 py-1 text-micro text-cream/80 hover:bg-cream/[0.14]"
            >
              <IconRefresh size={12} />
              {t('v4.preview.reset')}
            </button>
            <button
              type="button"
              onClick={() =>
                setFrameIdx((i) =>
                  playableFrames.length > 0 ? (i + 1) % playableFrames.length : 0,
                )
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-marquee/20 px-2.5 py-1 text-micro font-semibold text-marquee hover:bg-marquee/30"
            >
              <IconPlay size={12} />
              {t('v6.previewContinueHeading')}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
