import { SOLO_MEMORY_LIMITS } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { readSavedPlayerName, savePlayerName } from '../../lib/storyFormat.ts'
import { Input } from '../../ui/Field.tsx'

/** What the characters call the player. It stays on this device until they talk to somebody. */
export function PlayerName() {
  const { t } = useTranslation('solo')
  const [name, setName] = useState(readSavedPlayerName)
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is inside
    <label className="flex w-full max-w-sm flex-col gap-1">
      <span className="font-display text-label font-bold text-cream">{t('name.label')}</span>
      <Input
        value={name}
        maxLength={SOLO_MEMORY_LIMITS.name}
        autoComplete="nickname"
        placeholder={t('name.placeholder')}
        onChange={({ target }) => {
          setName(target.value)
          savePlayerName(target.value)
        }}
      />
      <span className="text-small text-cream-dim">{t('name.hint')}</span>
    </label>
  )
}
