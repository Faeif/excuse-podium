export const DISCORD_STAGE_WEBRTC_THRESHOLD = 50
const DEFAULT_HLS_SYNC_DELAY_MS = 2_500
const MAX_HLS_SYNC_DELAY_MS = 6_000

export type LiveAudioTransportDecision =
  | {
      transport: 'webrtc'
      url: string
      token: string
      canPublish: boolean
    }
  | {
      transport: 'hls'
      hlsUrl: string
      recommendedSyncDelayMs: number
      reason: 'audience_overflow' | 'broadcast_mode'
    }

/**
 * Discord-Stage Hybrid Audio Router:
 * - Active speakers / host / AI agent (and rooms <= 50 participants) stay on low-latency WebRTC SFU.
 * - Passive listeners beyond threshold switch to LL-HLS CDN when `hlsBaseUrl` is configured,
 *   avoiding the 100-connection WebRTC cap and cutting egress cost ~20x.
 */
export function resolveLiveAudioTransport(input: {
  roomCode: string
  participantCount: number
  isSpeaker: boolean
  broadcastMode?: boolean
  livekitUrl: string
  livekitToken: string
  hlsBaseUrl?: string | undefined
  threshold?: number
}): LiveAudioTransportDecision {
  const threshold = input.threshold ?? DISCORD_STAGE_WEBRTC_THRESHOLD
  const hlsBase = input.hlsBaseUrl?.trim().replace(/\/+$/, '')

  if (!input.isSpeaker && hlsBase) {
    if (input.broadcastMode) {
      return {
        transport: 'hls',
        hlsUrl: `${hlsBase}/hls/${encodeURIComponent(input.roomCode)}/index.m3u8`,
        recommendedSyncDelayMs: DEFAULT_HLS_SYNC_DELAY_MS,
        reason: 'broadcast_mode',
      }
    }
    if (input.participantCount > threshold) {
      return {
        transport: 'hls',
        hlsUrl: `${hlsBase}/hls/${encodeURIComponent(input.roomCode)}/index.m3u8`,
        recommendedSyncDelayMs: DEFAULT_HLS_SYNC_DELAY_MS,
        reason: 'audience_overflow',
      }
    }
  }

  return {
    transport: 'webrtc',
    url: input.livekitUrl,
    token: input.livekitToken,
    canPublish: input.isSpeaker,
  }
}

/**
 * Computes exact SSE visual holdback (0..6000 ms) so verdict cards and subtitles stay aligned
 * with LL-HLS audio playback using EXT-X-PROGRAM-DATE-TIME vs SSE event serverNow.
 */
export function computeHlsSseDelayMs(
  sseServerNowMs: number,
  hlsProgramDateTimeMs: number | null | undefined,
): number {
  if (
    hlsProgramDateTimeMs === null ||
    hlsProgramDateTimeMs === undefined ||
    !Number.isFinite(hlsProgramDateTimeMs) ||
    !Number.isFinite(sseServerNowMs)
  ) {
    return DEFAULT_HLS_SYNC_DELAY_MS
  }
  const lag = Math.round(sseServerNowMs - hlsProgramDateTimeMs)
  if (lag <= 0) return 0
  return Math.min(MAX_HLS_SYNC_DELAY_MS, lag)
}
