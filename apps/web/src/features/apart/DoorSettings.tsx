import { type DoorChange, OWN_SCREEN_SPEAKERS, type RoomDoor } from '@ep/contracts'
import { useTranslation } from 'react-i18next'

const CHOICE =
  'min-h-11 cursor-pointer rounded-sm px-3 font-display text-label font-bold focus-visible:outline-3 focus-visible:outline-cream disabled:cursor-not-allowed disabled:opacity-40'

function Choices<T extends string | number | boolean>({
  label,
  choices,
  selected,
  onSelect,
}: {
  label: string
  choices: { value: T; label: string; isOff?: boolean }[]
  selected: T
  onSelect: (value: T) => void
}) {
  return (
    <fieldset className="flex flex-wrap items-center justify-between gap-2">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="font-display text-label font-bold">
        {label}
      </span>
      <span className="flex rounded-md bg-ink p-1">
        {choices.map(({ value, label: text, isOff }) => (
          <button
            key={text}
            type="button"
            disabled={isOff}
            aria-pressed={value === selected}
            onClick={() => onSelect(value)}
            className={`${CHOICE} ${value === selected ? 'bg-marquee text-ink' : 'text-cream-dim hover:text-cream'}`}
          >
            {text}
          </button>
        ))}
      </span>
    </fieldset>
  )
}

const SIZES = Array.from({ length: OWN_SCREEN_SPEAKERS - 1 }, (_, i) => i + 2)

/** Who may come in: how many, strangers or not, and whether anybody still can. */
export function DoorSettings({
  door,
  people = 0,
  onChange,
}: {
  door: RoomDoor
  people?: number
  onChange: (change: DoorChange) => void
}) {
  const { t } = useTranslation('lobby')
  return (
    <div className="flex flex-col gap-3">
      <Choices
        label={t('door.size')}
        choices={SIZES.map((size) => ({ value: size, label: `${size}`, isOff: size < people }))}
        selected={door.maxPeople}
        onSelect={(maxPeople) => onChange({ maxPeople })}
      />
      <Choices
        label={t('door.who')}
        choices={[
          { value: false, label: t('door.code') },
          { value: true, label: t('door.anyone') },
        ]}
        selected={door.isListed}
        onSelect={(isListed) => onChange({ isListed })}
      />
    </div>
  )
}
