import { SKILL_IDS, type SkillId } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Tick } from '../../ui/Choice.tsx'
import { Modal } from '../../ui/Modal.tsx'

const MOST_SKILLS = 3

export interface Extras {
  /** Only what is open next to the chat may change. */
  isNarrow: boolean
  skills: readonly SkillId[]
}

interface AddMenuProps {
  isOpen: boolean
  onClose: () => void
  target: string
  extras: Extras
  onChange: (extras: Extras) => void
}

/** What can go along with a message: where it applies, and skills to use. */
export function AddMenu({ isOpen, onClose, target, extras, onChange }: AddMenuProps) {
  const { t } = useTranslation('studio')
  const { isNarrow, skills } = extras
  const toggle = (id: SkillId) =>
    onChange({
      ...extras,
      skills: skills.includes(id) ? skills.filter((one) => one !== id) : [...skills, id],
    })
  return (
    <Modal open={isOpen} title={t('chat.add.heading')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Row
          name={t('chat.only', { name: target })}
          about={t('chat.add.onlyHint')}
          isOn={isNarrow}
          onClick={() => onChange({ ...extras, isNarrow: !isNarrow })}
        />
        <section aria-labelledby="chat-skills" className="flex min-h-0 flex-col gap-1">
          <h3 id="chat-skills" className="font-display text-label font-bold">
            {t('chat.add.skills')}
          </h3>
          <p className="mb-1 text-caption text-cream-dim">
            {t('chat.add.skillsHint', { count: MOST_SKILLS })}
          </p>
          <div className="flex max-h-[45dvh] flex-col gap-1.5 overflow-y-auto">
            {SKILL_IDS.map((id) => (
              <Row
                key={id}
                name={t(`chat.skill.${id}.name`)}
                about={t(`chat.skill.${id}.about`)}
                isOn={skills.includes(id)}
                disabled={skills.length >= MOST_SKILLS && !skills.includes(id)}
                onClick={() => toggle(id)}
              />
            ))}
          </div>
        </section>
        <Button onClick={onClose}>{t('chat.add.done')}</Button>
      </div>
    </Modal>
  )
}

function Row({
  name,
  about,
  isOn,
  disabled = false,
  onClick,
}: {
  name: string
  about: string
  isOn: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md border-2 border-cream/15 bg-ink px-3 py-2 text-left hover:border-cream/50 focus-visible:outline-3 focus-visible:outline-cream disabled:pointer-events-none disabled:opacity-40 aria-pressed:border-marquee"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-display text-label font-bold">{name}</span>
        <span className="block text-caption text-cream-dim">{about}</span>
      </span>
      {isOn && <Tick />}
    </button>
  )
}
