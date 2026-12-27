import { assetUrl, hasAsset } from '@ep/assets'
import {
  HECKLE_STAMPS,
  type HeckleStamp,
  type SoloWatchHeckle,
  type SoloWatchState,
} from '@ep/contracts'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { sendWatchHeckle, watchStreamUrl } from '../features/solo/extrasApi.ts'
import { readSavedPlayerName, savePlayerName } from '../lib/storyFormat.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { Button, buttonClass } from '../ui/Button.tsx'
import { Input } from '../ui/Field.tsx'
import { Pill } from '../ui/Pill.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'

export function SoloWatchPage() {
  const { code } = useParams<{ code: string }>()
  const { t } = useTranslation('solo')
  const [status, setStatus] = useState<'connecting' | 'live' | 'missing'>('connecting')
  const [watch, setWatch] = useState<SoloWatchState | null>(null)
  const [name, setName] = useState(() => readSavedPlayerName() ?? '')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [rateLimited, setRateLimited] = useState(false)

  useEffect(() => {
    if (!code) return
    const es = new EventSource(watchStreamUrl(code.toUpperCase(), 'viewer'))
    let gotSnapshot = false

    es.addEventListener('watch.snapshot', (event) => {
      gotSnapshot = true
      const payload = JSON.parse((event as MessageEvent).data) as { state: SoloWatchState }
      setWatch(payload.state)
      setStatus('live')
    })
    es.addEventListener('watch.state', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as { state: SoloWatchState }
      setWatch(payload.state)
      setStatus('live')
    })
    es.addEventListener('watch.heckle', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as { heckle: SoloWatchHeckle }
      setWatch((prev) =>
        prev ? { ...prev, heckles: [...prev.heckles, payload.heckle].slice(-20) } : prev,
      )
    })
    es.addEventListener('watch.viewers', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as { viewers: number }
      setWatch((prev) => (prev ? { ...prev, viewers: payload.viewers } : prev))
    })
    es.onerror = () => {
      if (!gotSnapshot) {
        setStatus('missing')
        es.close()
      }
    }
    return () => {
      es.close()
    }
  }, [code])

  async function fireHeckle(body: string, stamp?: HeckleStamp) {
    if (!code || sending || !body.trim()) return
    const sender = name.trim() || t('you')
    savePlayerName(sender)
    setSending(true)
    setRateLimited(false)
    try {
      const res = await sendWatchHeckle(code.toUpperCase(), {
        name: sender.slice(0, 20),
        text: body.trim().slice(0, 60),
        ...(stamp && { stamp }),
      })
      if (!res.ok && res.status === 429) setRateLimited(true)
      else if (res.ok && !stamp) setText('')
    } finally {
      setSending(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void fireHeckle(text)
  }

  if (status === 'missing') {
    return (
      <StageFrame>
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="font-display text-title font-bold text-cream">{t('watch.missing')}</p>
          <Link href="/episodes" className={buttonClass('primary')}>
            {t('watch.back')}
          </Link>
        </div>
      </StageFrame>
    )
  }

  if (!watch) {
    return (
      <StageFrame>
        <p role="status" className="py-16 text-center font-display text-title text-cream-dim">
          {t('watch.waiting')}
        </p>
      </StageFrame>
    )
  }

  return (
    <StageFrame wide>
      <div className="flex flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="onair">{t('watch.viewers', { count: watch.viewers })}</Pill>
            <h1 className="font-display text-title font-black text-cream">
              {t('watch.watching', {
                name: watch.playerName || t('you'),
                title: watch.title,
              })}
            </h1>
          </div>
          <Link href={`/stories/${watch.storyId}/play`} className={buttonClass('secondary', 'sm')}>
            {t('challenge.playFull')}
          </Link>
        </header>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="relative flex min-h-80 flex-col justify-between overflow-hidden rounded-card border-3 border-ink bg-ink-soft p-5 shadow-stage">
            {hasAsset(watch.backdrop) && (
              <img
                src={assetUrl(watch.backdrop, 768)}
                alt=""
                className="pointer-events-none absolute inset-0 size-full object-cover opacity-50"
              />
            )}
            <div className="relative flex flex-wrap gap-2">
              {watch.meters.map((meter) => (
                <div
                  key={meter.label}
                  className="rounded-md border border-cream/20 bg-ink/85 px-3 py-1.5 text-caption text-cream"
                >
                  <span className="font-bold">{meter.label}: </span>
                  <span className="tabular-nums">
                    {meter.value}/{meter.goal}
                  </span>
                </div>
              ))}
            </div>

            <div className="relative mt-auto flex flex-col gap-3 pt-16">
              {watch.speakerPortrait && hasAsset(watch.speakerPortrait) && (
                <img
                  src={assetUrl(watch.speakerPortrait, 512)}
                  alt={watch.speakerName ?? ''}
                  className="h-44 self-center object-contain drop-shadow-lg"
                />
              )}
              <div className="rounded-card border-3 border-ink bg-cream p-4 text-ink shadow-stage">
                {watch.speakerName && (
                  <p className="font-display text-caption font-black text-onair">
                    {watch.speakerName}
                  </p>
                )}
                <p className="text-lead font-medium">
                  {keepThaiWords(
                    watch.endingTitle
                      ? t('watch.ended', { title: watch.endingTitle })
                      : watch.line || watch.prompt || '…',
                  )}
                </p>
              </div>
            </div>
          </section>

          <aside className="flex flex-col gap-3 rounded-card border-3 border-cream/15 bg-ink-soft p-4">
            <h2 className="font-display text-lead font-black text-cream">
              {t('watch.feedHeading')}
            </h2>
            <ul className="flex max-h-64 min-h-36 flex-col gap-2 overflow-y-auto pr-1">
              {watch.heckles.length === 0 ? (
                <li className="py-8 text-center text-small text-cream-dim">
                  {t('watch.noHeckles')}
                </li>
              ) : (
                watch.heckles.map((item) => (
                  <li key={item.id} className="rounded-md border border-cream/10 bg-ink px-3 py-2">
                    <span className="font-display text-caption font-bold text-marquee">
                      {item.name}:{' '}
                    </span>
                    <span className="text-small text-cream">{keepThaiWords(item.text)}</span>
                  </li>
                ))
              )}
            </ul>

            <div className="flex flex-wrap gap-2">
              {HECKLE_STAMPS.map((stamp) => (
                <Button
                  key={stamp}
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={sending}
                  onClick={() => void fireHeckle(t(`watch.stamps.${stamp}`), stamp)}
                >
                  {t(`watch.stamps.${stamp}`)}
                </Button>
              ))}
            </div>

            <form onSubmit={onSubmit} className="flex flex-col gap-2">
              <Input
                value={name}
                maxLength={20}
                placeholder={t('watch.namePlaceholder')}
                onChange={(e) => setName(e.target.value)}
              />
              <div className="flex gap-2">
                <Input
                  value={text}
                  maxLength={60}
                  placeholder={t('watch.hecklePlaceholder')}
                  onChange={(e) => setText(e.target.value)}
                  className="flex-1"
                />
                <Button type="submit" disabled={sending || !text.trim()}>
                  {t('watch.sendHeckle')}
                </Button>
              </div>
            </form>
            {rateLimited && (
              <p role="alert" className="text-caption text-onair">
                {t('watch.rateLimited')}
              </p>
            )}
          </aside>
        </div>
      </div>
    </StageFrame>
  )
}
