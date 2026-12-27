import type { RemoteTrack, Room } from 'livekit-client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type BillingCurrency, VoiceNoteResponse, WalletEnvelope } from '../lib/billing.ts'
import { extractSpokenDialogueOnly } from '../lib/storyFormat.ts'
import {
  type DmChatMessage,
  type DmContactThread,
  sliceByCodePoints,
} from './InGamePhoneDrawer.tsx'
import type { LiveChoiceOption } from './LiveTalkStage.tsx'
import { useCoinWallet } from './useCoinWallet.ts'

/** Mirrors services/api MAX_WHISPERS_PER_SCENE: DMs are free text, the fun risk is suspicion, not a lock. */
export const MAX_WHISPERS_PER_SCENE = 10
const LIVE_VOICE_TICK_MS = 12_000
const VOICE_NOTE_MAX_CHARS = 180
const VOICE_NOTE_TIMEOUT_MS = 15_000

export type VoiceNoteStatus = 'loading' | 'error'

export interface LiveTalkSessionParams {
  enabled: boolean
  roomCode: string
  playerToken: string | null
  displayName: string
  sceneId: string
  leadCharacterId: string
  initialThreads: readonly DmContactThread[]
  initialLine: string
  defaultCurrency: BillingCurrency
  apiBaseUrl?: string
}

export interface LiveKitTokenApiResponse {
  url: string
  roomName: string
  token: string
  canPublish: boolean
  expiresInSeconds: number
  mock: boolean
}

export interface DmApiResponse {
  turnId: string
  targetCharacterId: string
  whispersRemaining: number
  replyText: string | null
  voiceNoteAudioUrl: string | null
  unlockedCardTitle: string | null
  observableEvent: {
    suspicionDelta: number
    jealousyDelta: number
    gossipLeakTriggered: boolean
    gossipLeakLine: string | null
  }
}

export interface DmHistoryApiResponse {
  roomCode: string
  sceneId: string
  whispersRemaining: number
  suspicionRisk: number
  jealousyAlert: string | null
  threads: ReadonlyArray<{
    targetCharacterId: string
    turnsUsed: number
    unlockedCardTitle: string | null
    messages: ReadonlyArray<{
      id: string
      sender: 'player' | 'npc'
      text: string
      createdAt: string
    }>
  }>
}

/** Merge Postgres-persisted DM threads onto initial cast threads without dropping unsaved local items. */
export function mergePersistedDmHistory(
  baseThreads: readonly DmContactThread[],
  history: DmHistoryApiResponse,
): DmContactThread[] {
  const persistedById = new Map(history.threads.map((t) => [t.targetCharacterId, t]))
  return baseThreads.map((thread) => {
    const saved = persistedById.get(thread.characterId)
    if (!saved) return thread
    const existingIds = new Set(thread.messages.map((m) => m.id))
    const mergedMessages: DmChatMessage[] = [
      ...saved.messages.map((m) => ({
        id: m.id,
        sender: m.sender,
        text: m.text,
      })),
      ...thread.messages.filter((m) => !saved.messages.some((s) => s.id === m.id)),
    ]
    const addedTurns = [...existingIds].filter(
      (id) => id.endsWith('-p') && !saved.messages.some((s) => s.id === id),
    ).length
    return {
      ...thread,
      unreadCount: 0,
      turnsUsed: Math.max(thread.turnsUsed, saved.turnsUsed + addedTurns),
      unlockedCardTitle: thread.unlockedCardTitle ?? saved.unlockedCardTitle,
      messages: mergedMessages,
    }
  })
}

export function encodeLiveDataEvent(payload: Record<string, unknown>): Uint8Array<ArrayBuffer> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength))
  copy.set(bytes)
  return copy
}

export function decodeLiveDataEvent(raw: Uint8Array): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(raw)) as unknown
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

export function useLiveTalkSession(params: LiveTalkSessionParams) {
  const [isConnected, setIsConnected] = useState(false)
  const [canSpeak, setCanSpeak] = useState(false)
  const [isUserSpeaking, setIsUserSpeaking] = useState(false)
  const [isAiSpeaking, setIsAiSpeaking] = useState(false)
  const [characterLine, setCharacterLine] = useState(params.initialLine)
  const [liveTranscript, setLiveTranscript] = useState('')
  const [dmThreads, setDmThreads] = useState<DmContactThread[]>(() => [...params.initialThreads])
  const [whispersRemaining, setWhispersRemaining] = useState(MAX_WHISPERS_PER_SCENE)
  const [suspicionRisk, setSuspicionRisk] = useState(0)
  const [jealousyAlert, setJealousyAlert] = useState<string | null>(null)
  const [isSendingDm, setIsSendingDm] = useState(false)
  const [isMicOn, setIsMicOn] = useState(false)
  const [voiceNoteStatus, setVoiceNoteStatus] = useState<Record<string, VoiceNoteStatus>>({})

  const roomRef = useRef<Room | null>(null)
  const audioElsRef = useRef<HTMLMediaElement[]>([])
  const base = (params.apiBaseUrl ?? '').replace(/\/$/, '')
  const roomPath = `${base}/api/rooms/${encodeURIComponent(params.roomCode.toUpperCase())}`

  const coinWallet = useCoinWallet({
    enabled: params.enabled,
    playerToken: params.playerToken,
    apiBase: base,
    defaultCurrency: params.defaultCurrency,
  })
  const { setWallet, openCoinShop } = coinWallet

  useEffect(() => {
    setCharacterLine(params.initialLine)
  }, [params.initialLine])

  useEffect(() => {
    setDmThreads([...params.initialThreads])
  }, [params.initialThreads])

  useEffect(() => {
    if (!params.enabled || !params.playerToken) return
    let active = true
    const url = `${roomPath}/dm/history?sceneId=${encodeURIComponent(params.sceneId)}`
    fetch(url, {
      headers: { Authorization: `Bearer ${params.playerToken}` },
      signal: AbortSignal.timeout(8_000),
    })
      .then(async (res) => {
        if (!res.ok || !active) return
        const data = (await res.json()) as DmHistoryApiResponse
        if (!active || !Array.isArray(data.threads)) return
        setDmThreads((prev) => mergePersistedDmHistory(prev, data))
        if (typeof data.whispersRemaining === 'number') {
          setWhispersRemaining((prev) => Math.min(prev, data.whispersRemaining))
        }
        if (typeof data.suspicionRisk === 'number') {
          setSuspicionRisk((prev) => Math.max(prev, data.suspicionRisk))
        }
        if (data.jealousyAlert) {
          setJealousyAlert((prev) => prev ?? data.jealousyAlert)
        }
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [params.enabled, params.playerToken, params.sceneId, roomPath])

  useEffect(() => {
    if (!params.enabled || !params.playerToken) return
    let active = true

    const cleanupAudio = () => {
      for (const el of audioElsRef.current) {
        el.remove()
      }
      audioElsRef.current = []
    }

    const connect = async () => {
      try {
        const res = await fetch(
          `${base}/api/rooms/${encodeURIComponent(params.roomCode.toUpperCase())}/livekit-token`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${params.playerToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              displayName: params.displayName,
              canPublishAudio: true,
            }),
          },
        )
        if (!res.ok || !active) return
        const session = (await res.json()) as LiveKitTokenApiResponse
        if (!active) return
        setCanSpeak(session.canPublish)

        if (session.mock) {
          setIsConnected(true)
          return
        }

        const livekit = await import('livekit-client')
        if (!active) return
        const { RoomEvent, Track } = livekit
        const room = new livekit.Room({ adaptiveStream: true, dynacast: true })
        roomRef.current = room

        room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
          if (track.kind === Track.Kind.Audio) {
            const el = track.attach()
            el.autoplay = true
            el.style.display = 'none'
            if (typeof document !== 'undefined') {
              document.body.appendChild(el)
            }
            audioElsRef.current.push(el)
          }
        })

        room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
          if (!active) return
          const localId = room.localParticipant.identity
          setIsUserSpeaking(
            room.localParticipant.isMicrophoneEnabled ||
              speakers.some((s) => s.identity === localId),
          )
          setIsAiSpeaking(speakers.some((s) => s.identity !== localId))
        })

        room.on(RoomEvent.DataReceived, (payload: Uint8Array) => {
          if (!active) return
          const msg = decodeLiveDataEvent(payload)
          if (!msg) return
          if (msg.type === 'caption' && typeof msg.text === 'string') {
            if (msg.speaker === 'agent') setCharacterLine(msg.text)
            if (msg.speaker === 'player') setLiveTranscript(msg.text)
          } else if (msg.type === 'agent_state') {
            setIsAiSpeaking(msg.state === 'speaking')
          }
        })

        room.on(RoomEvent.Disconnected, () => {
          if (!active) return
          setIsConnected(false)
          setIsUserSpeaking(false)
          setIsAiSpeaking(false)
          setIsMicOn(false)
        })

        await room.connect(session.url, session.token)
        if (!active) {
          await room.disconnect()
          return
        }
        setIsConnected(true)
      } catch {
        if (active) setIsConnected(false)
      }
    }

    void connect()

    return () => {
      active = false
      cleanupAudio()
      void roomRef.current?.disconnect()
      roomRef.current = null
    }
  }, [params.enabled, params.roomCode, params.playerToken, params.displayName, base])

  const publishData = useCallback((payload: Record<string, unknown>) => {
    const room = roomRef.current
    if (room?.state !== 'connected') return
    void room.localParticipant.publishData(encodeLiveDataEvent(payload), { reliable: true })
  }, [])

  const toggleTalk = useCallback(() => {
    const room = roomRef.current
    if (room?.state !== 'connected' || !canSpeak) {
      setIsUserSpeaking((prev) => !prev)
      return
    }
    void room.startAudio().catch(() => {})
    const nextEnabled = !room.localParticipant.isMicrophoneEnabled
    void room.localParticipant.setMicrophoneEnabled(nextEnabled)
    setIsUserSpeaking(nextEnabled)
    setIsMicOn(nextEnabled)
  }, [canSpeak])

  const muteForEmptyWallet = useCallback(() => {
    void roomRef.current?.localParticipant.setMicrophoneEnabled(false)
    setIsMicOn(false)
    setIsUserSpeaking(false)
    openCoinShop()
  }, [openCoinShop])

  useEffect(() => {
    if (!isConnected || !isMicOn || !params.playerToken) return
    const sessionId = crypto.randomUUID()
    let tick = 0
    let missedTicks = 0
    const MAX_MISSED_TICKS = 2
    const timer = window.setInterval(async () => {
      if (!roomRef.current?.localParticipant.isMicrophoneEnabled) return
      tick += 1
      try {
        const res = await fetch(`${base}/api/billing/spend`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${params.playerToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action: 'live_voice_12s',
            idempotencyKey: `live:${sessionId}:${tick}`,
            refId: params.roomCode.toUpperCase(),
          }),
          signal: AbortSignal.timeout(LIVE_VOICE_TICK_MS),
        })
        if (res.status !== 402 && !res.ok) {
          missedTicks += 1
          if (missedTicks >= MAX_MISSED_TICKS) muteForEmptyWallet()
          return
        }
        missedTicks = 0
        setWallet(WalletEnvelope.parse(await res.json()).wallet)
        if (res.status === 402) muteForEmptyWallet()
      } catch {
        missedTicks += 1
        if (missedTicks >= MAX_MISSED_TICKS) muteForEmptyWallet()
      }
    }, LIVE_VOICE_TICK_MS)
    return () => window.clearInterval(timer)
  }, [
    isConnected,
    isMicOn,
    params.playerToken,
    params.roomCode,
    base,
    setWallet,
    muteForEmptyWallet,
  ])

  const bargeIn = useCallback(() => {
    void roomRef.current?.startAudio().catch(() => {})
    setIsAiSpeaking(false)
    publishData({ type: 'barge_in' })
  }, [publishData])

  const sendTypedTurn = useCallback(
    (text: string) => {
      void roomRef.current?.startAudio().catch(() => {})
      setLiveTranscript(text)
      publishData({ type: 'typed_turn', text })
    },
    [publishData],
  )

  const pickChoice = useCallback(
    (choice: LiveChoiceOption) => {
      void roomRef.current?.startAudio().catch(() => {})
      setLiveTranscript(choice.label)
      publishData({ type: 'choice', id: choice.id, text: choice.label })
    },
    [publishData],
  )

  const sendDm = useCallback(
    async (payload: { targetCharacterId: string; message: string; requestVoiceNote: boolean }) => {
      if (!params.playerToken) return
      setIsSendingDm(true)
      try {
        const res = await fetch(`${roomPath}/dm`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${params.playerToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sceneId: params.sceneId,
            leadCharacterId: params.leadCharacterId,
            targetCharacterId: payload.targetCharacterId,
            senderDisplayName: params.displayName,
            message: payload.message,
            requestVoiceNote: payload.requestVoiceNote,
          }),
        })
        if (!res.ok) return
        const data = (await res.json()) as DmApiResponse
        setWhispersRemaining(data.whispersRemaining)
        setSuspicionRisk((prev) => Math.min(100, prev + data.observableEvent.suspicionDelta))
        if (data.observableEvent.gossipLeakTriggered && data.observableEvent.gossipLeakLine) {
          setJealousyAlert(data.observableEvent.gossipLeakLine)
        }
        setDmThreads((prev) =>
          prev.map((thread) => {
            if (thread.characterId !== payload.targetCharacterId) return thread
            const nextMsgs: DmChatMessage[] = [
              ...thread.messages,
              { id: `${data.turnId}-p`, sender: 'player', text: payload.message },
              ...(data.replyText
                ? [
                    {
                      id: `${data.turnId}-n`,
                      sender: 'npc' as const,
                      text: data.replyText,
                      voiceNoteLabel: data.voiceNoteAudioUrl ? '0:04' : null,
                      voiceNoteUrl: data.voiceNoteAudioUrl,
                    },
                  ]
                : []),
            ]
            return {
              ...thread,
              unreadCount: 0,
              turnsUsed: thread.turnsUsed + 1,
              unlockedCardTitle: data.unlockedCardTitle ?? thread.unlockedCardTitle,
              messages: nextMsgs,
            }
          }),
        )
      } finally {
        setIsSendingDm(false)
      }
    },
    [params.playerToken, params.sceneId, params.leadCharacterId, params.displayName, roomPath],
  )

  const playVoiceNote = useCallback((message: DmChatMessage) => {
    if (!message.voiceNoteUrl || typeof Audio === 'undefined') return
    const audio = new Audio(message.voiceNoteUrl)
    void audio.play().catch(() => {})
  }, [])

  const requestVoiceNote = useCallback(
    async (messageId: string, targetCharacterId: string, text: string) => {
      if (!params.playerToken) return
      setVoiceNoteStatus((prev) => ({ ...prev, [messageId]: 'loading' }))
      const settle = (status: VoiceNoteStatus | null) =>
        setVoiceNoteStatus((prev) => {
          const next = { ...prev }
          if (status) next[messageId] = status
          else delete next[messageId]
          return next
        })
      try {
        const res = await fetch(`${roomPath}/dm/voice-note`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${params.playerToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            turnId: messageId,
            targetCharacterId,
            text: sliceByCodePoints(extractSpokenDialogueOnly(text), VOICE_NOTE_MAX_CHARS),
          }),
          signal: AbortSignal.timeout(VOICE_NOTE_TIMEOUT_MS),
        })
        const body: unknown = await res.json()
        if (res.status === 402) {
          setWallet(WalletEnvelope.parse(body).wallet)
          openCoinShop()
          settle(null)
          return
        }
        if (!res.ok) throw new Error(`voice-note ${res.status}`)
        const data = VoiceNoteResponse.parse(body)
        if (data.wallet) setWallet(data.wallet)
        const url = data.voiceNoteAudioUrl
        if (!url) throw new Error('voice-note: no audio')
        setDmThreads((prev) =>
          prev.map((thread) =>
            thread.characterId !== targetCharacterId
              ? thread
              : {
                  ...thread,
                  messages: thread.messages.map((m) =>
                    m.id === messageId ? { ...m, voiceNoteUrl: url } : m,
                  ),
                },
          ),
        )
        settle(null)
        if (typeof Audio !== 'undefined') void new Audio(url).play().catch(() => {})
      } catch {
        settle('error')
      }
    },
    [params.playerToken, roomPath, setWallet, openCoinShop],
  )

  return {
    isConnected,
    canSpeak,
    isUserSpeaking,
    isAiSpeaking,
    characterLine,
    liveTranscript,
    dmThreads,
    whispersRemaining,
    suspicionRisk,
    jealousyAlert,
    isSendingDm,
    toggleTalk,
    bargeIn,
    sendTypedTurn,
    pickChoice,
    sendDm,
    playVoiceNote,
    requestVoiceNote,
    voiceNoteStatus,
    ...coinWallet,
  }
}
