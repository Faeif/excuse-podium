import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

const PLAY_MODES = [
  { id: 'party', labelKey: 'pages.roomSetup.modeParty' },
  { id: 'solo', labelKey: 'pages.roomSetup.modeSolo' },
  { id: 'online', labelKey: 'pages.roomSetup.modeOnline' },
] as const

export function RoomSetupPage() {
  const { t } = useTranslation()
  const params = useParams<{ code: string }>()
  const search = useSearch()
  const initialStage =
    new URLSearchParams(search).get('stage') ?? stages[0]?.spec.id ?? 'classroom-r301'
  const [selectedStage, setSelectedStage] = useState(initialStage)
  const [mode, setMode] = useState<'party' | 'solo' | 'online'>('party')
  const roomCode = (params.code ?? 'R327').toUpperCase()

  return (
    <StageFrame>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div>
          <Pill tone="marquee">{t('pages.roomSetup.badge', { code: roomCode })}</Pill>
          <h1 className="mt-2 font-display text-display font-black italic text-cream">
            {t('pages.roomSetup.heading')}
          </h1>
        </div>

        {/* [GP-02 / OPS-06] Teammate slot: wire POST /api/rooms & sliders */}
        <Card variant="stage" className="flex flex-col gap-5">
          <div>
            <p className="font-display text-label font-bold text-marquee">
              {t('pages.roomSetup.playModeLabel')}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PLAY_MODES.map((m) => (
                <Button
                  key={m.id}
                  size="sm"
                  variant={mode === m.id ? 'primary' : 'secondary'}
                  onClick={() => setMode(m.id)}
                >
                  {t(m.labelKey)}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <p className="font-display text-label font-bold text-marquee">
              {t('pages.roomSetup.pickStageLabel')}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {stages.map((s) => (
                <Button
                  key={s.spec.id}
                  size="sm"
                  variant={selectedStage === s.spec.id ? 'saved' : 'secondary'}
                  onClick={() => setSelectedStage(s.spec.id)}
                >
                  {s.text.title}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link href="/episodes">
              <Button variant="ghost">{t('common.back')}</Button>
            </Link>
            <Link href={`/room/${roomCode}?fake=1&stage=${selectedStage}`}>
              <Button variant="primary" size="lg">
                {t('pages.roomSetup.launchPreviewCta')}
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
