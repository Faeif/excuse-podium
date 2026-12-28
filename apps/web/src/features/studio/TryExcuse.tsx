import type { SoloTurnResponse } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { TextArea } from '../../ui/Field.tsx'
import { tryExcuse } from '../create/madeStories.ts'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { useStudioContext } from './studioContext.ts'

type Try =
  | { status: 'idle' | 'asking' | 'sign-in' | 'unfinished' | 'failed' }
  | { status: 'answered'; turn: SoloTurnResponse }

const REFUSALS: Record<number, 'sign-in' | 'unfinished'> = { 401: 'sign-in', 422: 'unfinished' }

/** Says one thing to the character with the rules as they are now, before anyone plays. */
export function TryExcuse({ scene }: { scene: string }) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const [text, setText] = useState('')
  const [tried, setTried] = useState<Try>({ status: 'idle' })
  const ask = async () => {
    setTried({ status: 'asking' })
    try {
      setTried({ status: 'answered', turn: await tryExcuse(story, scene, text.trim()) })
    } catch (error) {
      const refusal = error instanceof SaveRejected ? REFUSALS[error.status] : undefined
      setTried({ status: refusal ?? 'failed' })
    }
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void ask()
      }}
      className="flex flex-col gap-2"
    >
      <TextArea
        rows={2}
        maxLength={240}
        value={text}
        aria-label={t('try.label')}
        placeholder={t('try.placeholder')}
        onChange={(event) => setText(event.target.value)}
      />
      <Button
        type="submit"
        size="sm"
        variant="danger"
        disabled={!text.trim() || tried.status === 'asking'}
      >
        {t(tried.status === 'asking' ? 'try.asking' : 'try.ask')}
      </Button>
      <div role="status">
        {tried.status === 'answered' && <Reaction turn={tried.turn} />}
        {(tried.status === 'sign-in' ||
          tried.status === 'unfinished' ||
          tried.status === 'failed') && (
          <p className="text-small text-cream">{t(`try.${tried.status}`)}</p>
        )}
      </div>
    </form>
  )
}

function Reaction({ turn }: { turn: SoloTurnResponse }) {
  const { t } = useTranslation('studio')
  const { verdict, next, beats, meters } = turn
  const talk = next.kind === 'answer' ? next.say?.talk : undefined
  const reply = beats.find(({ who }) => who !== 'you')?.say
  return (
    <div className="flex flex-col gap-2 rounded-md bg-cream p-3 text-ink">
      <p className="font-display text-label font-bold">“{reply}”</p>
      {verdict && (
        <p
          className={`font-display text-label font-black ${verdict.believed ? 'text-ink' : 'text-onair'}`}
        >
          {verdict.believed
            ? t('try.believed')
            : t(`doubted.${verdict.reason ?? 'not-convincing'}`, {
                ns: 'solo',
                word: verdict.word,
              })}
        </p>
      )}
      {talk && (
        <p className="text-small">
          {t('try.leaning', {
            sway: `${talk.sway > 0 ? '+' : ''}${talk.sway}`,
            goal: talk.goal,
            left: talk.left,
          })}
        </p>
      )}
      {verdict && (
        <ul className="flex flex-wrap gap-x-3 text-small">
          {meters.map(({ label, change }) => (
            <li key={label}>{`${label} ${change > 0 ? '+' : ''}${change}`}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
