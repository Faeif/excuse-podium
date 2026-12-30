import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import type { ActorVisual, StoryPhone } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../../lib/thaiWrap.ts'
import { play } from '../../../sfx/sfx.ts'
import { ActorAvatar } from '../../../stage/renderers/ActorAvatar.tsx'

type Chat = StoryPhone['chats'][number]
type Photo = StoryPhone['photos'][number]

export function Face({
  name,
  portrait,
  visual,
  size = 'size-13',
}: {
  name: string
  portrait?: string | undefined
  visual?: ActorVisual | undefined
  size?: string
}) {
  if (visual && visual.kind !== 'portrait') {
    return (
      <ActorAvatar
        visual={visual}
        portrait={portrait}
        avatar
        className={`${size} shrink-0 rounded-pill bg-linear-to-b from-cream to-cream-warm object-contain p-0.5`}
      />
    )
  }
  if (portrait && hasAsset(portrait)) {
    return (
      <img
        src={assetUrl(portrait as AssetId, 256)}
        alt=""
        className={`${size} shrink-0 rounded-pill bg-linear-to-b from-cream to-cream-warm object-cover object-top`}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={`${size} flex shrink-0 items-center justify-center rounded-pill bg-linear-to-b from-muted to-ink-soft font-display text-lead font-bold`}
    >
      {[...name][0]}
    </span>
  )
}

/** One person in a list, with the last thing that happened between the two of you. */
export function PersonRow({
  name,
  portrait,
  text,
  at,
  isUnread,
  onOpen,
}: {
  name: string
  portrait?: string | undefined
  text: string | undefined
  at?: string | undefined
  isUnread?: boolean
  onOpen: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => {
          play('tap')
          onOpen()
        }}
        className="flex w-full cursor-pointer items-center gap-3 py-0 pl-4 text-left hover:bg-cream/5 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-cream"
      >
        <Face name={name} portrait={portrait} />
        <span className="flex min-w-0 flex-1 items-center gap-2 border-b border-cream/10 py-3.5 pr-4">
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate font-display text-label font-bold">{name}</span>
              <span className="shrink-0 text-caption text-cream-dim tabular-nums">{at}</span>
            </span>
            <span
              className={`block truncate text-small ${isUnread ? 'font-bold text-cream' : 'text-cream-dim'}`}
            >
              {text}
            </span>
          </span>
          {isUnread && <span className="size-2.5 shrink-0 rounded-pill bg-logic" />}
        </span>
      </button>
    </li>
  )
}

export function ChatList({
  chats,
  onOpen,
}: {
  chats: readonly Chat[]
  onOpen: (index: number) => void
}) {
  return (
    <ul>
      {chats.map(({ with: name, portrait, messages }, index) => {
        const last = messages.at(-1)
        return (
          <PersonRow
            key={name}
            name={name}
            portrait={portrait}
            text={last?.text}
            at={last?.at}
            isUnread={!last?.mine}
            onOpen={() => onOpen(index)}
          />
        )
      })}
    </ul>
  )
}

interface ShownMessage {
  mine?: true | undefined
  /** Who wrote it, where several people write. */
  from?: { name: string; portrait: string } | undefined
  text: string
  at?: string | undefined
  /** Something they sent a picture of. */
  photo?: string | undefined
  /** The picture itself, when it is still known. */
  asset?: string | undefined
}

export function ChatView({
  chat: { messages, with: name },
}: {
  chat: { messages: readonly ShownMessage[]; with: string; portrait?: string | undefined }
}) {
  const { t } = useTranslation('solo')
  return (
    <ol className="flex flex-1 flex-col justify-end gap-0.5 px-3 py-4">
      {messages.map(({ mine, from, text, at, photo, asset }, index) => {
        const next = messages[index + 1]
        const isLast = next?.mine !== mine || next?.from?.name !== from?.name
        const isFirst = messages[index - 1]?.from?.name !== from?.name
        const isNewTime = at && at !== messages.slice(0, index).findLast((one) => one.at)?.at
        const side = mine ? 'self-end' : 'self-start'
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: what was sent stays as it was sent
            key={index}
            className={`flex flex-col ${isLast ? 'mb-2' : ''}`}
          >
            {isNewTime && (
              <span className="my-2 self-center text-caption font-bold text-cream-dim tabular-nums">
                {at}
              </span>
            )}
            {from && isFirst && (
              <span className="mt-1 mb-0.5 flex items-center gap-1.5 text-caption text-cream-dim">
                <Face name={from.name} portrait={from.portrait} size="size-6" /> {from.name}
              </span>
            )}
            {photo && (
              <span
                className={`${side} mb-0.5 flex max-w-[70%] flex-col overflow-hidden rounded-bubble bg-cream-warm text-ink`}
              >
                {asset && hasAsset(asset) && (
                  <img
                    src={assetUrl(asset as AssetId, 480)}
                    alt=""
                    className="mx-auto h-28 object-contain p-2"
                  />
                )}
                <strong className="bg-paper px-3 py-1.5 font-display text-caption">
                  {t('phone.photo', { name: photo })}
                </strong>
              </span>
            )}
            <p
              className={`relative ${side} max-w-[78%] rounded-bubble px-3.5 py-2 text-body leading-snug ${mine ? 'bg-logic text-paper' : 'bg-ink-soft text-cream'} ${isLast ? (mine ? 'rounded-br-tail' : 'rounded-bl-tail') : ''}`}
            >
              <span className="sr-only">{mine ? t('phone.sent') : (from?.name ?? name)}: </span>
              {keepThaiWords(text)}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

/** Three dots that wait with you. */
export function TypingDots() {
  return (
    <span
      aria-hidden="true"
      className="ml-3 flex w-fit gap-1 rounded-bubble rounded-bl-tail bg-ink-soft px-3.5 py-3"
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: `${delay}ms` }}
          className="size-2 rounded-pill bg-cream-dim motion-safe:animate-bounce"
        />
      ))}
    </span>
  )
}

/** All pictures at a glance; one of them large when it is tapped. */
export function PhotoList({ photos }: { photos: StoryPhone['photos'] }) {
  const { t } = useTranslation('solo')
  const [open, setOpen] = useState<Photo | null>(photos.length === 1 ? (photos[0] ?? null) : null)
  const picture = ({ picture: id }: Photo, size: 256 | 768, look: string) =>
    hasAsset(id) && <img src={assetUrl(id as AssetId, size)} alt="" className={look} />
  if (open) {
    return (
      <button
        type="button"
        aria-label={t('phone.allPhotos')}
        onClick={() => setOpen(photos.length > 1 ? null : open)}
        className="flex flex-1 cursor-pointer flex-col justify-center bg-black text-left focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-cream"
      >
        {picture(open, 768, 'max-h-[70%] w-full bg-cream/10 object-cover object-top')}
        <span className="px-4 py-3 text-body">
          {open.at && (
            <strong className="block font-display text-caption text-cream-dim">{open.at}</strong>
          )}
          {keepThaiWords(open.text)}
        </span>
      </button>
    )
  }
  return (
    <ul className="grid grid-cols-3 gap-0.5">
      {photos.map((photo) => (
        <li key={`${photo.picture}-${photo.text}`}>
          <button
            type="button"
            aria-label={photo.text || t('phone.onePhoto')}
            onClick={() => {
              play('tap')
              setOpen(photo)
            }}
            className="block aspect-square w-full cursor-pointer bg-cream/10 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-cream"
          >
            {picture(photo, 256, 'size-full object-cover object-top')}
          </button>
        </li>
      ))}
    </ul>
  )
}

const CALL_LOOK = { in: '↙', out: '↗', missed: '↙' } as const

export function CallList({ calls }: { calls: StoryPhone['calls'] }) {
  const { t } = useTranslation('solo')
  return (
    <ul>
      {calls.map(({ with: name, at, kind }, index) => (
        <li
          // biome-ignore lint/suspicious/noArrayIndexKey: a list of calls never changes
          key={index}
          className="flex items-center gap-3 pl-4"
        >
          <Face name={name} size="size-10" />
          <span className="flex min-w-0 flex-1 items-center gap-2 border-b border-cream/10 py-3 pr-4">
            <span className="min-w-0 flex-1">
              <span
                className={`block truncate font-display text-label font-bold ${kind === 'missed' ? 'text-onair' : ''}`}
              >
                {name}
              </span>
              <span className="text-caption text-cream-dim">
                <span aria-hidden="true">{CALL_LOOK[kind]} </span>
                {t(`phone.call.${kind}`)}
              </span>
            </span>
            <span className="text-caption text-cream-dim tabular-nums">{at}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function NoteList({ notes }: { notes: StoryPhone['notes'] }) {
  return (
    <ul className="flex flex-1 flex-col gap-3 bg-cream p-4">
      {notes.map(({ title, text }) => (
        <li
          key={title}
          className="rounded-md bg-[repeating-linear-gradient(transparent_0_1.6rem,var(--color-cream-dim)_1.6rem_1.65rem)] bg-paper px-4 py-3 text-ink shadow-note"
        >
          <h4 className="font-display text-label font-black">{title}</h4>
          <p className="text-body leading-[1.65rem]">{keepThaiWords(text)}</p>
        </li>
      ))}
    </ul>
  )
}
