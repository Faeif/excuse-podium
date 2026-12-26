import { useTranslation } from 'react-i18next'
import { Modal } from '../../ui/Modal.tsx'
import { Switch } from '../../ui/Switch.tsx'
import { SoundLevels } from '../settings/SoundLevels.tsx'
import { StoryPace } from '../settings/StoryPace.tsx'

/** Sound and pace, without leaving the story. */
export function PlaySettings({
  isOpen,
  onClose,
  soundOn,
  onToggleSound,
}: {
  isOpen: boolean
  onClose: () => void
  soundOn: boolean
  onToggleSound: () => void
}) {
  const { t } = useTranslation('solo')
  return (
    <Modal open={isOpen} title={t('tune.title')} onClose={onClose}>
      <div className="flex max-h-[65dvh] flex-col gap-5 overflow-y-auto pr-1">
        <Switch isOn={soundOn} onChange={onToggleSound}>
          <span className="block font-display text-body font-bold text-cream">
            {t('tune.sound')}
          </span>
        </Switch>
        <fieldset disabled={!soundOn} className="min-w-0 disabled:opacity-40">
          <SoundLevels />
        </fieldset>
        <div className="border-t-2 border-ink pt-4">
          <StoryPace />
        </div>
      </div>
    </Modal>
  )
}
