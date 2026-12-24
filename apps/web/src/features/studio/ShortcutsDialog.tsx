import { useTranslation } from 'react-i18next'
import { Modal } from '../../ui/Modal.tsx'
import { SHORTCUTS, type ShortcutId } from './useShortcuts.ts'

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)
const SIGNS: Record<string, string> = {
  mod: isMac ? '⌘' : 'Ctrl',
  shift: isMac ? '⇧' : 'Shift',
  ArrowLeft: '←',
  ArrowRight: '→',
  Escape: 'Esc',
}
const signOf = (key: string) => SIGNS[key] ?? (key.length === 1 ? key.toUpperCase() : key)

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('studio')
  const all = Object.entries(SHORTCUTS) as [ShortcutId, readonly string[]][]
  return (
    <Modal open title={t('shortcut.heading')} onClose={onClose}>
      <dl className="grid max-h-[70dvh] grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 overflow-y-auto">
        {all.map(([id, [keys]]) => (
          <div key={id} className="contents">
            <dt className="text-body">{t(`shortcut.${id}`)}</dt>
            <dd className="flex justify-end gap-1">
              {keys?.split('+').map((key) => (
                <kbd
                  key={key}
                  className="min-w-7 rounded-sm border-2 border-cream/30 bg-ink px-1.5 py-0.5 text-center font-display text-caption font-bold"
                >
                  {signOf(key)}
                </kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}
