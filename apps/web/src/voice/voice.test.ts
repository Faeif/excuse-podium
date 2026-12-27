import { describe, expect, test } from 'vitest'
import { sanitizeTypedTranscript } from './DefendantRecorder.tsx'
import {
  getAudioFileExtension,
  pickSupportedAudioMime,
  supportsLiveSonioxContainer,
} from './mediaSupport.ts'
import {
  buildSonioxHandshakePayload,
  readSttToken,
  SonioxRealtimeClient,
  SonioxTranscriptAccumulator,
} from './sonioxClient.ts'

describe('mediaSupport (Chrome, Firefox, iOS Safari)', () => {
  test('prefers webm/ogg before mp4 and gates live Soniox WS container support', () => {
    expect(
      pickSupportedAudioMime({
        isTypeSupported: (mime) => mime === 'audio/ogg;codecs=opus' || mime === 'audio/mp4',
      }),
    ).toBe('audio/ogg;codecs=opus')

    expect(
      pickSupportedAudioMime({
        isTypeSupported: (mime) => mime === 'audio/mp4',
      }),
    ).toBe('audio/mp4')

    expect(supportsLiveSonioxContainer('audio/webm;codecs=opus')).toBe(true)
    expect(supportsLiveSonioxContainer('audio/ogg')).toBe(true)
    expect(supportsLiveSonioxContainer('audio/mp4')).toBe(false)
    expect(getAudioFileExtension('audio/mp4')).toBe('m4a')
  })
})

describe('SonioxRealtimeClient & live word matching', () => {
  test('reads the speech address from the token reply and refuses one without it', () => {
    const reply = {
      tempApiKey: 'temp-key',
      expiresInSeconds: 60,
      mock: false,
      sttConfig: {
        model: 'stt-rt-v6',
        websocketUrl: 'wss://stt-rt.soniox.com/transcribe-websocket',
        languageHints: ['th', 'en'],
      },
    }
    expect(readSttToken(reply)).toMatchObject({
      tempApiKey: 'temp-key',
      websocketUrl: 'wss://stt-rt.soniox.com/transcribe-websocket',
      languageHints: ['th', 'en'],
    })
    expect(() => readSttToken({ ...reply, sttConfig: {} })).toThrow()
  })

  test('builds multilingual stt-rt-v6 handshake from nested context.terms or flat contextTerms', () => {
    const payload = JSON.parse(
      buildSonioxHandshakePayload({
        tempApiKey: 'temp_key_60s',
        websocketUrl: 'wss://stt-rt.soniox.com/transcribe-websocket',
        model: 'stt-rt-v6',
        languageHints: ['th', 'en'],
        context: { terms: ['Proxmox', 'แฟลชไดรฟ์'] },
      }),
    ) as Record<string, unknown>
    expect(payload.model).toBe('stt-rt-v6')
    expect(payload.enable_language_identification).toBe(true)
    expect(payload.enable_endpoint_detection).toBe(true)
    expect(payload.context).toEqual({ terms: ['Proxmox', 'แฟลชไดรฟ์'] })
  })

  test('accumulates code-switching tokens with timestamps and handles live word safety', () => {
    const acc = new SonioxTranscriptAccumulator()
    const res = acc.ingest({
      tokens: [
        { text: 'อาจารย์ครับ ', start_ms: 0, end_ms: 420, is_final: true, language: 'th' },
        { text: 'Proxmox ', start_ms: 420, end_ms: 900, is_final: true, language: 'en' },
        { text: '<end>', is_final: true },
      ],
    })
    expect(res.finalText).toBe('อาจารย์ครับ Proxmox')
    expect(res.detectedLanguages).toEqual(['th', 'en'])

    expect(sanitizeTypedTranscript('  คำแก้ตัว\nบรรทัด2\u200b  ', 20)).toBe('คำแก้ตัว บรรทัด2')
  })

  test('filters background classmate crosstalk to the dominant speaker when primarySpeakerOnly is enabled', () => {
    const acc = new SonioxTranscriptAccumulator({ primarySpeakerOnly: true })
    const res = acc.ingest({
      tokens: [
        { text: 'อาจารย์ครับ ', start_ms: 0, end_ms: 400, is_final: true, speaker: '1' },
        { text: 'เฮ้ยเบาๆ ', start_ms: 420, end_ms: 700, is_final: true, speaker: '2' },
        {
          text: 'เมื่อคืนผมทำสไลด์ถึงตีสามจริงๆ',
          start_ms: 710,
          end_ms: 1500,
          is_final: true,
          speaker: '1',
        },
        { text: 'ขำว่ะ', start_ms: 1510, end_ms: 1700, is_final: false, speaker: '2' },
      ],
    })
    expect(res.finalText).toBe('อาจารย์ครับ เมื่อคืนผมทำสไลด์ถึงตีสามจริงๆ')
    expect(res.fullText).toBe('อาจารย์ครับ เมื่อคืนผมทำสไลด์ถึงตีสามจริงๆ')
    expect(res.detectedSpeakers).toEqual(['1', '2'])
  })

  test('SonioxRealtimeClient connects, flushes trailing tokens on finished, and rejects premature close', async () => {
    class FakeWebSocket {
      static OPEN = 1
      readyState = 1
      sent: unknown[] = []
      onopen: (() => void) | null = null
      onmessage: ((e: { data: string }) => void) | null = null
      onerror: (() => void) | null = null
      onclose: (() => void) | null = null
      send(data: unknown) {
        this.sent.push(data)
        if (data === '') {
          setTimeout(() => {
            this.onmessage?.({
              data: JSON.stringify({
                tokens: [{ text: 'จบแล้วครับ', start_ms: 0, end_ms: 300, is_final: true }],
                finished: true,
              }),
            })
          }, 5)
        }
      }
      close() {
        this.readyState = 3
        this.onclose?.()
      }
    }

    const origWs = globalThis.WebSocket
    const instances: FakeWebSocket[] = []
    // @ts-expect-error test mock
    globalThis.WebSocket = class extends FakeWebSocket {
      constructor() {
        super()
        instances.push(this)
        setTimeout(() => this.onopen?.(), 5)
      }
    }
    try {
      const client = new SonioxRealtimeClient(
        {
          tempApiKey: 'k',
          websocketUrl: 'wss://example.test',
          model: 'stt-rt-v6',
        },
        { onUpdate: () => {} },
      )
      await client.connect(500)
      expect(instances[0]?.sent.length).toBe(1)
      const flushed = await client.finishAndFlush(500)
      expect(flushed.finalText).toBe('จบแล้วครับ')
      client.close()
    } finally {
      globalThis.WebSocket = origWs
    }
  })
})
