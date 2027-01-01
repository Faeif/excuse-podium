import { readVoiceName } from '@ep/contracts'
import { patchCast } from '@ep/contracts/story-edit'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { libraryKey } from './library.ts'
import { chosen, useStudioContext } from './studioContext.ts'
import { useListen } from './useListen.ts'
import { useOwnVoices, VoicePicker } from './VoicePicker.tsx'
import { findCatalogSpeaker } from './voiceCatalog.ts'

const LONGEST_SAMPLE = 120

/** Whose voice the chosen character speaks with. */
export function CastVoice() {
  const studio = useStudioContext()
  const { story, edit } = studio
  const { member } = chosen(studio)
  const { t } = useTranslation('studio')
  const { t: name } = useTranslation('library')
  const [isPicking, setIsPicking] = useState(false)
  const { heard, listen } = useListen()
  const own = useOwnVoices()
  const { portrait, voice } = member
  const cloned = readVoiceName(voice)
  const speaker = findCatalogSpeaker(voice)
  const isMissing = !voice && portrait.startsWith('own.')
  const whose = () => {
    if (cloned) return own.find(({ voiceId }) => voiceId === cloned)?.name ?? t('voice.own')
    if (speaker) {
      return t('voice.speakerLabel', {
        name: speaker.id,
        accent: t(`voice.accents.${speaker.accent}`),
      })
    }
    if (voice?.startsWith('speaker.')) {
      const cleanName = voice.slice('speaker.'.length)
      const pretty = cleanName ? `${cleanName[0]?.toUpperCase() ?? ''}${cleanName.slice(1)}` : voice
      return t('voice.of', { name: pretty })
    }
    if (voice) return t('voice.of', { name: name(libraryKey(voice) as never) as string })
    return t(isMissing ? 'voice.missing' : 'voice.byLooks')
  }
  const sample =
    story.scenes
      .flatMap(({ lines }) => lines)
      .find(({ who, say }) => who === member.id && say.length > 10 && say.length < LONGEST_SAMPLE)
      ?.say ?? t('voice.sample')
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="font-display text-caption font-bold text-cream-dim">
        {t('voice.label')}
      </legend>
      <p className={`text-body ${isMissing ? 'text-drama' : 'text-cream'}`}>{whose()}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => setIsPicking(true)}>
          {t('voice.change')}
        </Button>
        {!isMissing && (
          <Button
            size="sm"
            variant="ghost"
            disabled={heard?.status === 'speaking'}
            onClick={() =>
              void listen(member.id, {
                locale: story.locale,
                say: sample,
                who: { portrait, ...(voice && { voice }) },
              })
            }
          >
            {t(heard ? `voice.${heard.status}` : 'voice.listen')}
          </Button>
        )}
        {voice && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => edit(patchCast(member.id, { voice: undefined }))}
          >
            {t('voice.reset')}
          </Button>
        )}
      </div>
      {isPicking && (
        <VoicePicker
          portrait={portrait}
          value={voice}
          locale={story.locale}
          sample={sample}
          onPick={(next) => edit(patchCast(member.id, { voice: next }))}
          onClose={() => setIsPicking(false)}
        />
      )}
    </fieldset>
  )
}
