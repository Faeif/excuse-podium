import { SKILL_IDS, type SkillId } from '@ep/contracts'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Tick } from '../../ui/Choice.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { IconImport, IconUpload } from '../../ui/StudioIcons.tsx'
import { analyzeReferenceFile } from '../create/buildApi.ts'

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
  onInsertPrompt?: ((snippet: string) => void) | undefined
}

/** What can go along with a message: reference image Visual DNA, plot file import, target scope, and AI skills. */
export function AddMenu({
  isOpen,
  onClose,
  target,
  extras,
  onChange,
  onInsertPrompt,
}: AddMenuProps) {
  const { t } = useTranslation('studio')
  const { isNarrow, skills } = extras
  const imgRef = useRef<HTMLInputElement>(null)
  const docRef = useRef<HTMLInputElement>(null)
  const [busyMsg, setBusyMsg] = useState<string | null>(null)

  const handleImageFile = async (file: File | undefined) => {
    if (!file || !onInsertPrompt) return
    setBusyMsg(t('v4.launcher.analyzingRef'))
    try {
      const analyzed = await analyzeReferenceFile(file)
      const dna = analyzed.visualDna
      const summary = `[Ref Image: ${analyzed.assetId}] Style: ${dna.artStyle} · Lighting: ${dna.lighting} · Atmosphere: ${dna.atmosphere}${dna.characterNotes ? ` · Character: ${dna.characterNotes}` : ''}`
      onInsertPrompt(summary)
      setBusyMsg(null)
      onClose()
    } catch {
      setBusyMsg(t('v4.launcher.refError'))
    }
  }

  const handlePlotFile = async (file: File | undefined) => {
    if (!file || !onInsertPrompt) return
    const text = (await file.text()).trim().slice(0, 1400)
    if (text) {
      onInsertPrompt(`[Imported ${file.name}]\n${text}`)
      onClose()
    }
  }

  const toggle = (id: SkillId) =>
    onChange({
      ...extras,
      skills: skills.includes(id) ? skills.filter((one) => one !== id) : [...skills, id],
    })
  return (
    <Modal open={isOpen} title={t('chat.add.heading')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {/* Direct Lovable/Cursor-style Attachments: Reference Image (Visual DNA) & Plot File (.txt/.md) */}
        {onInsertPrompt && (
          <div className="grid grid-cols-2 gap-2">
            <input
              ref={imgRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleImageFile(e.target.files?.[0])}
            />
            <input
              ref={docRef}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              onChange={(e) => void handlePlotFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => imgRef.current?.click()}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-cream/15 bg-ink px-3 py-2.5 text-left text-caption font-medium text-cream hover:border-marquee"
            >
              <IconUpload size={15} className="shrink-0 text-marquee" />
              <span className="truncate">{t('v6.chatAttachRefImage')}</span>
            </button>
            <button
              type="button"
              onClick={() => docRef.current?.click()}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-cream/15 bg-ink px-3 py-2.5 text-left text-caption font-medium text-cream hover:border-marquee"
            >
              <IconImport size={15} className="shrink-0 text-marquee" />
              <span className="truncate">{t('v6.chatAttachPlotFile')}</span>
            </button>
          </div>
        )}
        {busyMsg && <p className="text-micro text-marquee">{busyMsg}</p>}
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
