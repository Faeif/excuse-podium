import { assetUrl, hasAsset } from '@ep/assets'
import type { ChallengeView } from '@ep/contracts'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { ContextualPushPrompt } from '../components/ContextualPushPrompt.tsx'
import { answerChallenge, fetchChallenge } from '../features/solo/extrasApi.ts'
import { readSavedPlayerName, savePlayerName } from '../lib/storyFormat.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { HeroBones } from '../ui/Bones.tsx'
import { Button, buttonClass } from '../ui/Button.tsx'
import { Input, TextArea } from '../ui/Field.tsx'
import { Pill } from '../ui/Pill.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'

type LoadState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'failed' }
  | { status: 'ready'; challenge: ChallengeView }

export function ChallengePage() {
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation('solo')
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [name, setName] = useState(() => readSavedPlayerName() ?? '')
  const [answer, setAnswer] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [replyError, setReplyError] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!id) return
    let active = true
    setState({ status: 'loading' })
    fetchChallenge(id).then(
      (challenge) => {
        if (!active) return
        setState(challenge ? { status: 'ready', challenge } : { status: 'missing' })
      },
      () => active && setState({ status: 'failed' }),
    )
    return () => {
      active = false
    }
  }, [id])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!id || submitting || !name.trim() || !answer.trim()) return
    setSubmitting(true)
    setReplyError(false)
    savePlayerName(name.trim())
    try {
      const updated = await answerChallenge(id, {
        responderName: name.trim(),
        answer: answer.trim(),
      })
      setState({ status: 'ready', challenge: updated })
      setAnswer('')
    } catch {
      setReplyError(true)
    } finally {
      setSubmitting(false)
    }
  }

  function copyLink() {
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2500)
      })
      .catch(() => undefined)
  }

  if (state.status === 'loading') {
    return (
      <StageFrame>
        <HeroBones label={t('loading')} />
      </StageFrame>
    )
  }

  if (state.status === 'missing' || state.status === 'failed') {
    return (
      <StageFrame>
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="font-display text-title font-bold text-cream">
            {t(state.status === 'missing' ? 'challenge.missing' : 'failed')}
          </p>
          <Link href="/episodes" className={buttonClass('primary')}>
            {t('browse')}
          </Link>
        </div>
      </StageFrame>
    )
  }

  const { challenge } = state
  const playHref = `/stories/${challenge.storyId}/play`

  return (
    <StageFrame>
      <div className="flex flex-col gap-6">
        <header className="relative overflow-hidden rounded-card border-3 border-ink bg-ink-soft p-5 shadow-stage">
          {hasAsset(challenge.backdrop) && (
            <img
              src={assetUrl(challenge.backdrop, 768)}
              alt=""
              className="pointer-events-none absolute inset-0 size-full object-cover opacity-25"
            />
          )}
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
            {hasAsset(challenge.listenerPortrait) && (
              <img
                src={assetUrl(challenge.listenerPortrait, 256)}
                alt={challenge.listenerName}
                className="size-24 shrink-0 rounded-card border-3 border-cream/20 bg-ink object-contain p-1"
              />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="marquee">{keepThaiWords(challenge.storyTitle)}</Pill>
                <Pill tone={challenge.challengerBelieved ? 'saved' : 'onair'}>
                  {t(challenge.challengerBelieved ? 'challenge.believed' : 'challenge.doubted')}
                </Pill>
              </div>
              <h1 className="font-display text-heading font-black text-cream italic sm:text-display">
                {t('challenge.heading', { name: challenge.challengerName })}
              </h1>
              <p className="text-body text-cream-dim">{t('challenge.sub')}</p>
            </div>
          </div>
        </header>

        <section className="flex flex-col gap-3 rounded-card border-3 border-marquee bg-ink-soft p-5">
          <p className="font-display text-caption font-bold text-marquee">
            {t('challenge.promptLabel')} · {challenge.listenerName}
          </p>
          <p className="font-display text-title font-black text-cream">
            {keepThaiWords(challenge.prompt)}
          </p>
          <div className="grid gap-3 pt-2 md:grid-cols-2">
            <div className="rounded-md border-2 border-cream/15 bg-ink p-4">
              <p className="font-display text-caption font-bold text-cream-dim">
                {t('challenge.challengerSaid', { name: challenge.challengerName })}
              </p>
              <p className="mt-1 text-body text-cream">
                {keepThaiWords(challenge.challengerAnswer)}
              </p>
            </div>
            <div className="rounded-md border-2 border-cream/15 bg-ink p-4">
              <p className="font-display text-caption font-bold text-cream-dim">
                {t('challenge.characterReplied', { name: challenge.listenerName })}
              </p>
              <p className="mt-1 text-body text-cream">
                {keepThaiWords(challenge.challengerReply)}
              </p>
            </div>
          </div>
        </section>

        <form
          onSubmit={(e) => void onSubmit(e)}
          className="flex flex-col gap-4 rounded-card border-3 border-cream/20 bg-ink-soft p-5"
        >
          <h2 className="font-display text-title font-black text-cream">
            {t('challenge.yourTurn')}
          </h2>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="challenge-name"
              className="font-display text-caption font-bold text-cream-dim"
            >
              {t('challenge.nameLabel')}
            </label>
            <Input
              id="challenge-name"
              required
              maxLength={24}
              value={name}
              placeholder={t('challenge.namePlaceholder')}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label
              htmlFor="challenge-answer"
              className="font-display text-caption font-bold text-cream-dim"
            >
              {t('challenge.answerLabel')}
            </label>
            <TextArea
              id="challenge-answer"
              required
              rows={3}
              maxLength={320}
              value={answer}
              placeholder={t('challenge.answerPlaceholder')}
              onChange={(e) => setAnswer(e.target.value)}
            />
          </div>
          {replyError && (
            <p role="alert" className="text-small text-onair">
              {t('challenge.replyFailed')}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" size="lg" disabled={submitting || !name.trim() || !answer.trim()}>
              {t(submitting ? 'challenge.submitting' : 'challenge.submit')}
            </Button>
            <Button type="button" size="lg" variant="secondary" onClick={copyLink}>
              {t(copied ? 'challenge.copied' : 'challenge.copyLink')}
            </Button>
            <Link href={playHref} className={buttonClass('ghost', 'lg')}>
              {t('challenge.playFull')}
            </Link>
          </div>
        </form>

        <ContextualPushPrompt kind="challenge" />

        <section className="flex flex-col gap-3">
          <h2 className="font-display text-heading font-black text-cream">
            {t('challenge.repliesHeading', { count: challenge.replies.length })}
          </h2>
          {challenge.replies.length === 0 ? (
            <p className="rounded-card border-2 border-dashed border-cream/20 p-6 text-center text-body text-cream-dim">
              {t('challenge.noReplies')}
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {challenge.replies.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 rounded-card border-2 border-cream/15 bg-ink-soft p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-lead font-black text-cream">
                      {item.responderName}
                    </span>
                    <Pill tone={item.believed ? 'saved' : 'onair'}>
                      {t(item.believed ? 'challenge.believed' : 'challenge.doubted')}
                    </Pill>
                  </div>
                  <p className="text-body text-cream">{keepThaiWords(item.answer)}</p>
                  <p className="rounded-md bg-ink p-3 text-small text-cream-dim">
                    <strong className="text-cream">{challenge.listenerName}: </strong>
                    {keepThaiWords(item.reply)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </StageFrame>
  )
}
