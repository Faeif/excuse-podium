import type { SourceChannel } from '@ep/contracts'

/** Crisp monochrome brand/channel vector icons for the Attribution Survey screen (zero raw emojis). */
export function SourceChannelIcon({
  channel,
  size = 18,
}: {
  channel: SourceChannel
  size?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {channel === 'tiktok' && (
        <path
          d="M14.5 3v10.2a3.7 3.7 0 1 1-2.8-3.6V6.9a6.4 6.4 0 1 0 5.5 6.3V8.6a6.7 6.7 0 0 0 3.8 1.2V7.1a4.1 4.1 0 0 1-3.8-4.1h-2.7Z"
          fill="currentColor"
        />
      )}
      {channel === 'instagram' && (
        <>
          <rect
            x="3.5"
            y="3.5"
            width="17"
            height="17"
            rx="5"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" />
        </>
      )}
      {channel === 'x' && (
        <path
          d="M4.5 4h3.6l4.4 6.1L17.6 4H20l-6.3 7.3L20.5 20h-3.6l-4.8-6.6L6.4 20H4l6.8-7.9L4.5 4Z"
          fill="currentColor"
        />
      )}
      {channel === 'youtube' && (
        <>
          <rect
            x="2.5"
            y="5.5"
            width="19"
            height="13"
            rx="4"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path d="M10.2 9.4 15.2 12l-5 2.6V9.4Z" fill="currentColor" />
        </>
      )}
      {channel === 'friend' && (
        <>
          <circle cx="9.5" cy="8.5" r="3.2" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M3.5 19.2c.6-3.1 3-5 6-5s5.4 1.9 6 5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="17.2" cy="9.5" r="2.3" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M17.5 14.3c1.9.3 3.2 1.6 3.6 3.9"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
      {channel === 'discord_line' && (
        <>
          <path
            d="M4 11.2c0-4 3.6-7.2 8-7.2s8 3.2 8 7.2-3.6 7.2-8 7.2c-1 0-1.9-.2-2.8-.5L5 20l1.1-3.3C4.8 15.3 4 13.4 4 11.2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="9.4" cy="11.4" r="1.1" fill="currentColor" />
          <circle cx="14.6" cy="11.4" r="1.1" fill="currentColor" />
        </>
      )}
      {channel === 'search' && (
        <>
          <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="m16 16 4.2 4.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {channel === 'other' && (
        <>
          <circle cx="6.5" cy="12" r="1.5" fill="currentColor" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
          <circle cx="17.5" cy="12" r="1.5" fill="currentColor" />
        </>
      )}
    </svg>
  )
}
