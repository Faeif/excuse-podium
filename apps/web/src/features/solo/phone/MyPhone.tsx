import type { SoloMemory, SoloTurnResponse } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../../lib/thaiWrap.ts'
import { ItemPicture } from '../../../stage/ThingPicture.tsx'
import { PlaceMap } from '../PlaceMap.tsx'
import { PlayerName } from '../PlayerName.tsx'
import type { Bets } from '../useBets.ts'
import { bagOf } from '../useSoloGame.ts'
import type { AppId } from './AppIcon.tsx'
import { ChatRoom, Contacts, GroupRoom } from './ChatRoom.tsx'
import { GROUP } from './chatStore.ts'
import { Face } from './PhoneApps.tsx'
import { PhoneDialog, PhoneFrame, PhoneHome, Widget } from './PhoneFrame.tsx'

type App = Extract<AppId, 'chats' | 'map' | 'claims' | 'me'>

const clock = (lang?: string) =>
  new Date().toLocaleTimeString(lang || 'th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

/** The player's own phone: who is after them, where they can go, and what they claimed. */
export function MyPhone({
  storyId,
  turn,
  isGroupFirst = false,
  onNoted,
  onBets,
  onWalk,
  onClose,
}: {
  storyId: string
  turn: SoloTurnResponse
  /** Opened from a message in the group. */
  isGroupFirst?: boolean
  /** Somebody will remember what the player just texted. */
  onNoted: (claim: SoloMemory) => void
  onBets: (bets: Bets, members: string[]) => void
  onWalk: (to: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation('solo')
  const [app, setApp] = useState<App | null>(isGroupFirst ? 'chats' : null)
  const [person, setPerson] = useState<string | null>(isGroupFirst ? GROUP : null)
  const [time] = useState(clock)
  const claims = turn.state.memory ?? []
  const map = turn.next.kind === 'answer' ? turn.next.map : undefined
  const contact = app === 'chats' ? turn.cast.find(({ id }) => id === person) : undefined
  const hasGroup = turn.cast.length > 1 && !turn.without?.includes('bets')
  const isInGroup = app === 'chats' && person === GROUP
  const apps = [
    { id: 'chats', count: 0 },
    ...(map
      ? [{ id: 'map', count: map.filter(({ isNew, isOpen }) => isNew && isOpen).length }]
      : []),
    { id: 'claims', count: claims.length },
    { id: 'me', count: 0 },
  ] as { id: App; count: number }[]
  return (
    <PhoneDialog label={t('phone.mine')} onClose={onClose}>
      {app ? (
        <PhoneFrame
          time={time}
          title={isInGroup ? t('phone.group') : (contact?.name ?? t(`phone.my.${app}`))}
          face={contact && <Face name={contact.name} portrait={contact.portrait} size="size-9" />}
          onBack={() => (contact || isInGroup ? setPerson(null) : setApp(null))}
        >
          {app === 'claims' && <Claims turn={turn} />}
          {app === 'chats' && !contact && !isInGroup && (
            <Contacts storyId={storyId} turn={turn} hasGroup={hasGroup} onOpen={setPerson} />
          )}
          {isInGroup && <GroupRoom storyId={storyId} turn={turn} onBets={onBets} />}
          {contact && <ChatRoom storyId={storyId} turn={turn} person={contact} onNoted={onNoted} />}
          {app === 'map' && map && (
            <PlaceMap
              places={map}
              onWalk={(to) => {
                onClose()
                onWalk(to)
              }}
            />
          )}
          {app === 'me' && (
            <div className="p-4">
              <PlayerName />
            </div>
          )}
        </PhoneFrame>
      ) : (
        <PhoneFrame time={time} wallpaper={turn.beats.at(-1)?.place.backdrop}>
          <PhoneHome
            owner={turn.title}
            apps={apps.map((icon) => ({ ...icon, label: t(`phone.my.${icon.id}`) }))}
            widget={
              <>
                <LastClaim turn={turn} />
                <div className="grid grid-cols-2 gap-3">
                  <Goal turn={turn} />
                  <Carrying turn={turn} />
                </div>
              </>
            }
            onOpen={(id) => setApp(id as App)}
          />
        </PhoneFrame>
      )}
    </PhoneDialog>
  )
}

/** What the story waits for. */
function Goal({ turn: { next } }: { turn: SoloTurnResponse }) {
  const { t } = useTranslation('solo')
  return (
    <Widget title={t('phone.goal')}>
      <span className="mt-1 line-clamp-4 text-small font-bold">
        {next.kind === 'answer' && keepThaiWords(next.prompt)}
      </span>
    </Widget>
  )
}

const SHOWN = 4

function Carrying({ turn }: { turn: SoloTurnResponse }) {
  const { t } = useTranslation('solo')
  const bag = bagOf(turn)
  return (
    <Widget title={`${t('bag.title')} ${bag.length}`}>
      {bag.length === 0 && <span className="mt-1 text-caption">{t('phone.emptyBag')}</span>}
      <span aria-hidden="true" className="mt-1.5 grid grid-cols-2 gap-1.5">
        {bag.slice(-SHOWN).map(({ id, asset }) => (
          <ItemPicture key={id} asset={asset} className="h-8 w-full" />
        ))}
      </span>
    </Widget>
  )
}

/** What the player had better not forget. */
function LastClaim({ turn: { cast, state, title } }: { turn: SoloTurnResponse }) {
  const { t } = useTranslation('solo')
  const claim = state.memory?.at(-1)
  const who = cast.find(({ id }) => id === claim?.to) ?? cast[0]
  return (
    <Widget
      title={claim ? t('phone.youSaid', { name: who?.name }) : title}
      picture={who && <Face name={who.name} portrait={who.portrait} size="size-16 self-center" />}
    >
      <span className="mt-1 line-clamp-3 text-label font-bold">
        {keepThaiWords(claim ? `“${claim.fact}”` : t('phone.noClaims'))}
      </span>
    </Widget>
  )
}

const Empty = ({ text }: { text: string }) => (
  <p className="m-auto max-w-56 p-4 text-center text-body text-cream-dim">{keepThaiWords(text)}</p>
)

/** Good liars write down what they told whom. */
function Claims({ turn: { cast, state } }: { turn: SoloTurnResponse }) {
  const { t } = useTranslation('solo')
  const { memory = [] } = state
  if (memory.length === 0) return <Empty text={t('phone.noClaims')} />
  return (
    <ol className="flex flex-col gap-3 p-3">
      {memory.map(({ to, fact }) => (
        <li key={`${to}-${fact}`} className="rounded-card bg-ink px-3 py-2">
          <p className="font-display text-caption font-bold text-marquee">
            {t('memory.told', { name: cast.find(({ id }) => id === to)?.name })}
          </p>
          <p className="text-body">{keepThaiWords(fact)}</p>
        </li>
      ))}
    </ol>
  )
}
