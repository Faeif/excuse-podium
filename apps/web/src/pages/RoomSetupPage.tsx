import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import { signIn } from '../lib/auth-client.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

const PLAY_MODES = [
  { id: 'party', labelKey: 'pages.roomSetup.modeParty' },
  { id: 'solo', labelKey: 'pages.roomSetup.modeSolo' },
  { id: 'online', labelKey: 'pages.roomSetup.modeOnline' },
] as const

export function RoomSetupPage() {
  const { t, i18n } = useTranslation()
  const [, navigate] = useLocation()
  const params = useParams<{ code: string }>()
  const search = useSearch()
  const initialStage =
    new URLSearchParams(search).get('stage') ?? stages[0]?.spec.id ?? 'classroom-r301'
  const [selectedStage, setSelectedStage] = useState(initialStage)
  const [mode, setMode] = useState<'party' | 'solo' | 'online'>('party')
  const [creating, setCreating] = useState(false)
  const [authNeeded, setAuthNeeded] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const roomCode = (params.code ?? 'R327').toUpperCase()

  const handleCreateLiveRoom = async () => {
    setCreating(true)
    setAuthNeeded(false)
    setErrorMsg(null)
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          stageId: selectedStage,
          locale: i18n.language.startsWith('en') ? 'en' : 'th',
          mode,
        }),
      })
      if (res.status === 401) {
        setAuthNeeded(true)
        return
      }
      if (!res.ok) {
        setErrorMsg(t('pages.roomSetup.createError'))
        return
      }
      const data = (await res.json()) as { roomCode?: string }
      if (!data.roomCode) {
        setErrorMsg(t('pages.roomSetup.createError'))
        return
      }
      navigate(
        `/room/${encodeURIComponent(data.roomCode)}?stage=${encodeURIComponent(selectedStage)}`,
      )
    } catch {
      setErrorMsg(t('pages.roomSetup.createError'))
    } finally {
      setCreating(false)
    }
  }

  return (
    <StageFrame>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div>
          <Pill tone="marquee">{t('pages.roomSetup.badge', { code: roomCode })}</Pill>
          <h1 className="mt-2 font-display text-display font-black italic text-cream">
            {t('pages.roomSetup.heading')}
          </h1>
        </div>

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

          {authNeeded && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-marquee bg-ink p-3"
            >
              <p className="text-small text-marquee">{t('pages.roomSetup.hostAuthRequired')}</p>
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  void signIn.social({
                    provider: 'google',
                    callbackURL: typeof window !== 'undefined' ? window.location.href : '/',
                  })
                }
              >
                {t('voice.billing.signInGoogleCta')}
              </Button>
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-md border-2 border-onair bg-ink p-3 text-small font-bold text-onair"
            >
              {errorMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link href="/episodes">
              <Button variant="ghost">{t('common.back')}</Button>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              {import.meta.env.DEV && (
                <Link href={`/room/${roomCode}?fake=1&stage=${selectedStage}`}>
                  <Button variant="secondary" size="md">
                    {t('pages.roomSetup.launchPreviewCta')}
                  </Button>
                </Link>
              )}
              <Button
                variant="primary"
                size="lg"
                disabled={creating}
                onClick={() => void handleCreateLiveRoom()}
              >
                {creating
                  ? t('pages.roomSetup.creatingLiveCta')
                  : t('pages.roomSetup.launchLiveCta')}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
