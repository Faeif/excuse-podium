import { type RemoteTrack, Room, RoomEvent, Track } from 'livekit-client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { DmChatMessage, DmContactThread } from './InGamePhoneDrawer.tsx'
import type { LiveChoiceOption } from './LiveTalkStage.tsx'

export interface LiveTalkSessionParams {
  enabled: boolean
  roomCode: string
  playerToken: string | null
  displayName: string
  sceneId: string
  leadCharacterId: string
  initialThreads: readonly DmContactThread[]
  initialLine: string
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
  const [whispersRemaining, setWhispersRemaining] = useState(2)
  const [suspicionRisk, setSuspicionRisk] = useState(0)
  const [jealousyAlert, setJealousyAlert] = useState<string | null>(null)
  const [isSendingDm, setIsSendingDm] = useState(false)

  const roomRef = useRef<Room | null>(null)
  const audioElsRef = useRef<HTMLMediaElement[]>([])
  const base = (params.apiBaseUrl ?? '').replace(/\/$/, '')

  useEffect(() => {
    setCharacterLine(params.initialLine)
  }, [params.initialLine])

  useEffect(() => {
    setDmThreads([...params.initialThreads])
  }, [params.initialThreads])

  useEffect(() => {
    if (!params.enabled || !params.playerToken) return
    let active = true
    const room = new Room({ adaptiveStream: true, dynacast: true })
    roomRef.current = room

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
      void room.disconnect()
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
  }, [canSpeak])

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
        const res = await fetch(
          `${base}/api/rooms/${encodeURIComponent(params.roomCode.toUpperCase())}/dm`,
          {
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
          },
        )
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
    [
      params.playerToken,
      params.roomCode,
      params.sceneId,
      params.leadCharacterId,
      params.displayName,
      base,
    ],
  )

  const playVoiceNote = useCallback((message: DmChatMessage) => {
    if (!message.voiceNoteUrl || typeof Audio === 'undefined') return
    const audio = new Audio(message.voiceNoteUrl)
    void audio.play().catch(() => {})
  }, [])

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
  }
}
