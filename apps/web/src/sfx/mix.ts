import type { RoomPhase } from '@ep/contracts'

export type MusicTrack = 'lobby' | 'tension' | 'bed' | 'ending'
export type MixPhase = RoomPhase | 'RECORD' | 'STORY'

export interface PhaseMixCue {
  /** `scene` is made on the spot for the place shown, see sceneSound.ts. */
  track: MusicTrack | 'scene' | null
  level: number
  allowSfx: boolean
  duckOnVoice: boolean
}

/** Linear gain for -18 dB music ducking when replay or AI TTS speaks (docs/AUDIO.md). */
export const VOICE_DUCK_GAIN = 0.125
/** Linear gain for -8 dB SFX ducking when AI TTS or replay speaks so voices stay crystal clear. */
export const SFX_VOICE_DUCK_GAIN = 0.4
export const PHASE_CROSSFADE_SECONDS = 0.4

export const PHASE_MIX: Record<MixPhase, PhaseMixCue> = {
  LOBBY: { track: 'lobby', level: 0.75, allowSfx: true, duckOnVoice: false },
  EYECATCH: { track: null, level: 0, allowSfx: true, duckOnVoice: false },
  SABOTAGE: { track: 'tension', level: 0.4, allowSfx: true, duckOnVoice: false },
  PREP: { track: 'tension', level: 0.4, allowSfx: true, duckOnVoice: false },
  RECORD: { track: null, level: 0, allowSfx: false, duckOnVoice: false },
  TWIST: { track: null, level: 0, allowSfx: true, duckOnVoice: false },
  CHALLENGE: { track: 'tension', level: 0.45, allowSfx: true, duckOnVoice: false },
  SHOWTIME: { track: 'bed', level: 0.55, allowSfx: true, duckOnVoice: true },
  RUNOFF: { track: 'tension', level: 0.7, allowSfx: true, duckOnVoice: false },
  RESULTS: { track: 'ending', level: 0.8, allowSfx: true, duckOnVoice: true },
  STORY: { track: 'scene', level: 0.8, allowSfx: true, duckOnVoice: true },
  CLOSED: { track: null, level: 0, allowSfx: false, duckOnVoice: false },
}

export function getPhaseMix(phase: MixPhase): PhaseMixCue {
  return PHASE_MIX[phase]
}

export function computeEffectiveMusicGain(
  phase: MixPhase,
  musicVolume: number,
  voiceActive: boolean,
  muted: boolean,
  autoDuckOnVoice = true,
): number {
  if (muted || !Number.isFinite(musicVolume)) return 0
  const cue = PHASE_MIX[phase]
  if (!cue.track || cue.level <= 0) return 0
  const clampedVol = Math.max(0, Math.min(1, musicVolume))
  const base = cue.level * clampedVol
  return voiceActive && cue.duckOnVoice && autoDuckOnVoice
    ? Number((base * VOICE_DUCK_GAIN).toFixed(4))
    : base
}

export function computeEffectiveSfxGain(
  phase: MixPhase,
  sfxVolume: number,
  voiceActive: boolean,
  muted: boolean,
  autoDuckOnVoice = true,
): number {
  if (muted || !Number.isFinite(sfxVolume)) return 0
  const cue = PHASE_MIX[phase]
  if (!cue.allowSfx) return 0
  const clampedVol = Math.max(0, Math.min(1, sfxVolume))
  return voiceActive && cue.duckOnVoice && autoDuckOnVoice
    ? Number((clampedVol * SFX_VOICE_DUCK_GAIN).toFixed(4))
    : clampedVol
}
