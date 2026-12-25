import { appsOn, type PhoneApp, type StoryPhone } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../../lib/thaiWrap.ts'
import { CallList, ChatList, ChatView, Face, NoteList, PhotoList } from './PhoneApps.tsx'
import { PhoneFrame, PhoneHome, Widget } from './PhoneFrame.tsx'
import { PhoneLock } from './PhoneLock.tsx'

/** The clock stands where the story does: at the last thing that happened on this phone. */
const timeOn = ({ chats, calls }: StoryPhone) =>
  chats.flatMap(({ messages }) => messages.at(-1)?.at ?? []).at(0) ?? calls[0]?.at ?? '01:13'

/** Somebody else's phone. Everything on it can be opened, once one is past the lock. */
export function FoundPhone({
  phone,
  isOpen,
  wallpaper,
  onOpened,
}: {
  phone: StoryPhone
  /** They got into it before. */
  isOpen: boolean
  wallpaper?: string | undefined
  onOpened: () => void
}) {
  const { t } = useTranslation('solo')
  const [app, setApp] = useState<PhoneApp | null>(null)
  const [chat, setChat] = useState<number | null>(null)
  const time = timeOn(phone)
  const behind = phone.photos[0]?.picture ?? wallpaper
  if (phone.lock && !isOpen) {
    return (
      <PhoneFrame time={time} wallpaper={behind}>
        <PhoneLock lock={phone.lock} time={time} onOpen={onOpened} />
      </PhoneFrame>
    )
  }
  if (!app) {
    const apps = appsOn(phone).map((id) => ({
      id,
      label: t(`phone.app.${id}`),
      count: phone[id].length,
    }))
    return (
      <PhoneFrame time={time} wallpaper={behind}>
        <PhoneHome
          owner={t('phone.of', { name: phone.owner })}
          apps={apps}
          widget={<LastMessage phone={phone} />}
          onOpen={(id) => setApp(id as PhoneApp)}
        />
      </PhoneFrame>
    )
  }
  const open = app === 'chats' && chat !== null ? phone.chats[chat] : undefined
  return (
    <PhoneFrame
      time={time}
      title={open?.with ?? t(`phone.app.${app}`)}
      face={open && <Face name={open.with} portrait={open.portrait} size="size-9" />}
      onBack={() => (open ? setChat(null) : setApp(null))}
    >
      {open && <ChatView chat={open} />}
      {app === 'chats' && !open && <ChatList chats={phone.chats} onOpen={setChat} />}
      {app === 'photos' && <PhotoList photos={phone.photos} />}
      {app === 'calls' && <CallList calls={phone.calls} />}
      {app === 'notes' && <NoteList notes={phone.notes} />}
    </PhoneFrame>
  )
}

function LastMessage({ phone: { owner, chats } }: { phone: StoryPhone }) {
  const { t } = useTranslation('solo')
  const [chat] = chats
  const last = chat?.messages.at(-1)
  return (
    <Widget
      title={t('phone.of', { name: owner })}
      picture={
        chat && <Face name={chat.with} portrait={chat.portrait} size="size-16 self-center" />
      }
    >
      {chat && last && (
        <>
          <strong className="mt-1 truncate font-display text-label">{chat.with}</strong>
          <span className="line-clamp-2 text-small">{keepThaiWords(last.text)}</span>
        </>
      )}
    </Widget>
  )
}
