import { ITEM_LIMITS, NOTE_KINDS, type StoryItem, TOOL_KINDS } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input, TextArea } from '../../ui/Field.tsx'
import { Labelled } from './Labelled.tsx'
import { PhoneEditor } from './PhoneEditor.tsx'

const NO_TOOL = ''
export type ItemChange = { [Key in keyof StoryItem]?: StoryItem[Key] | undefined }

/** Leaves out what was emptied, so that a saved story holds no blanks. */
export const kept = <T extends object>(whole: T, change: object) =>
  Object.fromEntries(
    Object.entries({ ...whole, ...change }).filter(([, value]) => value !== undefined),
  ) as T

/** What anything a player can own has: a name, what is found out about it, and what it does. */
export function ItemFieldsForm({
  item,
  onChange,
}: {
  item: StoryItem
  onChange: (change: ItemChange, field: string) => void
}) {
  const { t } = useTranslation('studio')
  const { name, note, as, phone, tool } = item
  const [isFilling, setFilling] = useState(false)
  return (
    <>
      <Labelled label={t('thing.name')}>
        <Input
          value={name}
          maxLength={ITEM_LIMITS.name}
          onChange={({ target }) => onChange({ name: target.value }, 'name')}
        />
      </Labelled>
      <Labelled label={t('thing.note')}>
        <TextArea
          rows={3}
          value={note ?? ''}
          maxLength={ITEM_LIMITS.note}
          placeholder={t('thing.noteHint')}
          onChange={({ target }) =>
            onChange({ note: target.value.replaceAll('\n', ' ') || undefined }, 'note')
          }
        />
      </Labelled>
      {note && (
        <Choice
          label={t('thing.as')}
          value={as ?? 'look'}
          options={NOTE_KINDS.map((value) => ({ value, label: t(`thing.kind.${value}`) }))}
          onPick={(value) => onChange({ as: value }, 'as')}
        />
      )}
      <Choice
        label={t('item.tool')}
        value={tool?.kind ?? NO_TOOL}
        options={[
          { value: NO_TOOL, label: t('item.noTool') },
          ...TOOL_KINDS.map((value) => ({ value, label: t(`item.kind.${value}`) })),
        ]}
        onPick={(kind) =>
          onChange({ tool: kind === NO_TOOL ? undefined : { ...tool, kind } }, 'tool')
        }
      />
      {tool && (
        <Labelled label={t('item.how')}>
          <Input
            value={tool.how ?? ''}
            maxLength={ITEM_LIMITS.how}
            placeholder={t(`tool.${tool.kind}`, { ns: 'solo' })}
            onChange={({ target }) =>
              onChange({ tool: kept(tool, { how: target.value || undefined }) }, 'how')
            }
          />
        </Labelled>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => setFilling(true)}>
          {t(phone ? 'phone.has' : 'phone.fill')}
        </Button>
        {phone && (
          <Button size="sm" variant="ghost" onClick={() => onChange({ phone: undefined }, 'phone')}>
            {t('phone.drop')}
          </Button>
        )}
      </div>
      {isFilling && (
        <PhoneEditor
          phone={phone}
          onChange={(next) => onChange({ phone: next }, 'phone')}
          onClose={() => setFilling(false)}
        />
      )}
    </>
  )
}
