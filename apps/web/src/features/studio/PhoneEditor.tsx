import { assetUrl } from '@ep/assets'
import { PHONE_LIMITS, type StoryPhone } from '@ep/contracts'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { FoundPhone } from '../solo/phone/FoundPhone.tsx'
import { Labelled } from './Labelled.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'
import { draftOf, type PhoneDraft, phoneFrom } from './phoneDraft.ts'

type Rows = 'chats' | 'photos' | 'calls' | 'notes'
const CALLS = ['in', 'out', 'missed'] as const
const EMPTY = {
  chats: { with: '', talk: '' },
  calls: { with: '', at: '', kind: 'missed' as const },
  notes: { title: '', text: '' },
}

/** Fills a phone that players can find, with the real thing next to it. */
export function PhoneEditor({
  phone,
  onChange,
  onClose,
}: {
  phone: StoryPhone | undefined
  onChange: (phone: StoryPhone) => void
  onClose: () => void
}) {
  const { t } = useTranslation('studio')
  const [draft, setDraft] = useState(() => draftOf(phone))
  const [isPicking, setPicking] = useState(false)
  const [isUnlocked, setUnlocked] = useState(true)
  const set = (change: Partial<PhoneDraft>) => {
    const next = { ...draft, ...change }
    setDraft(next)
    onChange(phoneFrom(next, t('phone.somebody')))
  }
  const rows = <Key extends Rows>(key: Key) => ({
    onAdd: (row: PhoneDraft[Key][number]) => set({ [key]: [...draft[key], row] }),
    onEdit: (at: number, change: Partial<PhoneDraft[Key][number]>) =>
      set({ [key]: draft[key].map((row, i) => (i === at ? { ...row, ...change } : row)) }),
    onRemove: (at: number) => set({ [key]: draft[key].filter((_, i) => i !== at) }),
  })
  const [chats, photos, calls, notes] = [
    rows('chats'),
    rows('photos'),
    rows('calls'),
    rows('notes'),
  ]
  const text = (label: string, value: string, max: number, onType: (value: string) => void) => (
    <Labelled label={label}>
      <Input value={value} maxLength={max} onChange={({ target }) => onType(target.value)} />
    </Labelled>
  )
  return (
    <Modal open isWide title={t('phone.heading')} onClose={onClose}>
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {text(t('phone.owner'), draft.owner, PHONE_LIMITS.name, (owner) => set({ owner }))}
            {text(t('phone.code'), draft.code, 4, (code) => set({ code: code.replace(/\D/g, '') }))}
          </div>
          {draft.code && text(t('phone.hint'), draft.hint, 120, (hint) => set({ hint }))}
          <RowList
            name={t('phone.chats')}
            hint={t('phone.talkHint')}
            isFull={draft.chats.length >= PHONE_LIMITS.chats}
            onAdd={() => chats.onAdd(EMPTY.chats)}
          >
            {draft.chats.map((chat, i) => (
              <Row
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no name of their own
                key={`chat-${i + 1}`}
                nr={i + 1}
                name={t('phone.chats')}
                onRemove={() => chats.onRemove(i)}
              >
                {text(t('phone.with'), chat.with, PHONE_LIMITS.name, (who) =>
                  chats.onEdit(i, { with: who }),
                )}
                <Labelled label={t('phone.talk')}>
                  <TextArea
                    rows={4}
                    value={chat.talk}
                    placeholder={t('phone.talkExample')}
                    onChange={({ target }) => chats.onEdit(i, { talk: target.value })}
                  />
                </Labelled>
              </Row>
            ))}
          </RowList>
          <RowList
            name={t('phone.photos')}
            isFull={draft.photos.length >= PHONE_LIMITS.photos}
            onAdd={() => setPicking(true)}
          >
            {draft.photos.map((photo, i) => (
              <Row
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no name of their own
                key={`photo-${i + 1}`}
                nr={i + 1}
                name={t('phone.photos')}
                onRemove={() => photos.onRemove(i)}
              >
                <img
                  src={assetUrl(photo.picture as never)}
                  alt=""
                  className="h-20 w-32 rounded-sm bg-ink object-cover"
                />
                {text(t('phone.photoText'), photo.text, PHONE_LIMITS.text, (value) =>
                  photos.onEdit(i, { text: value }),
                )}
                {text(t('phone.at'), photo.at, PHONE_LIMITS.when, (at) => photos.onEdit(i, { at }))}
              </Row>
            ))}
          </RowList>
          <RowList
            name={t('phone.calls')}
            isFull={draft.calls.length >= PHONE_LIMITS.calls}
            onAdd={() => calls.onAdd(EMPTY.calls)}
          >
            {draft.calls.map((call, i) => (
              <Row
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no name of their own
                key={`call-${i + 1}`}
                nr={i + 1}
                name={t('phone.calls')}
                onRemove={() => calls.onRemove(i)}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  {text(t('phone.with'), call.with, PHONE_LIMITS.name, (who) =>
                    calls.onEdit(i, { with: who }),
                  )}
                  {text(t('phone.at'), call.at, PHONE_LIMITS.when, (at) => calls.onEdit(i, { at }))}
                </div>
                <Choice
                  label={t('phone.kind')}
                  value={call.kind}
                  options={CALLS.map((value) => ({ value, label: t(`phone.call.${value}`) }))}
                  onPick={(kind) => calls.onEdit(i, { kind })}
                />
              </Row>
            ))}
          </RowList>
          <RowList
            name={t('phone.notes')}
            isFull={draft.notes.length >= PHONE_LIMITS.notes}
            onAdd={() => notes.onAdd(EMPTY.notes)}
          >
            {draft.notes.map((note, i) => (
              <Row
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no name of their own
                key={`note-${i + 1}`}
                nr={i + 1}
                name={t('phone.notes')}
                onRemove={() => notes.onRemove(i)}
              >
                {text(t('phone.title'), note.title, PHONE_LIMITS.name, (title) =>
                  notes.onEdit(i, { title }),
                )}
                <Labelled label={t('phone.noteText')}>
                  <TextArea
                    rows={3}
                    value={note.text}
                    maxLength={PHONE_LIMITS.note}
                    onChange={({ target }) => notes.onEdit(i, { text: target.value })}
                  />
                </Labelled>
              </Row>
            ))}
          </RowList>
        </div>
        <div className="flex flex-col items-center gap-2 md:sticky md:top-0">
          <FoundPhone
            phone={phoneFrom(draft, t('phone.somebody'))}
            isOpen={isUnlocked}
            onOpened={() => setUnlocked(true)}
          />
          {draft.code.length === 4 && (
            <Button size="sm" variant="ghost" onClick={() => setUnlocked(!isUnlocked)}>
              {t(isUnlocked ? 'phone.tryLock' : 'phone.skipLock')}
            </Button>
          )}
        </div>
      </div>
      {isPicking && (
        <LibraryPicker
          kind="backdrop"
          onPick={(picture) => photos.onAdd({ picture, text: '', at: '' })}
          onClose={() => setPicking(false)}
        />
      )}
    </Modal>
  )
}

function RowList({
  name,
  hint,
  isFull,
  onAdd,
  children,
}: {
  name: string
  hint?: string
  isFull: boolean
  onAdd: () => void
  children: ReactNode
}) {
  const { t } = useTranslation('studio')
  return (
    <section aria-label={name} className="flex flex-col gap-2">
      <h3 className="font-display text-label font-bold">{name}</h3>
      {hint && <p className="text-small text-cream-dim">{hint}</p>}
      {children}
      <Button
        size="sm"
        variant="secondary"
        className="self-start"
        disabled={isFull}
        onClick={onAdd}
      >
        {t('phone.add', { what: name })}
      </Button>
    </section>
  )
}

function Row({
  nr,
  name,
  onRemove,
  children,
}: {
  nr: number
  name: string
  onRemove: () => void
  children: ReactNode
}) {
  const { t } = useTranslation('studio')
  return (
    <div className="flex flex-col gap-2 rounded-md border-2 border-cream/15 p-3">
      {children}
      <Button size="sm" variant="ghost" className="self-start" onClick={onRemove}>
        {t('phone.remove', { what: `${name} ${nr}` })}
      </Button>
    </div>
  )
}
