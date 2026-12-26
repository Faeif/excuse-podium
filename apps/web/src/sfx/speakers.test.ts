import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

class FakeContext {
  static made = 0
  state = 'suspended'
  constructor() {
    FakeContext.made += 1
  }
  resume = vi.fn(async () => {
    this.state = 'running'
  })
}

/** The part of a page that sound depends on. */
async function openPage(session: { type: string } | undefined) {
  vi.resetModules()
  FakeContext.made = 0
  const page = new EventTarget()
  const stop = vi.fn()
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream
  const getUserMedia = vi.fn(async () => stream)
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('window', page)
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal('navigator', {
    ...(session && { audioSession: session }),
    mediaDevices: { getUserMedia },
  })
  const speakers = await import('./speakers.ts')
  speakers.wakeOnTouch()
  return { ...speakers, page, stop, getUserMedia }
}

describe('sound on a phone or tablet', () => {
  let session: { type: string }
  beforeEach(() => {
    session = { type: 'auto' }
  })
  afterEach(() => vi.unstubAllGlobals())

  test('is heard although the device is set to silent', async () => {
    await openPage(session)
    expect(session.type).toBe('playback')
  })

  test('the first touch anywhere starts the one engine that everything shares', async () => {
    const { page, pageAudio } = await openPage(session)
    page.dispatchEvent(new Event('pointerup'))
    expect(pageAudio()?.state).toBe('running')
    pageAudio()
    expect(FakeContext.made).toBe(1)
  })

  test('comes back after a call or another app took the speakers', async () => {
    const { page, pageAudio } = await openPage(session)
    page.dispatchEvent(new Event('pointerup'))
    const engine = pageAudio() as unknown as FakeContext
    engine.state = 'interrupted'
    page.dispatchEvent(new Event('pointerup'))
    expect(engine.state).toBe('running')
  })

  test('makes room for the microphone and takes the speakers back afterwards', async () => {
    const { openMicrophone, closeMicrophone, getUserMedia, stop } = await openPage(session)
    getUserMedia.mockImplementationOnce(async () => {
      // Safari refuses to record while the page only plays.
      expect(session.type).toBe('play-and-record')
      return { getTracks: () => [{ stop }] } as unknown as MediaStream
    })
    const stream = await openMicrophone()
    expect(session.type).toBe('play-and-record')
    closeMicrophone(stream)
    expect(stop).toHaveBeenCalled()
    expect(session.type).toBe('playback')
  })

  test('a refused microphone does not leave the speakers changed', async () => {
    const { openMicrophone, getUserMedia } = await openPage(session)
    getUserMedia.mockRejectedValueOnce(new Error('denied'))
    await expect(openMicrophone()).rejects.toThrow('denied')
    expect(session.type).toBe('playback')
  })

  test('browsers without that setting work as before', async () => {
    const { openMicrophone } = await openPage(undefined)
    await expect(openMicrophone()).resolves.toBeDefined()
  })
})
