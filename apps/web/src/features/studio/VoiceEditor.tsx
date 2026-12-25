import {
  type Staging,
  VOICE_GAPS,
  VOICE_SOUNDS,
  VOICE_THROUGH,
  VOICE_TONES,
  type VoiceStaging,
} from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { useStudioContext } from './studioContext.ts'
import { useDirectedLine } from './useDirectedLine.ts'
import { useListen } from './useListen.ts'

/** Stands for "nothing chosen here", which a row of options cannot show otherwise. */
const BY_ITSELF = ''

/** How the line is said. What is not chosen follows the words, the brackets and the face. */
export function VoiceEditor({
  stage,
  onChange,
}: {
  stage: Staging
  onChange: (voice: VoiceStaging | undefined) => void
}) {
  const { story } = useStudioContext()
  const { t } = useTranslation('studio')
  const { line } = useDirectedLine()
  const { heard, listen } = useListen()
  const voice = stage.voice ?? {}
  const speaker = story.cast.find(({ id }) => id === line?.who)
  const row = <Key extends keyof VoiceStaging>(
    key: Key,
    options: readonly NonNullable<VoiceStaging[Key]>[],
  ) => (
    <Choice<string>
      label={t(`voice.${key}` as never)}
      value={voice[key] ?? BY_ITSELF}
      options={[
        { value: BY_ITSELF, label: t('voice.byItself') },
        ...options.map((value) => ({ value, label: t(`voice.${key}s.${value}` as never) })),
      ]}
      onPick={(next) => {
        const kept = Object.entries({ ...voice, [key]: next }).filter(([, value]) => value)
        onChange(kept.length > 0 ? (Object.fromEntries(kept) as VoiceStaging) : undefined)
      }}
    />
  )
  if (line?.who === 'you') return <p className="text-small text-cream-dim">{t('voice.you')}</p>
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        disabled={!line?.say || heard?.status === 'speaking'}
        onClick={() => {
          if (!line) return
          const { portrait, voice: borrowed } = speaker ?? {}
          const request = {
            locale: story.locale,
            say: line.say,
            ...(portrait && { who: { portrait, ...(borrowed && { voice: borrowed }) } }),
            ...(line.pose && { pose: line.pose }),
            ...(stage.voice && { voice: stage.voice }),
          }
          void listen('line', request, stage.voice?.through)
        }}
      >
        {t(heard ? `voice.${heard.status}` : 'voice.listenLine')}
      </Button>
      <p className="text-small text-cream-dim">{t('voice.brackets')}</p>
      {row('tone', VOICE_TONES)}
      {row('sound', VOICE_SOUNDS)}
      {row('gap', VOICE_GAPS)}
      {row('through', VOICE_THROUGH)}
    </>
  )
}
