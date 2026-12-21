import { type AudioAssetId, audioAssetUrl, hasAudioAsset } from '@ep/assets'
import type { MusicTrack } from './mix.ts'

export const BGM_ASSET_BY_TRACK: Record<MusicTrack, AudioAssetId> = {
  lobby: 'audio.bgm.lobby',
  tension: 'audio.bgm.tension',
  bed: 'audio.bgm.bed',
  ending: 'audio.bgm.ending',
}

export function resolveBgmUrl(track: MusicTrack): string {
  return audioAssetUrl(BGM_ASSET_BY_TRACK[track])
}

export function resolveStageStingUrl(stageId: string): string {
  const candidate = `audio.sting.${stageId}`
  if (hasAudioAsset(candidate)) {
    return audioAssetUrl(candidate)
  }
  return audioAssetUrl('audio.sting.classroom-r301')
}

/** Seamless Web Audio AudioBuffer loader & cache (no <audio> loop gap; docs/AUDIO.md). */
export class StageAudioBank {
  private readonly cache = new Map<string, AudioBuffer>()
  private readonly pending = new Map<string, Promise<AudioBuffer | null>>()

  constructor(private readonly fetchFn: typeof fetch = globalThis.fetch.bind(globalThis)) {}

  async loadBuffer(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    const cached = this.cache.get(url)
    if (cached) return cached

    const inFlight = this.pending.get(url)
    if (inFlight) return inFlight

    const task = (async () => {
      try {
        const res = await this.fetchFn(url, { signal: AbortSignal.timeout(5000) })
        if (!res.ok) return null
        const raw = await res.arrayBuffer()
        const decoded = await ctx.decodeAudioData(raw.slice(0))
        this.cache.set(url, decoded)
        return decoded
      } catch {
        return null
      } finally {
        this.pending.delete(url)
      }
    })()

    this.pending.set(url, task)
    return task
  }

  /** Preload lobby loop first while deferring other tracks until Lobby (docs/AUDIO.md). */
  preloadLobby(ctx: AudioContext): Promise<AudioBuffer | null> {
    return this.loadBuffer(ctx, resolveBgmUrl('lobby'))
  }

  hasCached(url: string): boolean {
    return this.cache.has(url)
  }

  clear(): void {
    this.cache.clear()
    this.pending.clear()
  }
}
