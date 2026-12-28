import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CLONE_PREVIEW_PRESETS,
  type ClonedVoiceItem,
  requestClonedVoicePreview,
} from '../lib/voiceClone.ts'
import { Button, Pill } from '../ui/index.ts'

interface ClonedVoicesListProps {
  voices: readonly ClonedVoiceItem[]
  onDelete: (voiceId: string) => void
  deletingId: string | null
}

export function ClonedVoicesList({ voices, onDelete, deletingId }: ClonedVoicesListProps) {
  const { t } = useTranslation()
  const [previewingKey, setPreviewingKey] = useState<string | null>(null)
  const [previewAudioByVoice, setPreviewAudioByVoice] = useState<Record<string, string>>({})
  const [previewErrorVoice, setPreviewErrorVoice] = useState<string | null>(null)

  const handlePreview = async (voiceId: string, preset: (typeof CLONE_PREVIEW_PRESETS)[number]) => {
    const key = `${voiceId}:${preset.id}`
    setPreviewingKey(key)
    setPreviewErrorVoice(null)
    try {
      const audioUrl = await requestClonedVoicePreview({
        voiceId,
        text: t(preset.textKey),
        audioTag: preset.audioTag,
      })
      if (!audioUrl) {
        setPreviewErrorVoice(voiceId)
        return
      }
      setPreviewAudioByVoice((prev) => ({ ...prev, [voiceId]: audioUrl }))
      if (typeof Audio !== 'undefined') {
        void new Audio(audioUrl).play().catch(() => undefined)
      }
    } finally {
      setPreviewingKey(null)
    }
  }

  return (
    <section className="flex flex-col gap-3 border-t-2 border-ink pt-4">
      <h3 className="font-display text-label font-extrabold text-marquee">
        {t('voiceClone.myVoicesHeading')}
      </h3>

      {voices.length === 0 ? (
        <p className="rounded-md border-2 border-ink-soft bg-ink p-3 text-small text-cream-dim">
          {t('voiceClone.emptyVoices')}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {voices.map((voice) => {
            const isReady = voice.status === 'ready'
            const isFailed = voice.status === 'failed'
            const statusTone = isReady ? 'saved' : isFailed ? 'onair' : 'drama'
            const statusLabel = isReady
              ? t('voiceClone.statusReady')
              : isFailed
                ? t('voiceClone.statusFailed')
                : t('voiceClone.statusProcessing')
            const previewUrl = previewAudioByVoice[voice.voiceId]

            return (
              <li
                key={voice.voiceId}
                className="flex flex-col gap-3 rounded-card border-2 border-ink-soft bg-ink p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-body font-extrabold text-cream">
                      {voice.name}
                    </span>
                    <Pill tone={statusTone}>{statusLabel}</Pill>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={deletingId === voice.voiceId}
                    onClick={() => onDelete(voice.voiceId)}
                  >
                    {t('voiceClone.deleteBtn')}
                  </Button>
                </div>

                {voice.errorMessage && (
                  <p className="text-micro font-bold text-onair">{voice.errorMessage}</p>
                )}

                {isReady && (
                  <div className="flex flex-col gap-2 border-t border-ink-soft pt-3">
                    <p className="font-display text-micro font-bold text-cream-dim">
                      {t('voiceClone.sandboxHeading')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {CLONE_PREVIEW_PRESETS.map((preset) => {
                        const key = `${voice.voiceId}:${preset.id}`
                        const loading = previewingKey === key
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            disabled={previewingKey !== null}
                            onClick={() => void handlePreview(voice.voiceId, preset)}
                            className="min-h-11 rounded-pill border-2 border-marquee bg-ink-soft px-3 py-1.5 font-display text-caption font-bold text-cream hover:bg-marquee hover:text-ink disabled:opacity-55"
                          >
                            {loading ? t('voiceClone.previewLoading') : `▶ ${t(preset.labelKey)}`}
                          </button>
                        )
                      })}
                    </div>
                    {previewErrorVoice === voice.voiceId && (
                      <p className="text-micro text-onair">{t('voiceClone.errorGeneric')}</p>
                    )}
                    {previewUrl && (
                      <audio controls src={previewUrl} className="mt-1 h-9 w-full">
                        <track kind="captions" />
                      </audio>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
