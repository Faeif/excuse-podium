import { assetUrl } from '@ep/assets'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { loginPath } from '../features/entry/returnPath.ts'
import { updatePreferences, usePreferences } from '../features/settings/preferencesStore.ts'
import { signOut, useSession } from '../lib/auth-client.ts'
import { HostAudioMixer } from '../sfx/mixer.ts'
import { buttonClass } from '../ui/Button.tsx'
import { Button, Card, LanguageSwitcher, Pill, StageFrame } from '../ui/index.ts'
import { VoiceCloneStudio } from '../voice/VoiceCloneStudio.tsx'

const TABS = [
  { id: 'audio', labelKey: 'pages.settings.tabAudio' },
  { id: 'account', labelKey: 'pages.settings.tabAccount' },
  { id: 'display', labelKey: 'pages.settings.tabDisplay' },
  { id: 'safety', labelKey: 'pages.settings.tabSafety' },
  { id: 'data', labelKey: 'pages.settings.tabData' },
  { id: 'about', labelKey: 'pages.settings.tabAbout' },
] as const

interface AccountSummary {
  clonedVoices: number
  endingUnlocks: number
  matchesHosted: number
  walletBalance: number
}

export function SettingsPage() {
  const { t } = useTranslation()
  const { t: tSettings } = useTranslation('settings')
  const [, navigate] = useLocation()
  const { data: session } = useSession()
  const prefs = usePreferences()
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('audio')
  const [mixer] = useState(() => new HostAudioMixer())
  const [summary, setSummary] = useState<AccountSummary | null>(null)
  const [confirmWord, setConfirmWord] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteFeedback, setDeleteFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  )

  useEffect(() => {
    mixer.setVolumes({
      voice: prefs.voiceVolume,
      sfx: prefs.sfxVolume,
      music: prefs.musicVolume,
    })
    mixer.setClarityOptions({ autoDuckOnVoice: prefs.autoDuckOnVoice })
  }, [mixer, prefs.autoDuckOnVoice, prefs.musicVolume, prefs.sfxVolume, prefs.voiceVolume])

  useEffect(() => {
    if (tab !== 'data' || !session?.user) return
    let active = true
    void fetch('/api/account/summary', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { summary?: AccountSummary } | null) => {
        if (active && data?.summary) setSummary(data.summary)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [session?.user, tab])

  const handleDeleteAllData = async () => {
    if (confirmWord.trim().toUpperCase() !== 'DELETE' || deleting) return
    setDeleting(true)
    setDeleteFeedback(null)
    try {
      const res = await fetch('/api/account/data', {
        method: 'DELETE',
        credentials: 'include',
      })
      if (!res.ok) {
        setDeleteFeedback({ kind: 'err', text: tSettings('data.deleteError') })
        return
      }
      setDeleteFeedback({ kind: 'ok', text: tSettings('data.deletedToast') })
      setConfirmWord('')
      await signOut().catch(() => {})
      setTimeout(() => navigate('/'), 600)
    } catch {
      setDeleteFeedback({ kind: 'err', text: tSettings('data.deleteError') })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <StageFrame>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <aside className="flex flex-col gap-2 md:col-span-3">
          <h1 className="mb-2 font-display text-display font-black italic text-cream">
            {t('pages.settings.heading')}
          </h1>
          <div className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-11 shrink-0 cursor-pointer rounded-md px-4 py-2 text-left font-display text-label font-bold transition-colors ${
                  tab === item.id
                    ? 'bg-ink-soft text-marquee'
                    : 'text-cream-dim hover:bg-ink-soft/50 hover:text-cream'
                }`}
              >
                {t(item.labelKey)}
              </button>
            ))}
          </div>
        </aside>

        <section className="flex flex-col gap-4 md:col-span-9">
          {tab === 'audio' && (
            <>
              <Card variant="stage" className="flex flex-col gap-5 p-6">
                <h2 className="font-display text-title font-extrabold text-cream">
                  {t('pages.settings.volumeHeading')}
                </h2>

                <div className="flex flex-col gap-4">
                  {(
                    [
                      {
                        key: 'voice',
                        label: t('pages.settings.voiceLabel'),
                        val: prefs.voiceVolume,
                        onChange: (v: number) => updatePreferences({ voiceVolume: v }),
                      },
                      {
                        key: 'sfx',
                        label: t('pages.settings.sfxLabel'),
                        val: prefs.sfxVolume,
                        onChange: (v: number) => updatePreferences({ sfxVolume: v }),
                      },
                      {
                        key: 'music',
                        label: t('pages.settings.musicLabel'),
                        val: prefs.musicVolume,
                        onChange: (v: number) => updatePreferences({ musicVolume: v }),
                      },
                    ] as const
                  ).map((row) => {
                    const pct = Math.round(row.val * 100)
                    return (
                      <label key={row.key} className="grid grid-cols-12 items-center gap-4">
                        <span className="col-span-4 font-display text-body font-bold text-cream">
                          {row.label}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={pct}
                          aria-label={row.label}
                          onChange={(e) => row.onChange(Number(e.target.value) / 100)}
                          className="col-span-6 h-2 cursor-pointer accent-marquee"
                        />
                        <span className="col-span-2 text-right font-display text-body font-bold tabular-nums text-cream-dim">
                          {pct}%
                        </span>
                      </label>
                    )
                  })}
                </div>

                <div className="border-t-2 border-ink pt-4">
                  <label className="flex cursor-pointer items-center justify-between gap-4">
                    <div>
                      <p className="font-display text-body font-bold text-cream">
                        {t('pages.settings.duckTitle')}
                      </p>
                      <p className="text-small text-cream-dim">{t('pages.settings.duckDesc')}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.autoDuckOnVoice}
                      onChange={(e) => updatePreferences({ autoDuckOnVoice: e.target.checked })}
                      className="size-6 cursor-pointer accent-saved"
                    />
                  </label>
                </div>
              </Card>
              <VoiceCloneStudio />
            </>
          )}

          {tab === 'account' && (
            <Card variant="stage" className="flex flex-col gap-5 p-6">
              <h2 className="font-display text-title font-extrabold text-cream">
                {tSettings('account.heading')}
              </h2>
              {session?.user ? (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border-2 border-ink-soft bg-ink p-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={session.user.image || assetUrl('avatar.f1-creator', 256)}
                      alt={session.user.name || t('roles.host')}
                      className="size-12 rounded-pill border-2 border-marquee object-cover"
                    />
                    <div>
                      <p className="text-caption text-cream-dim">
                        {tSettings('account.signedInAs')}
                      </p>
                      <p className="font-display text-lead font-extrabold text-cream">
                        {session.user.name}
                      </p>
                      <p className="text-small text-cream-dim">{session.user.email}</p>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => void signOut().then(() => navigate('/'))}
                  >
                    {tSettings('account.signOutCta')}
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-md border-2 border-ink-soft bg-ink p-4">
                  <p className="font-display text-lead font-bold text-marquee">
                    {tSettings('account.guestTitle')}
                  </p>
                  <p className="text-body text-cream-dim">{tSettings('account.guestDesc')}</p>
                  <div>
                    <Link href={loginPath('/settings')} className={buttonClass('primary')}>
                      {tSettings('account.signInCta')}
                    </Link>
                  </div>
                </div>
              )}
            </Card>
          )}

          {tab === 'display' && (
            <div className="flex flex-col gap-4">
              <Card variant="stage" className="flex flex-col gap-5 p-6">
                <h2 className="font-display text-title font-extrabold text-cream">
                  {t('lang.label')}
                </h2>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="max-w-lg text-body text-cream-dim">{t('lang.description')}</p>
                  <LanguageSwitcher />
                </div>
              </Card>

              <Card variant="stage" className="flex flex-col gap-4 p-6">
                <h2 className="font-display text-title font-extrabold text-cream">
                  {tSettings('display.motionHeading')}
                </h2>
                <label className="flex cursor-pointer items-center justify-between gap-4">
                  <div>
                    <p className="font-display text-body font-bold text-cream">
                      {tSettings('display.reducedMotionTitle')}
                    </p>
                    <p className="text-small text-cream-dim">
                      {tSettings('display.reducedMotionDesc')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.reducedMotion}
                    onChange={(e) => updatePreferences({ reducedMotion: e.target.checked })}
                    className="size-6 cursor-pointer accent-marquee"
                  />
                </label>
                <p className="border-t border-ink-soft pt-3 text-caption text-cream-dim">
                  {tSettings('display.themeNote')}
                </p>
              </Card>
            </div>
          )}

          {tab === 'safety' && (
            <Card variant="stage" className="flex flex-col gap-5 p-6">
              <h2 className="font-display text-title font-extrabold text-cream">
                {tSettings('safety.heading')}
              </h2>
              <div className="flex flex-col gap-3 rounded-md border-2 border-saved bg-ink p-4">
                <Pill tone="saved">{tSettings('safety.pgTitle')}</Pill>
                <p className="text-body text-cream-dim">{tSettings('safety.pgDesc')}</p>
              </div>
              <div className="flex flex-col gap-2 rounded-md border-2 border-ink-soft bg-ink p-4">
                <h3 className="font-display text-lead font-bold text-marquee">
                  {tSettings('safety.voiceTitle')}
                </h3>
                <p className="text-body text-cream-dim">{tSettings('safety.voiceDesc')}</p>
              </div>
              <div>
                <Link
                  href="/privacy"
                  className="font-display text-label font-bold text-marquee underline"
                >
                  {tSettings('safety.privacyLink')}
                </Link>
              </div>
            </Card>
          )}

          {tab === 'data' && (
            <Card variant="stage" className="flex flex-col gap-5 p-6">
              <h2 className="font-display text-title font-extrabold text-cream">
                {tSettings('data.heading')}
              </h2>

              <div className="rounded-md border-2 border-ink-soft bg-ink p-4">
                <h3 className="font-display text-label font-bold text-marquee">
                  {tSettings('data.summaryTitle')}
                </h3>
                {session?.user && summary ? (
                  <ul className="mt-2 flex flex-col gap-1 text-body tabular-nums text-cream">
                    <li>{tSettings('data.summaryVoices', { count: summary.clonedVoices })}</li>
                    <li>{tSettings('data.summaryUnlocks', { count: summary.endingUnlocks })}</li>
                    <li>{tSettings('data.summaryMatches', { count: summary.matchesHosted })}</li>
                  </ul>
                ) : (
                  <p className="mt-1 text-small text-cream-dim">
                    {tSettings('data.summarySignInHint')}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-3 rounded-md border-2 border-onair bg-ink p-4">
                <h3 className="font-display text-lead font-extrabold text-onair">
                  {tSettings('data.dangerTitle')}
                </h3>
                <p className="text-small text-cream-dim">{tSettings('data.dangerDesc')}</p>

                <label className="flex flex-col gap-1">
                  <span className="text-caption font-bold text-cream">
                    {tSettings('data.confirmPrompt')}
                  </span>
                  <input
                    value={confirmWord}
                    placeholder={tSettings('data.confirmPlaceholder')}
                    onChange={(e) => setConfirmWord(e.target.value)}
                    className="min-h-11 max-w-xs rounded-md border-2 border-ink-soft bg-ink-soft px-3 py-2 font-display text-body font-bold text-cream"
                  />
                </label>

                {deleteFeedback && (
                  <p
                    role="status"
                    className={`font-display text-small font-bold ${
                      deleteFeedback.kind === 'ok' ? 'text-saved' : 'text-onair'
                    }`}
                  >
                    {deleteFeedback.text}
                  </p>
                )}

                <div>
                  <Button
                    variant="danger"
                    disabled={
                      !session?.user || confirmWord.trim().toUpperCase() !== 'DELETE' || deleting
                    }
                    onClick={() => void handleDeleteAllData()}
                  >
                    {deleting ? tSettings('data.deleting') : tSettings('data.deleteCta')}
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {tab === 'about' && (
            <Card variant="stage" className="flex flex-col gap-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-title font-extrabold text-cream">
                  {tSettings('about.heading')}
                </h2>
                <Pill tone="marquee">{tSettings('about.versionValue')}</Pill>
              </div>
              <p className="text-body text-cream-dim">{tSettings('about.tagline')}</p>
              <div className="border-t-2 border-ink-soft pt-4">
                <h3 className="font-display text-label font-bold text-marquee">
                  {tSettings('about.highlightsTitle')}
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-body text-cream">
                  <li>{tSettings('about.highlight1')}</li>
                  <li>{tSettings('about.highlight2')}</li>
                  <li>{tSettings('about.highlight3')}</li>
                </ul>
              </div>
            </Card>
          )}
        </section>
      </div>
    </StageFrame>
  )
}
