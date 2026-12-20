import type { EpisodeBgmSpec } from '@ep/contracts'
import type { ExternalBgmDriver } from './bgmController.ts'
import type { MusicTrack } from './mix.ts'
import { resolveBgmUrl, StageAudioBank } from './music.ts'

const TRACK_SET = new Set<MusicTrack>(['lobby', 'tension', 'bed', 'ending'])

const STAGE_BGM_TRACK: Record<string, MusicTrack> = {
  'classroom-r301': 'tension',
  'rooftop-mookata': 'bed',
  'dorm-night': 'lobby',
  'office-meeting': 'tension',
  'fantasy-throne': 'ending',
}

export function resolveStageBgmTrack(stageId: string | undefined): MusicTrack {
  if (stageId && stageId in STAGE_BGM_TRACK) {
    return STAGE_BGM_TRACK[stageId] ?? 'lobby'
  }
  return 'lobby'
}

export function normalizeBgmTrack(assetId: string): MusicTrack {
  const normalized = assetId.replace(/^audio\.bgm\./, '') as MusicTrack
  return TRACK_SET.has(normalized) ? normalized : 'lobby'
}

export interface PresetBgmDriverDeps {
  audioBank?: StageAudioBank
  createAudioContext?: () => AudioContext | null
  createHtmlAudio?: (url: string) => HTMLAudioElement | null
}

function defaultCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    return new Ctor()
  } catch {
    return null
  }
}

function defaultCreateHtmlAudio(url: string): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null
  const audio = new Audio(url)
  audio.loop = true
  audio.preload = 'auto'
  return audio
}

/**
 * Real preset BGM audio driver backed by Web Audio API (`AudioBufferSourceNode` gapless loop)
 * with an automatic `<audio>` fallback when Web Audio decode is unavailable.
 */
export function createWebAudioPresetBgmDriver(deps: PresetBgmDriverDeps = {}): ExternalBgmDriver {
  const bank = deps.audioBank ?? new StageAudioBank()
  const makeContext = deps.createAudioContext ?? defaultCreateAudioContext
  const makeHtmlAudio = deps.createHtmlAudio ?? defaultCreateHtmlAudio

  let currentUrl: string | null = null
  let ctx: AudioContext | null = null
  let gainNode: GainNode | null = null
  let sourceNode: AudioBufferSourceNode | null = null
  let decodedBuffer: AudioBuffer | null = null
  let htmlAudio: HTMLAudioElement | null = null
  let targetVolume = 0.45
  let wantsPlay = false
  let disposed = false
  let loadGeneration = 0

  const stopWebAudioSource = () => {
    if (!sourceNode) return
    try {
      sourceNode.stop()
      sourceNode.disconnect()
    } catch {
      // Ignore already-stopped AudioBufferSourceNode
    }
    sourceNode = null
  }

  const stopHtmlAudio = () => {
    if (!htmlAudio) return
    try {
      htmlAudio.pause()
      htmlAudio.currentTime = 0
    } catch {
      // Ignore non-interactive media errors
    }
    htmlAudio = null
  }

  const startWebAudioLoop = () => {
    if (disposed || !wantsPlay || !ctx || !gainNode || !decodedBuffer) return
    if (sourceNode) return
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined)
    }
    const nextSource = ctx.createBufferSource()
    nextSource.buffer = decodedBuffer
    nextSource.loop = true
    nextSource.connect(gainNode)
    nextSource.start(0)
    sourceNode = nextSource
  }

  const startPlaybackIfReady = () => {
    if (disposed || !wantsPlay || !currentUrl) return

    if (decodedBuffer && ctx && gainNode) {
      startWebAudioLoop()
      return
    }

    // Lazily create AudioContext inside the user gesture (`play`) so Safari/Chrome never block it
    if (!ctx) {
      ctx = makeContext()
      if (ctx) {
        gainNode = ctx.createGain()
        gainNode.gain.value = targetVolume
        gainNode.connect(ctx.destination)
      }
    }

    if (ctx && gainNode) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined)
      }
      const gen = loadGeneration
      const urlToLoad = currentUrl
      void bank.loadBuffer(ctx, urlToLoad).then((buf) => {
        if (disposed || gen !== loadGeneration || !wantsPlay) return
        if (buf) {
          decodedBuffer = buf
          startWebAudioLoop()
          return
        }
        // Fallback to HTMLAudioElement if Web Audio decode failed
        if (!htmlAudio) {
          htmlAudio = makeHtmlAudio(urlToLoad)
        }
        if (htmlAudio) {
          htmlAudio.volume = targetVolume
          void htmlAudio.play().catch(() => undefined)
        }
      })
      return
    }

    if (!htmlAudio) {
      htmlAudio = makeHtmlAudio(currentUrl)
    }
    if (htmlAudio) {
      htmlAudio.volume = targetVolume
      void htmlAudio.play().catch(() => undefined)
    }
  }

  return {
    load(spec: EpisodeBgmSpec): boolean {
      if (disposed || spec.kind !== 'preset') return false
      const track = normalizeBgmTrack(spec.assetId)
      const nextUrl = resolveBgmUrl(track)
      if (nextUrl === currentUrl) return true

      loadGeneration += 1
      currentUrl = nextUrl
      decodedBuffer = null
      stopWebAudioSource()
      stopHtmlAudio()
      if (wantsPlay) {
        startPlaybackIfReady()
      }
      return true
    },

    play(): void {
      if (disposed) return
      wantsPlay = true
      startPlaybackIfReady()
    },

    pause(): void {
      wantsPlay = false
      stopWebAudioSource()
      if (htmlAudio) {
        try {
          htmlAudio.pause()
        } catch {
          // Ignore pause errors
        }
      }
    },

    setVolume(level: number): void {
      targetVolume = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0))
      if (gainNode && ctx) {
        const now = ctx.currentTime
        if (typeof gainNode.gain.setTargetAtTime === 'function') {
          gainNode.gain.setTargetAtTime(targetVolume, now, 0.04)
        } else {
          gainNode.gain.value = targetVolume
        }
      }
      if (htmlAudio) {
        htmlAudio.volume = targetVolume
      }
    },

    dispose(): void {
      disposed = true
      wantsPlay = false
      loadGeneration += 1
      stopWebAudioSource()
      stopHtmlAudio()
      if (gainNode) {
        try {
          gainNode.disconnect()
        } catch {
          // Ignore disconnect errors
        }
        gainNode = null
      }
      if (ctx) {
        void ctx.close().catch(() => undefined)
        ctx = null
      }
      decodedBuffer = null
      currentUrl = null
    },
  }
}
